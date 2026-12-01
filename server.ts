import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readCliArg(flag: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === flag && args[i + 1]) {
      return args[i + 1];
    }
    if (args[i].startsWith(`${flag}=`)) {
      return args[i].slice(flag.length + 1);
    }
  }
  return undefined;
}

const isProd = process.env.NODE_ENV === 'production';
const cliPort = readCliArg('--port');
const cliHost = readCliArg('--host');

// In development, nginx occupies port 8080 inside the container while AI Studio expects port 3000.
const resolvedPortRaw =
  cliPort || (isProd ? process.env.PORT || '3000' : process.env.DEV_PORT || '3000');
const port = parseInt(resolvedPortRaw, 10) || 3000;
const host = cliHost || '0.0.0.0';

const app = express();
const server = http.createServer(app);

app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    app: 'Muso Pos',
  });
});

function extractErrStatus(err: unknown): number | undefined {
  if (err && typeof err === 'object') {
    const rec = err as { status?: unknown; code?: unknown; cause?: unknown };
    if (typeof rec.status === 'number') return rec.status;
    if (typeof rec.code === 'number') return rec.code;
  }
  return undefined;
}

function isAiBusyError(err: unknown): boolean {
  const status = extractErrStatus(err);
  if (status === 503 || status === 429) return true;
  const msg = err instanceof Error ? err.message : String(err || '');
  return /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|capacity|rate limit|temporarily/i.test(
    msg
  );
}

app.post('/api/ai/scan-label', async (req: Request, res: Response) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        error: 'Scan failed - AI is busy. Please try again in a few minutes or enter details manually.',
      });
    }

    const body = req.body as { imageDataUrl?: unknown; departments?: unknown } | undefined;
    const rawDataUrl = typeof body?.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
    const match = rawDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      return res.status(400).json({
        error: 'Please capture or upload a valid JPEG, PNG, or WEBP product label photo.',
      });
    }
    const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    const base64Data = match[2].replace(/\s+/g, '');
    if (base64Data.length > 8_000_000) {
      return res.status(413).json({
        error: 'Image is too large. Please retake closer or use a smaller photo.',
      });
    }

    const deptList = Array.isArray(body?.departments)
      ? body.departments
          .filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
          .slice(0, 60)
      : [];

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const prompt = [
      'Read this retail product label, shelf tag, or packaging photo and extract structured POS catalog fields.',
      'Rules:',
      '- Product "name": Clean, concise product title without SKU codes or trailing "(Units)". Fix obvious typos.',
      '- "size": Dimensions, weight, or volume if printed on the label (e.g., "4x200mm", "500ml", "2kg"), otherwise "".',
      `- "department": Best matching retail department${deptList.length > 0 ? ` (prefer one of: ${deptList.join(', ')})` : ' (e.g. Hardware, Beverages, Groceries, Toiletries, Electrical, Stationery)'}.`,
      '- "costPrice": Wholesale/cost price number if visible on invoice/label, else 0.',
      '- "sellingPrice": Retail shelf/selling price number if visible, else 0.',
    ].join('\n');

    const callModel = () =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType, data: base64Data } },
              { text: prompt },
            ],
          },
        ],
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: 'Clean product name without (Units) or size suffix if separate' },
              size: { type: Type.STRING, description: 'Size, weight, or dimensions like 4x200mm or 500ml' },
              department: { type: Type.STRING, description: 'Retail department name' },
              costPrice: { type: Type.NUMBER, description: 'Cost price in USD, or 0 if not shown' },
              sellingPrice: { type: Type.NUMBER, description: 'Selling price in USD, or 0 if not shown' },
            },
            required: ['name', 'size', 'department', 'costPrice', 'sellingPrice'],
          },
        },
      });

    let response;
    try {
      response = await callModel();
    } catch (firstErr) {
      if (isAiBusyError(firstErr)) {
        await new Promise((r) => setTimeout(r, 700));
        response = await callModel();
      } else {
        throw firstErr;
      }
    }

    const rawText = (response.text || '{}').trim();
    const parsed = JSON.parse(rawText) as {
      name?: unknown;
      size?: unknown;
      department?: unknown;
      costPrice?: unknown;
      sellingPrice?: unknown;
    };

    const cleanStr = (v: unknown) =>
      typeof v === 'string'
        ? v
            .replace(/\s*\(Units?\)\s*$/i, '')
            .replace(/Probotlers/gi, 'Probottlers')
            .replace(/Mint\s+Cigerettes?/gi, 'Mint Cigarettes')
            .trim()
        : '';

    const cleanNum = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
    };

    return res.json({
      name: cleanStr(parsed.name),
      size: cleanStr(parsed.size),
      department: cleanStr(parsed.department),
      costPrice: cleanNum(parsed.costPrice),
      sellingPrice: cleanNum(parsed.sellingPrice),
    });
  } catch (err) {
    if (isAiBusyError(err)) {
      return res.status(503).json({
        error: 'Scan failed - AI is busy. Please try again in a few minutes or enter details manually.',
        code: 'AI_BUSY',
      });
    }
    return res.status(500).json({
      error: 'Scan failed - Could not read this label right now. Please try again or enter details manually.',
      code: 'SCAN_FAILED',
    });
  }
});

// Safe no-WS Vite client stub when HMR is disabled so @vite/client never throws WebSocket errors
const NO_HMR_VITE_CLIENT = `
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    accept() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
    data: {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay {}
`;

async function startServer() {
  if (!isProd) {
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript').send(NO_HMR_VITE_CLIENT);
    });

    let viteMiddleware: ((req: Request, res: Response, next: NextFunction) => void) | null = null;
    const viteReadyPromise = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: { middlewareMode: true, hmr: false, ws: false },
          appType: 'spa',
        })
      )
      .then((vite) => {
        viteMiddleware = vite.middlewares;
        return vite;
      });

    app.use(async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!viteMiddleware) {
          await viteReadyPromise;
        }
        if (viteMiddleware) {
          viteMiddleware(req, res, next);
          return;
        }
        next();
      } catch (err) {
        next(err);
      }
    });

    server.listen(port, host, () => {
      console.log(`Muso Pos server running on http://${host}:${port} in development mode.`);
    });

    await viteReadyPromise;
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });

    server.listen(port, host, () => {
      console.log(`Muso Pos server running on http://${host}:${port} in production mode.`);
    });
  }
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
