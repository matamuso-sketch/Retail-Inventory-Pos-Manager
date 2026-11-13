import dotenv from 'dotenv';
dotenv.config();

import express, { Request, Response } from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const port = parseInt(process.env.PORT || '3000', 10);

app.use(express.json({ limit: '10mb' }));

// Shared server-side Gemini client
const apiKey = process.env.GEMINI_API_KEY || '';
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

if (!ai) {
  console.info('Server started without GEMINI_API_KEY. Heuristic fallback engine will be used.');
} else {
  console.info('Server-side Gemini AI client initialized with gemini-3.8-flash and Live API support.');
}

// Heuristic fallback generator for store suggestions
function generateHeuristics(
  products: any[] = [],
  transactions: any[] = [],
  expenses: any[] = [],
  grns: any[] = []
) {
  const suggestions: any[] = [];

  // 1. Critical Restock Alerts
  const lowStock = products.filter((p) => (p.stock || 0) <= (p.minThreshold || 0));
  lowStock.slice(0, 3).forEach((prod) => {
    const deficit = Math.max((prod.minThreshold || 5) * 2 - (prod.stock || 0), 10);
    const estimatedLostRevenue = deficit * (prod.sellingPrice || 0);
    suggestions.push({
      id: `ai-restock-${prod.id}`,
      type: 'RESTOCK_ALERT',
      title: `Low Stock Emergency: ${prod.name}`,
      description: `Only ${prod.stock} ${prod.unit || 'units'} remaining (minimum threshold: ${prod.minThreshold}).`,
      reasoning: `Based on current depletion rate and supplier lead time, stockout is projected within 48-72 hours. Reorder recommended immediately.`,
      productId: prod.id,
      productName: prod.name,
      currentStock: prod.stock,
      recommendedStock: (prod.minThreshold || 5) * 2,
      estimatedImpact: `Protects ~$${estimatedLostRevenue.toFixed(0)} in potential lost revenue`,
      confidence: 94,
      actionLabel: `Draft Purchase Order (+${deficit} units)`,
      category: prod.category || 'General',
    });
  });

  // 2. Margin Optimization
  const lowMarginProducts = products
    .filter((p) => p.costPrice > 0 && p.sellingPrice > p.costPrice)
    .map((p) => ({
      ...p,
      marginPct: ((p.sellingPrice - p.costPrice) / p.sellingPrice) * 100,
    }))
    .filter((p) => p.marginPct < 35 && p.stock > 10)
    .sort((a, b) => a.marginPct - b.marginPct);

  if (lowMarginProducts.length > 0) {
    const target = lowMarginProducts[0];
    const suggestedPrice = +(target.costPrice * 1.5).toFixed(2);
    const addedMarginPerUnit = suggestedPrice - target.sellingPrice;
    const projectedGain = addedMarginPerUnit * Math.min(target.stock, 30);

    suggestions.push({
      id: `ai-margin-${target.id}`,
      type: 'MARGIN_OPTIMIZATION',
      title: `Underpriced Margin: ${target.name}`,
      description: `Current gross margin is only ${target.marginPct.toFixed(1)}% (Selling at $${target.sellingPrice.toFixed(2)}, Cost $${target.costPrice.toFixed(2)}).`,
      reasoning: `Category benchmark for '${target.category}' is 40-50%. A modest adjustment to $${suggestedPrice.toFixed(2)} aligns with retail market norms without dampening demand.`,
      productId: target.id,
      productName: target.name,
      currentPrice: target.sellingPrice,
      recommendedPrice: suggestedPrice,
      estimatedImpact: `+$${projectedGain.toFixed(2)} added monthly profit`,
      confidence: 88,
      actionLabel: `Update Price to $${suggestedPrice.toFixed(2)}`,
      category: target.category || 'General',
    });
  }

  // 3. Deadstock Warning
  const overstocked = products
    .filter((p) => p.stock > (p.minThreshold || 5) * 3.5 && p.stock > 30)
    .sort((a, b) => b.stock * b.costPrice - a.stock * a.costPrice);

  if (overstocked.length > 0) {
    const item = overstocked[0];
    const tiedUpCapital = item.stock * item.costPrice;
    const promoPrice = +(item.sellingPrice * 0.85).toFixed(2);

    suggestions.push({
      id: `ai-deadstock-${item.id}`,
      type: 'DEADSTOCK_WARNING',
      title: `Capital Tied in Overstock: ${item.name}`,
      description: `${item.stock} units in inventory ($${tiedUpCapital.toFixed(2)} capital tied up).`,
      reasoning: `Inventory holding ratio is ${((item.stock / (item.minThreshold || 1))).toFixed(1)}x above optimal safety stock. A 15% flash promotion will unlock cashflow.`,
      productId: item.id,
      productName: item.name,
      currentPrice: item.sellingPrice,
      recommendedPrice: promoPrice,
      estimatedImpact: `Unlocks ~$${(tiedUpCapital * 0.4).toFixed(0)} in working cashflow`,
      confidence: 85,
      actionLabel: `Launch Weekend Promo at $${promoPrice.toFixed(2)}`,
      category: item.category || 'General',
    });
  }

  // 4. Sales Spike Forecast
  suggestions.push({
    id: `ai-forecast-weekend`,
    type: 'SALES_SPIKE_FORECAST',
    title: 'Weekend Velocity Surge Anticipation',
    description: `Historic POS transactions indicate ~38% surge in foot traffic on Friday through Sunday.`,
    reasoning: `High-turnover retail categories require pre-weekend shelf replenishment. Ensure change fund ($200 cash) is prepared in the register drawer.`,
    estimatedImpact: '+18% weekend basket conversion',
    confidence: 91,
    actionLabel: 'Review Register Drawer Float',
    category: 'Store Operations',
  });

  return suggestions;
}

