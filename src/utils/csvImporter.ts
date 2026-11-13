import { Product } from '../types';

export interface CSVParseResult {
  headers: string[];
  rows: Record<string, string>[];
  errors: string[];
}

export interface ColumnMapping {
  name: string;
  sku: string;
  barcode: string;
  category: string;
  costPrice: string;
  sellingPrice: string;
  stock: string;
  minThreshold: string;
  supplierName: string;
  unit: string;
}

export function parseCSV(csvText: string): CSVParseResult {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return { headers: [], rows: [], errors: ['CSV file is empty'] };
  }

  // Parse header
  const headers = parseCSVLine(lines[0]);
  const rows: Record<string, string>[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    if (values.length === 0) continue;

    const rowObj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rowObj[h] = values[idx] || '';
    });
    rows.push(rowObj);
  }

  return { headers, rows, errors };
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

export function autoDetectMapping(headers: string[]): ColumnMapping {
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

  const findMatch = (candidates: string[]): string => {
    for (const cand of candidates) {
      const match = headers.find((h) => normalize(h).includes(normalize(cand)));
      if (match) return match;
    }
    return '';
  };

  return {
    name: findMatch(['productname', 'itemname', 'name', 'product', 'item', 'title']),
    sku: findMatch(['sku', 'itemcode', 'code', 'partnumber']),
    barcode: findMatch(['barcode', 'upc', 'ean', 'gtin', 'scan']),
    category: findMatch(['category', 'department', 'dept', 'group', 'type']),
    costPrice: findMatch(['costprice', 'cost', 'buyingprice', 'purchaseprice', 'unitcost']),
    sellingPrice: findMatch(['sellingprice', 'price', 'retailprice', 'retail', 'unitprice', 'sale']),
    stock: findMatch(['stock', 'quantity', 'qty', 'onhand', 'inventory', 'count']),
    minThreshold: findMatch(['minthreshold', 'min', 'reorder', 'reorderpoint', 'alert']),
    supplierName: findMatch(['supplier', 'vendor', 'distributor']),
    unit: findMatch(['unit', 'uom', 'pack', 'measure']),
  };
}

let csvSeq = 0;

export function convertRowToProduct(
  row: Record<string, string>,
  mapping: ColumnMapping,
  existingCount: number
): { product: Product; error?: string } {
  const name = row[mapping.name]?.trim();
  if (!name) {
    return {
      product: null as unknown as Product,
      error: 'Product name is required',
    };
  }

  csvSeq += 1;
  const cost = parseFloat(row[mapping.costPrice]?.replace(/[^0-9.]/g, '') || '0') || 0;
  const price = parseFloat(row[mapping.sellingPrice]?.replace(/[^0-9.]/g, '') || '0') || cost * 1.4 || 1.99;
  const stock = parseInt(row[mapping.stock]?.replace(/[^0-9-]/g, '') || '0', 10) || 0;
  const minThreshold = parseInt(row[mapping.minThreshold]?.replace(/[^0-9]/g, '') || '5', 10) || 5;

  const sku =
    row[mapping.sku]?.trim() ||
    `SKU-${Date.now().toString(36).toUpperCase()}-${(existingCount + csvSeq).toString().padStart(3, '0')}`;
  const barcode = row[mapping.barcode]?.trim() || `793${Math.floor(100000000 + Math.random() * 900000000)}`;
  const category = row[mapping.category]?.trim() || 'General';
  const supplierName = row[mapping.supplierName]?.trim();
  const unit = row[mapping.unit]?.trim() || 'pcs';

  const product: Product = {
    id: `prod-csv-${Date.now()}-${csvSeq}-${Math.random().toString(36).substring(2, 7)}`,
    name,
    sku,
    barcode,
    category,
    costPrice: Math.max(0, cost),
    sellingPrice: Math.max(0, price),
    stock: Math.max(0, stock),
    minThreshold: Math.max(1, minThreshold),
    supplierName: supplierName || undefined,
    unit,
    updatedAt: new Date().toISOString(),
  };

  return { product };
}

export function generateSampleCSV(): string {
  return `Product Name,SKU,Barcode,Category,Cost Price,Selling Price,Stock Qty,Min Threshold,Supplier,Unit
Cold Brew Nitro Can (330ml),BEV-CB-330,793573193011,Beverages,1.40,3.99,48,12,Highland Roasters Co.,can
Gluten-Free Seeded Crackers,SNK-CRK-GF,793573193028,Snacks,1.85,4.49,35,10,SnackCo Wholesale,box
Organic Almond Milk (1L),DAI-ALM-1L,793573193035,Dairy,1.90,3.89,28,8,Valley Farm Fresh,carton
Italian Penne Rigate (500g),GRO-PAS-500,793573193042,Pantry,0.95,2.49,60,15,Mediterranean Imports,packet
Multi-Surface Cleaning Spray,HSH-CLN-750,793573193059,Household,2.10,5.49,22,6,Mediterranean Imports,bottle
`;
}
