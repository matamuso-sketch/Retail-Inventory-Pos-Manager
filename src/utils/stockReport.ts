import {
  Department,
  GrnRecord,
  Product,
  ProductionVarianceRecord,
  Sale,
  StockAdjustment,
  StockwalkReport,
} from '../types/retail';
import { round2 } from './packUtils';

export type StockReportGroupBy = 'DEPARTMENT' | 'SUB_DEPARTMENT';

export interface StockReportRow {
  department: string;
  subDepartment?: string;
  openingStockCost: number;
  purchasesCost: number;
  adjustmentsCost: number;
  varianceCost: number;
  salesSelling: number;
  cogsCost: number;
  grossProfitUsd: number;
  grossProfitPct: number;
  closingStockCost: number;
}

export interface StockReportResult {
  rows: StockReportRow[];
  totals: StockReportRow;
  departments: string[];
  subDepartments: string[];
}

export function toLocalDateKey(isoOrDate: string): string {
  if (!isoOrDate) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) return isoOrDate;
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate.slice(0, 10);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayLocalDateKey(): string {
  return toLocalDateKey(new Date().toISOString());
}

export function getMonthStartLocalDateKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}-01`;
}

export function computeStockReport({
  products,
  sales,
  grns,
  stockwalks,
  stockAdjustments,
  productionVariances = [],
  configuredDepartments = [],
  dateFrom,
  dateTo,
  departmentFilter = 'ALL',
  subDepartmentFilter = 'ALL',
  groupBy = 'DEPARTMENT',
}: {
  products: Product[];
  sales: Sale[];
  grns: GrnRecord[];
  stockwalks: StockwalkReport[];
  stockAdjustments: StockAdjustment[];
  productionVariances?: ProductionVarianceRecord[];
  configuredDepartments?: Department[];
  dateFrom: string;
  dateTo: string;
  departmentFilter?: string;
  subDepartmentFilter?: string;
  groupBy?: StockReportGroupBy;
}): StockReportResult {
  const fromKey = dateFrom || '0000-01-01';
  const toKey = dateTo || '9999-12-31';

  const productMap = new Map<string, Product>();
  const deptSet = new Set<string>();
  const subDeptSet = new Set<string>();

  configuredDepartments.forEach((d) => {
    if (d.name.trim()) {
      deptSet.add(d.name.trim());
      if (departmentFilter === 'ALL' || d.name.trim() === departmentFilter) {
        d.subDepartments.forEach((s) => {
          if (s.name.trim()) subDeptSet.add(s.name.trim());
        });
      }
    }
  });

  const resolveDeptSub = (
    productId: string,
    explicitDept?: string,
    explicitSub?: string
  ): { dept: string; sub: string } => {
    const prod = productMap.get(productId);
    const dept = (explicitDept || prod?.category || 'Other').trim() || 'Other';
    const rawSub =
      explicitSub !== undefined && explicitSub !== ''
        ? explicitSub
        : prod?.subCategory || '';
    const sub = rawSub.trim() || 'General';
    return { dept, sub };
  };

  products.forEach((p) => {
    productMap.set(p.id, p);
    const dept = (p.category || 'Other').trim() || 'Other';
    const sub = (p.subCategory || '').trim();
    deptSet.add(dept);
    if (sub && (departmentFilter === 'ALL' || dept === departmentFilter)) {
      subDeptSet.add(sub);
    }
  });

  stockAdjustments.forEach((adj) => {
    const { dept, sub } = resolveDeptSub(adj.productId, adj.category, adj.subCategory);
    deptSet.add(dept);
    if (sub !== 'General' && (departmentFilter === 'ALL' || dept === departmentFilter)) {
      subDeptSet.add(sub);
    }
  });

  stockwalks.forEach((sw) => {
    sw.items.forEach((it) => {
      const { dept, sub } = resolveDeptSub(it.productId, it.category, it.subCategory);
      deptSet.add(dept);
      if (sub !== 'General' && (departmentFilter === 'ALL' || dept === departmentFilter)) {
        subDeptSet.add(sub);
      }
    });
  });

  grns.forEach((g) => {
    g.items.forEach((it) => {
      const { dept, sub } = resolveDeptSub(it.productId);
      deptSet.add(dept);
      if (sub !== 'General' && (departmentFilter === 'ALL' || dept === departmentFilter)) {
        subDeptSet.add(sub);
      }
    });
  });

  sales.forEach((s) => {
    s.items.forEach((it) => {
      const { dept, sub } = resolveDeptSub(it.productId);
      deptSet.add(dept);
      if (sub !== 'General' && (departmentFilter === 'ALL' || dept === departmentFilter)) {
        subDeptSet.add(sub);
      }
    });
  });

  productionVariances.forEach((v) => {
    const { dept, sub } = resolveDeptSub(v.productId, v.department, v.subDepartment);
    deptSet.add(dept);
    if (sub !== 'General' && (departmentFilter === 'ALL' || dept === departmentFilter)) {
      subDeptSet.add(sub);
    }
  });

  const departments = Array.from(deptSet).sort((a, b) => a.localeCompare(b));
  const subDepartments = Array.from(subDeptSet).sort((a, b) => a.localeCompare(b));

  const matchesFilter = (dept: string, sub: string): boolean => {
    if (departmentFilter && departmentFilter !== 'ALL' && dept !== departmentFilter) {
      return false;
    }
    if (subDepartmentFilter && subDepartmentFilter !== 'ALL') {
      if (subDepartmentFilter === 'GENERAL') {
        if (sub !== 'General') return false;
      } else if (sub !== subDepartmentFilter) {
        return false;
      }
    }
    return true;
  };

  const getBucketKey = (dept: string, sub: string): string => {
    if (groupBy === 'SUB_DEPARTMENT') {
      return `${dept} > ${sub}`;
    }
    return dept;
  };

  interface ReportBuckets {
    currentStockCost: number;
    afterPurchasesCost: number;
    afterAdjustmentsCost: number;
    afterAppliedVarianceCost: number;
    afterCogsCost: number;
    purchasesCost: number;
    adjustmentsCost: number;
    stockwalkVarianceCost: number;
    productionVarianceCost: number;
    salesSelling: number;
    cogsCost: number;
  }

  const buckets = new Map<string, ReportBuckets>();
  const ensureBucket = (key: string): ReportBuckets => {
    let b = buckets.get(key);
    if (!b) {
      b = {
        currentStockCost: 0,
        afterPurchasesCost: 0,
        afterAdjustmentsCost: 0,
        afterAppliedVarianceCost: 0,
        afterCogsCost: 0,
        purchasesCost: 0,
        adjustmentsCost: 0,
        stockwalkVarianceCost: 0,
        productionVarianceCost: 0,
        salesSelling: 0,
        cogsCost: 0,
      };
      buckets.set(key, b);
    }
    return b;
  };

  // Seed initial rows so empty filtered departments/sub-departments still show if configured
  if (groupBy === 'DEPARTMENT') {
    const targetDepts =
      departmentFilter && departmentFilter !== 'ALL'
        ? departments.filter((d) => d === departmentFilter)
        : departments;
    targetDepts.forEach((d) => {
      if (!subDepartmentFilter || subDepartmentFilter === 'ALL') {
        ensureBucket(d);
      }
    });
  } else {
    configuredDepartments.forEach((d) => {
      const dept = d.name.trim();
      if (!dept) return;
      if (departmentFilter && departmentFilter !== 'ALL' && dept !== departmentFilter) return;
      d.subDepartments.forEach((s) => {
        const sub = s.name.trim();
        if (!sub) return;
        if (matchesFilter(dept, sub)) {
          ensureBucket(getBucketKey(dept, sub));
        }
      });
    });
  }

  // 1. Live stock asset at Cost Price
  products.forEach((p) => {
    const { dept, sub } = resolveDeptSub(p.id, p.category, p.subCategory);
    if (!matchesFilter(dept, sub)) return;
    const key = getBucketKey(dept, sub);
    ensureBucket(key).currentStockCost += (Number(p.stockUnits) || 0) * (Number(p.unitCost) || 0);
  });

  // 2. GRV Purchases (at Cost Price)
  grns.forEach((grn) => {
    const dateKey = toLocalDateKey(grn.createdAt);
    grn.items.forEach((line) => {
      const { dept, sub } = resolveDeptSub(line.productId);
      if (!matchesFilter(dept, sub)) return;
      const b = ensureBucket(getBucketKey(dept, sub));
      const costVal = Number(line.lineTotalUsd) || 0;
      if (dateKey > toKey) {
        b.afterPurchasesCost += costVal;
      } else if (dateKey >= fromKey && dateKey <= toKey) {
        b.purchasesCost += costVal;
      }
    });
  });

  // 3. Stock Adjustments (+ Stock In, - Stock Out / Damage / Shrinkage) at Cost Price
  stockAdjustments.forEach((adj) => {
    const { dept, sub } = resolveDeptSub(adj.productId, adj.category, adj.subCategory);
    if (!matchesFilter(dept, sub)) return;
    const b = ensureBucket(getBucketKey(dept, sub));
    const dateKey = toLocalDateKey(adj.createdAt);
    const val = Number(adj.valueUsd) || 0;
    if (dateKey > toKey) {
      b.afterAdjustmentsCost += val;
    } else if (dateKey >= fromKey && dateKey <= toKey) {
      b.adjustmentsCost += val;
    }
  });

  // 4. Stocktake Variance (Counted - System) at Cost Price
  stockwalks.forEach((sw) => {
    const dateKey = toLocalDateKey(sw.createdAt);
    const applied = sw.appliedToInventory !== false;
    sw.items.forEach((item) => {
      const { dept, sub } = resolveDeptSub(item.productId, item.category, item.subCategory);
      if (!matchesFilter(dept, sub)) return;
      const b = ensureBucket(getBucketKey(dept, sub));
      const val = Number(item.varianceValueUsd) || 0;
      if (dateKey > toKey) {
        if (applied) {
          b.afterAppliedVarianceCost += val;
        }
      } else if (dateKey >= fromKey && dateKey <= toKey) {
        b.stockwalkVarianceCost += val;
      }
    });
  });

  // 4b. Production & Manual Variances (Actual Cost > Standard Cost => negative variance reducing Profit & GP%)
  productionVariances.forEach((pv) => {
    const dateKey = toLocalDateKey(pv.createdAt);
    if (dateKey < fromKey || dateKey > toKey) return;
    const { dept, sub } = resolveDeptSub(pv.productId, pv.department, pv.subDepartment);
    if (!matchesFilter(dept, sub)) return;
    const b = ensureBucket(getBucketKey(dept, sub));
    b.productionVarianceCost += Number(pv.costVarianceUsd) || 0;
  });

  // 5. Sales (at Selling Price) and Cost of Goods Sold (at Cost Price)
  sales.forEach((sale) => {
    const dateKey = toLocalDateKey(sale.createdAt);
    const discountFactor =
      sale.discountUsd > 0 && sale.subtotalUsd > 0
        ? Math.max(0, sale.totalUsd / sale.subtotalUsd)
        : 1;

    sale.items.forEach((item) => {
      const { dept, sub } = resolveDeptSub(item.productId);
      if (!matchesFilter(dept, sub)) return;
      const b = ensureBucket(getBucketKey(dept, sub));
      const cogsVal = (Number(item.qtyUnits) || 0) * (Number(item.unitCost) || 0);
      const sellingVal = (Number(item.lineTotal) || 0) * discountFactor;
      if (dateKey > toKey) {
        b.afterCogsCost += cogsVal;
      } else if (dateKey >= fromKey && dateKey <= toKey) {
        b.salesSelling += sellingVal;
        b.cogsCost += cogsVal;
      }
    });
  });

  const sortedKeys = Array.from(buckets.keys()).sort((a, b) => a.localeCompare(b));

  const rows: StockReportRow[] = sortedKeys.map((key) => {
    const b = ensureBucket(key);
    const closingStockCost = round2(
      b.currentStockCost -
        b.afterPurchasesCost -
        b.afterAdjustmentsCost -
        b.afterAppliedVarianceCost +
        b.afterCogsCost
    );
    const purchasesCost = round2(b.purchasesCost);
    const adjustmentsCost = round2(b.adjustmentsCost);
    const stockwalkVariance = round2(b.stockwalkVarianceCost);
    const productionVariance = round2(b.productionVarianceCost);
    const varianceCost = round2(stockwalkVariance + productionVariance);
    const salesSelling = round2(b.salesSelling);
    const cogsCost = round2(b.cogsCost);
    const openingStockCost = round2(
      closingStockCost - purchasesCost - adjustmentsCost - stockwalkVariance + cogsCost
    );
    // Department Profit: Sales - COGS + Variance (so negative variance reduces profit & GP%)
    const grossProfitUsd = round2(salesSelling - cogsCost + varianceCost);
    const grossProfitPct =
      salesSelling > 0
        ? round2((grossProfitUsd / salesSelling) * 100)
        : varianceCost < 0
        ? -100
        : 0;

    return {
      department: key,
      openingStockCost,
      purchasesCost,
      adjustmentsCost,
      varianceCost,
      salesSelling,
      cogsCost,
      grossProfitUsd,
      grossProfitPct,
      closingStockCost,
    };
  });

  const sumOpening = round2(rows.reduce((s, r) => s + r.openingStockCost, 0));
  const sumPurchases = round2(rows.reduce((s, r) => s + r.purchasesCost, 0));
  const sumAdjustments = round2(rows.reduce((s, r) => s + r.adjustmentsCost, 0));
  const sumVariance = round2(rows.reduce((s, r) => s + r.varianceCost, 0));
  const sumSales = round2(rows.reduce((s, r) => s + r.salesSelling, 0));
  const sumCogs = round2(rows.reduce((s, r) => s + r.cogsCost, 0));
  const sumClosing = round2(rows.reduce((s, r) => s + r.closingStockCost, 0));
  const sumGrossProfit = round2(sumSales - sumCogs + sumVariance);
  const totalGpPct =
    sumSales > 0
      ? round2((sumGrossProfit / sumSales) * 100)
      : sumVariance < 0
      ? -100
      : 0;

  const totals: StockReportRow = {
    department: 'TOTAL',
    openingStockCost: sumOpening,
    purchasesCost: sumPurchases,
    adjustmentsCost: sumAdjustments,
    varianceCost: sumVariance,
    salesSelling: sumSales,
    cogsCost: sumCogs,
    grossProfitUsd: sumGrossProfit,
    grossProfitPct: totalGpPct,
    closingStockCost: sumClosing,
  };

  return {
    rows,
    totals,
    departments,
    subDepartments,
  };
}