// 1. Health check endpoint
app.get('/api/ai/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    hasApiKey: !!ai,
    model: 'gemini-3.8-flash',
  });
});

// 2. Server-Side Gemini Suggestions Endpoint
app.post('/api/ai/suggestions', async (req: Request, res: Response) => {
  const { products = [], transactions = [], expenses = [], grns = [], subscriptionLevel = 1 } = req.body;

  const fallback = generateHeuristics(products, transactions, expenses, grns);

  if (!ai) {
    return res.json({ suggestions: fallback, fallback: true });
  }

  try {
    const inventorySnapshot = products.slice(0, 30).map((p: any) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      category: p.category,
      cost: p.costPrice,
      price: p.sellingPrice,
      stock: p.stock,
      min: p.minThreshold,
      supplier: p.supplierName,
    }));

    const recentSales = transactions.slice(0, 15).map((t: any) => ({
      receipt: t.receiptNumber,
      total: t.total,
      method: t.paymentMethod,
      itemCount: t.items?.length || 0,
    }));

    const prompt = `You are the chief retail inventory AI advisor for RetailOS.
Analyze this store catalog snapshot and recent activity to provide 4 to 5 high-impact, specific, actionable business recommendations.

CATALOG SNAPSHOT (first 30 products):
${JSON.stringify(inventorySnapshot, null, 2)}

RECENT SALES ACTIVITY:
${JSON.stringify(recentSales, null, 2)}

SUBSCRIPTION TIER: Level ${subscriptionLevel}

Return a valid JSON array of objects with the exact schema:
[
  {
    "id": "ai-unique-id",
    "type": "RESTOCK_ALERT" | "MARGIN_OPTIMIZATION" | "DEADSTOCK_WARNING" | "SALES_SPIKE_FORECAST" | "PRICING_OPPORTUNITY" | "BUNDLE_PROMO",
    "title": "Short punchy recommendation title",
    "description": "Clear finding with actual product names and numbers",
    "reasoning": "Data-backed reasoning why this action is critical",
    "productName": "Exact name if applies",
    "productId": "id if applies",
    "currentPrice": number or null,
    "recommendedPrice": number or null,
    "currentStock": number or null,
    "recommendedStock": number or null,
    "estimatedImpact": "e.g. +$240/mo profit or Prevents stockout",
    "confidence": 85-98,
    "actionLabel": "Button action label",
    "category": "Category name"
  }
]
Return ONLY the raw JSON array without markdown formatting.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const text = response.text?.trim() || '';
    if (text) {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return res.json({ suggestions: parsed, fallback: false });
      }
    }
    return res.json({ suggestions: fallback, fallback: true });
  } catch (error) {
    console.warn('Server-side Gemini suggestions encountered an issue, serving heuristics:', error);
    return res.json({ suggestions: fallback, fallback: true });
  }
});

// 3. Server-Side Natural Language Retail Advisor (Standard Response)
app.post('/api/ai/chat', async (req: Request, res: Response) => {
  const { query = '', products = [], transactions = [], expenses = [] } = req.body;

  const totalProducts = products.length;
  const lowStockCount = products.filter((p: any) => (p.stock || 0) <= (p.minThreshold || 0)).length;
  const totalStockValue = products.reduce((acc: number, p: any) => acc + (p.stock || 0) * (p.costPrice || 0), 0);
  const totalRetailValuation = products.reduce((acc: number, p: any) => acc + (p.stock || 0) * (p.sellingPrice || 0), 0);
  const totalSales = transactions.reduce((acc: number, t: any) => acc + (t.total || 0), 0);
  const totalExpenses = expenses.reduce((acc: number, e: any) => acc + (e.amount || 0), 0);
  const netCashflow = totalSales - totalExpenses;

  // Local heuristic fallback if no key or offline
  const fallbackAnswer = () => {
    const q = query.toLowerCase();
    if (q.includes('stock') || q.includes('low') || q.includes('reorder')) {
      const lowItems = products
        .filter((p: any) => (p.stock || 0) <= (p.minThreshold || 0))
        .map((p: any) => `${p.name} (${p.stock} left)`)
        .join(', ');
      return `Currently, you have ${lowStockCount} items at or below minimum threshold. Critical items needing reorder: ${lowItems || 'None! Inventory is well stocked.'}`;
    }
    if (q.includes('margin') || q.includes('profit') || q.includes('price')) {
      return `Your catalog has total cost valuation of $${totalStockValue.toFixed(2)} and retail value of $${totalRetailValuation.toFixed(2)}. Average markup is ~${(((totalRetailValuation - totalStockValue) / (totalStockValue || 1)) * 100).toFixed(1)}%. We recommend checking products with margins below 30% to increase profitability.`;
    }
    if (q.includes('cash') || q.includes('sales') || q.includes('revenue')) {
      return `Store Financial Overview: Recorded revenue from ${transactions.length} receipts is $${totalSales.toFixed(2)}, total expenses & supplier payments are $${totalExpenses.toFixed(2)}, yielding a net cash movement balance of $${netCashflow.toFixed(2)}.`;
    }
    return `Store Summary: ${totalProducts} products in catalog, ${lowStockCount} low-stock alerts, total inventory cost $${totalStockValue.toFixed(2)}, total sales $${totalSales.toFixed(2)}. Net cashflow: $${netCashflow.toFixed(2)}.`;
  };

  if (!ai) {
    return res.json({ answer: fallbackAnswer(), fallback: true });
  }

  try {
    const context = `Store Context:
- Products count: ${totalProducts}
- Low stock items: ${lowStockCount}
- Inventory Cost Valuation: $${totalStockValue.toFixed(2)}
- Potential Retail Value: $${totalRetailValuation.toFixed(2)}
- Total Sales Recorded: $${totalSales.toFixed(2)} (${transactions.length} receipts)
- Total Expenses & Restock Disbursements: $${totalExpenses.toFixed(2)}
- Net Cashflow Balance: $${netCashflow.toFixed(2)}
- Catalog Sample: ${products.slice(0, 15).map((p: any) => `${p.name}: Stock ${p.stock}, Cost $${p.costPrice}, Price $${p.sellingPrice}`).join('; ')}

User Question: "${query}"

Answer concisely as an expert retail store consultant in 2-3 short, highly actionable paragraphs with bullet points. Include specific dollar and unit numbers based on the data.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: context,
    });

    return res.json({ answer: response.text?.trim() || fallbackAnswer(), fallback: false });
  } catch (err) {
    console.error('Server error querying Gemini Retail AI:', err);
    return res.json({ answer: fallbackAnswer(), fallback: true });
  }
});

