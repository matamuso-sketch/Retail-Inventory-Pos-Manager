import type {
  CommissionDispatch,
  GrnRecord,
  HeldDiscountSale,
  Product,
  ProductionBatch,
  ProductionRecipe,
  ProductionVarianceRecord,
  PurchaseOrder,
  Quotation,
  Sale,
  StockAdjustment,
  StockwalkReport,
  Supplier,
} from '../types/retail';
import { migrateProductSuppliers } from './productSuppliers';

export interface NormalizableWorkspaceData {
  suppliers?: Supplier[];
  products?: Product[];
  purchaseOrders?: PurchaseOrder[];
  grns?: GrnRecord[];
  sales?: Sale[];
  heldSales?: HeldDiscountSale[];
  quotations?: Quotation[];
  stockAdjustments?: StockAdjustment[];
  stockwalks?: StockwalkReport[];
  productionRecipes?: ProductionRecipe[];
  productionBatches?: ProductionBatch[];
  productionVariances?: ProductionVarianceRecord[];
  commissionDispatches?: CommissionDispatch[];
}

/**
 * Strips trailing "(Units)" / "(Unit)" suffixes and normalizes known typos
 * like "Probotlers" -> "Probottlers" and "Mint Cigerettes" -> "Mint Cigarettes".
 */