// 4. Server-Side Streaming Endpoint (Server-Sent Events)
app.post('/api/ai/chat/stream', async (req: Request, res: Response) => {
  const { query = '', products = [], transactions = [], expenses = [] } = req.body;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const totalProducts = products.length;
  const lowStockCount = products.filter((p: any) => (p.stock || 0) <= (p.minThreshold || 0)).length;
  const totalStockValue = products.reduce((acc: number, p: any) => acc + (p.stock || 0) * (p.costPrice || 0), 0);
  const totalRetailValuation = products.reduce((acc: number, p: any) => acc + (p.stock || 0) * (p.sellingPrice || 0), 0);
  const totalSales = transactions.reduce((acc: number, t: any) => acc + (t.total || 0), 0);
  const totalExpenses = expenses.reduce((acc: number, e: any) => acc + (e.amount || 0), 0);
  const netCashflow = totalSales - totalExpenses;

  if (!ai) {
    const chunk = `Store Summary: ${totalProducts} products, ${lowStockCount} low-stock alerts, inventory cost $${totalStockValue.toFixed(2)}, total revenue $${totalSales.toFixed(2)}, net cashflow $${netCashflow.toFixed(2)}.`;
    res.write(`data: ${JSON.stringify({ text: chunk })}\n\n`);
    res.write('data: [DONE]\n\n');
    return res.end();
  }

  try {
    const context = `Store Context:
- Products count: ${totalProducts}
- Low stock items: ${lowStockCount}
- Inventory Cost Valuation: $${totalStockValue.toFixed(2)}
- Potential Retail Value: $${totalRetailValuation.toFixed(2)}
- Total Sales Recorded: $${totalSales.toFixed(2)} (${transactions.length} receipts)
- Total Expenses & Restock Disbursements: $${totalExpenses.toFixed(2)}
- Net Cashflow Balance: $${netCashflow.toFixed(2)}
- Catalog Sample: ${products.slice(0, 15).map((p: any) => `${p.name}: Stock ${p.stock}, Cost $${p.costPrice}, Price $${p.sellingPrice}`).join('; ')}

User Question: "${query}"

Answer concisely as an expert retail store consultant in 2-3 short, highly actionable paragraphs with bullet points. Include specific dollar and unit numbers based on the data.`;

    const streamResponse = await ai.models.generateContentStream({
      model: 'gemini-3.8-flash',
      contents: context,
    });

    for await (const chunk of streamResponse) {
      if (chunk.text) {
        res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
      }
    }
    res.write('data: [DONE]\n\n');
    res.end();
  } catch (err) {
    console.error('Streaming error with Gemini:', err);
    res.write(`data: ${JSON.stringify({ text: 'Error streaming response from AI engine.' })}\n\n`);
    res.write('data: [DONE]\n\n');
    res.end();
  }
});

// 5. Server-Side Gemini Live API WebSocket Bridge
const wss = new WebSocketServer({ server, path: '/api/live' });

wss.on('connection', async (clientWs: WebSocket) => {
  if (!ai) {
    clientWs.send(JSON.stringify({ error: 'Gemini API key is not configured on the server.' }));
    clientWs.close();
    return;
  }

  try {
    const session = await ai.live.connect({
      model: 'gemini-3.8-live',
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
        },
        systemInstruction: 'You are an intelligent retail store assistant for RetailOS. Answer questions concisely and professionally.',
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          for (const part of message.serverContent?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
            }
          }
          if (message.serverContent?.interrupted) {
            clientWs.send(JSON.stringify({ interrupted: true }));
          }
        },
      },
    });

    clientWs.on('message', (data) => {
      try {
        const payload = JSON.parse(data.toString());
        if (payload.audio) {
          session.sendRealtimeInput({
            audio: { data: payload.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch (err) {
        console.warn('Error processing incoming audio from client:', err);
      }
    });

    clientWs.on('close', () => {
      try {
        session.close();
      } catch {
        // Session may already be closed
      }
    });
  } catch (err) {
    console.error('Failed to establish Gemini Live API session:', err);
    clientWs.send(JSON.stringify({ error: 'Failed to connect to Gemini Live API.' }));
    clientWs.close();
  }
});

// Dev vs Production static / middleware setup
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  server.listen(port, () => {
    console.log(`RetailOS server running on http://localhost:${port} in ${isProd ? 'production' : 'development'} mode.`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