export function fixBusinessText(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/Probotlers/gi, (match) =>
      match[0] === match[0].toLowerCase() ? 'probottlers' : 'Probottlers'
    )
    .replace(/Mint\s+Cigerettes?/gi, 'Mint Cigarettes')
    .replace(/\s*\(Units?\)\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function cleanProductName(raw: string): string {
  return fixBusinessText(raw);
}

export function isBannedSupplierName(name: string | undefined | null): boolean {
  if (!name) return false;
  return /^bakers?\s+inn\s+bread$/i.test(name.trim());
}

/**
 * Non-destructively cleans and normalizes loaded / synced workspace data:
 * - Deletes "Bakers inn Bread" / "Bakers Inn Bread" from suppliers & unlinks supplierId on products (preserving products, stock, sales)
 * - Fixes "Probotlers" -> "Probottlers" everywhere
 * - Fixes "Mint Cigerettes" -> "Mint Cigarettes"
 * - Strips trailing "(Units)" from product display names across products, POs, GRVs, sales, held sales, quotes, stockwalks, adjustments
 */
export function normalizeWorkspaceData<T extends NormalizableWorkspaceData>(data: T): T {
  const bannedSupplierIds = new Set<string>();

  const suppliers = Array.isArray(data.suppliers)
    ? data.suppliers
        .filter((s) => {
          if (isBannedSupplierName(s.name)) {
            bannedSupplierIds.add(s.id);
            return false;
          }
          return true;
        })
        .map((s) => ({
          ...s,
          name: fixBusinessText(s.name),
        }))
    : data.suppliers;

  const products = Array.isArray(data.products)
    ? data.products.map((p) => {
        const filteredLinks = Array.isArray(p.supplierLinks)
          ? p.supplierLinks.filter((l) => l && l.supplierId && !bannedSupplierIds.has(l.supplierId))
          : p.supplierLinks;
        const nextSupplierId =
          p.supplierId && bannedSupplierIds.has(p.supplierId) ? '' : p.supplierId;
        return migrateProductSuppliers({
          ...p,
          name: cleanProductName(p.name),
          supplierId: nextSupplierId,
          supplierLinks: filteredLinks,
        });
      })
    : data.products;

  const purchaseOrders = Array.isArray(data.purchaseOrders)
    ? data.purchaseOrders.map((po) => ({
        ...po,
        supplierName: isBannedSupplierName(po.supplierName)
          ? ''
          : fixBusinessText(po.supplierName),
        supplierId:
          po.supplierId && bannedSupplierIds.has(po.supplierId) ? '' : po.supplierId,
        items: (po.items || []).map((line) => ({
          ...line,
          productName: cleanProductName(line.productName),
        })),
      }))
    : data.purchaseOrders;

  const grns = Array.isArray(data.grns)
    ? data.grns.map((g) => ({
        ...g,
        supplierName: isBannedSupplierName(g.supplierName)
          ? ''
          : fixBusinessText(g.supplierName),
        supplierId:
          g.supplierId && bannedSupplierIds.has(g.supplierId) ? '' : g.supplierId,
        items: (g.items || []).map((line) => ({
          ...line,
          productName: cleanProductName(line.productName),
        })),
      }))
    : data.grns;

  const sales = Array.isArray(data.sales)
    ? data.sales.map((sale) => ({
        ...sale,
        items: (sale.items || []).map((item) => ({
          ...item,
          productName: cleanProductName(item.productName),
        })),
      }))
    : data.sales;

  const heldSales = Array.isArray(data.heldSales)
    ? data.heldSales.map((h) => ({
        ...h,
        items: (h.items || []).map((item) => ({
          ...item,
          productName: cleanProductName(item.productName),
        })),
      }))
    : data.heldSales;

  const quotations = Array.isArray(data.quotations)
    ? data.quotations.map((q) => ({
        ...q,
        items: (q.items || []).map((item) => ({
          ...item,
          productName: cleanProductName(item.productName),
        })),
      }))
    : data.quotations;

  const stockAdjustments = Array.isArray(data.stockAdjustments)
    ? data.stockAdjustments.map((a) => ({
        ...a,
        productName: cleanProductName(a.productName),
      }))
    : data.stockAdjustments;

  const stockwalks = Array.isArray(data.stockwalks)
    ? data.stockwalks.map((sw) => ({
        ...sw,
        items: (sw.items || []).map((l) => ({
          ...l,
          productName: cleanProductName(l.productName),
        })),
      }))
    : data.stockwalks;

  const productionRecipes = Array.isArray(data.productionRecipes)
    ? data.productionRecipes.map((r) => ({
        ...r,
        name: cleanProductName(r.name),
        ingredients: (r.ingredients || []).map((ing) => ({
          ...ing,
          productName: cleanProductName(ing.productName),
        })),
      }))
    : data.productionRecipes;

  const productionBatches = Array.isArray(data.productionBatches)
    ? data.productionBatches.map((b) => ({
        ...b,
        recipeName: cleanProductName(b.recipeName),
        finishedProductName: cleanProductName(b.finishedProductName),
        ingredientsUsed: (b.ingredientsUsed || []).map((ing) => ({
          ...ing,
          productName: cleanProductName(ing.productName),
        })),
      }))
    : data.productionBatches;

  const productionVariances = Array.isArray(data.productionVariances)
    ? data.productionVariances.map((v) => ({
        ...v,
        productName: cleanProductName(v.productName),
        recipeName: v.recipeName ? cleanProductName(v.recipeName) : v.recipeName,
      }))
    : data.productionVariances;

  const commissionDispatches = Array.isArray(data.commissionDispatches)
    ? data.commissionDispatches.map((d) => ({
        ...d,
        items: (d.items || []).map((item) => ({
          ...item,
          productName: cleanProductName(item.productName),
        })),
        balances: (d.balances || []).map((bal) => ({
          ...bal,
          items: (bal.items || []).map((it) => ({
            ...it,
            productName: cleanProductName(it.productName),
          })),
        })),
      }))
    : data.commissionDispatches;

  return {
    ...data,
    ...(suppliers !== undefined ? { suppliers } : {}),
    ...(products !== undefined ? { products } : {}),
    ...(purchaseOrders !== undefined ? { purchaseOrders } : {}),
    ...(grns !== undefined ? { grns } : {}),
    ...(sales !== undefined ? { sales } : {}),
    ...(heldSales !== undefined ? { heldSales } : {}),
    ...(quotations !== undefined ? { quotations } : {}),
    ...(stockAdjustments !== undefined ? { stockAdjustments } : {}),
    ...(stockwalks !== undefined ? { stockwalks } : {}),
    ...(productionRecipes !== undefined ? { productionRecipes } : {}),
    ...(productionBatches !== undefined ? { productionBatches } : {}),
    ...(productionVariances !== undefined ? { productionVariances } : {}),
    ...(commissionDispatches !== undefined ? { commissionDispatches } : {}),
  };
}
