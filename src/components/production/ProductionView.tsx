import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChefHat,
  CheckCircle2,
  Edit3,
  History,
  Lock,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { ProductionBatch, ProductionRecipe, ProductionVarianceReason } from '../../types/retail';
import {
  downloadProductionReportToCsv,
  downloadProductionReportToExcel,
} from '../../utils/excelExport';
import { formatUsd, round2 } from '../../utils/packUtils';
import { downloadProductionReportPdf } from '../../utils/pdfExport';
import { getMonthStartLocalDateKey, getTodayLocalDateKey, toLocalDateKey } from '../../utils/stockReport';
import { ReportExportBar } from '../reports/ReportExportBar';

type ProductionTab = 'RECIPES' | 'HISTORY' | 'VARIANCES';

const VARIANCE_REASONS: Exclude<ProductionVarianceReason, 'Production Variance'>[] = [
  'Wastage',
  'Breakage',
  'Spillage',
  'Theft',
  'Extra Used',
  'Counting Error',
];

export const ProductionView: React.FC = () => {
  const {
    products,
    departments,
    shopProfile,
    productionRecipes,
    productionBatches,
    productionVariances,
    createProductionRecipe,
    deleteProductionRecipe,
    produceRecipeBatch,
    applyBatchPriceCostEdit,
    addManualVariance,
    deleteProductionVariance,
  } = useRetail();

  const [tab, setTab] = useState<ProductionTab>('RECIPES');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState(getMonthStartLocalDateKey);
  const [dateTo, setDateTo] = useState(getTodayLocalDateKey);
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  // + New Recipe Modal
  const [showNewRecipe, setShowNewRecipe] = useState(false);
  const [recipeName, setRecipeName] = useState('');
  const [recipeDept, setRecipeDept] = useState(departments[0]?.name || 'Groceries');
  const [recipeSellPrice, setRecipeSellPrice] = useState('');
  const [recipeIngredients, setRecipeIngredients] = useState<
    Array<{ productId: string; qtyPerUnit: string }>
  >([]);
  const [ingPickId, setIngPickId] = useState('');
  const [ingPickQty, setIngPickQty] = useState('1');
  const [recipeError, setRecipeError] = useState('');

  // Make Now Modal
  const [makeRecipe, setMakeRecipe] = useState<ProductionRecipe | null>(null);
  const [qtyToMake, setQtyToMake] = useState('1');
  const [actualCostOverride, setActualCostOverride] = useState('');
  const [makeError, setMakeError] = useState('');

  // Edit Batch Cost & Sell Price Modal
  const [editBatch, setEditBatch] = useState<ProductionBatch | null>(null);
  const [editCostInput, setEditCostInput] = useState('');
  const [editSellInput, setEditSellInput] = useState('');
  const [editScope, setEditScope] = useState<'THIS_BATCH' | 'ALL_STOCK'>('ALL_STOCK');
  const [editError, setEditError] = useState('');

  // Manual Variance Modal
  const [showVarModal, setShowVarModal] = useState(false);
  const [varProdId, setVarProdId] = useState('');
  const [varQty, setVarQty] = useState('0');
  const [varCostUsd, setVarCostUsd] = useState('0');
  const [varReason, setVarReason] =
    useState<Exclude<ProductionVarianceReason, 'Production Variance'>>('Wastage');
  const [varNotes, setVarNotes] = useState('');
  const [varError, setVarError] = useState('');

  // Admin PIN Modal for deleting variance
  const [pinTargetVarId, setPinTargetVarId] = useState<string | null>(null);
  const [adminPinInput, setAdminPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const prodMap = useMemo(() => {
    const m = new Map<string, (typeof products)[number]>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const deptNames = useMemo(() => {
    const set = new Set<string>();
    departments.forEach((d) => set.add(d.name));
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    productionRecipes.forEach((r) => {
      if (r.department) set.add(r.department);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [departments, products, productionRecipes]);

  const liveRecipeCost = (rcp: ProductionRecipe): number => {
    return round2(
      rcp.ingredients.reduce((sum, ing) => {
        const live = prodMap.get(ing.productId);
        return sum + ing.qtyPerUnit * (Number(live?.unitCost ?? ing.unitCostAtSave) || 0);
      }, 0)
    );
  };

  const draftStandardCost = useMemo(() => {
    return round2(
      recipeIngredients.reduce((sum, line) => {
        const p = prodMap.get(line.productId);
        const qty = Math.max(0, Number(line.qtyPerUnit) || 0);
        return sum + qty * (Number(p?.unitCost) || 0);
      }, 0)
    );
  }, [recipeIngredients, prodMap]);

  const filteredRecipes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return productionRecipes.filter((r) => {
      if (deptFilter !== 'ALL' && r.department !== deptFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.productName.toLowerCase().includes(q))
      );
    });
  }, [productionRecipes, deptFilter, search]);

  const filteredBatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromKey = dateFrom || '0000-01-01';
    const toKey = dateTo || '9999-12-31';
    return productionBatches.filter((b) => {
      const dk = toLocalDateKey(b.createdAt);
      if (dk < fromKey || dk > toKey) return false;
      if (deptFilter !== 'ALL' && b.department !== deptFilter) return false;
      if (!q) return true;
      return (
        b.recipeName.toLowerCase().includes(q) ||
        b.finishedProductName.toLowerCase().includes(q) ||
        b.madeBy.toLowerCase().includes(q)
      );
    });
  }, [productionBatches, dateFrom, dateTo, deptFilter, search]);

  const filteredVariances = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromKey = dateFrom || '0000-01-01';
    const toKey = dateTo || '9999-12-31';
    return productionVariances.filter((v) => {
      const dk = toLocalDateKey(v.createdAt);
      if (dk < fromKey || dk > toKey) return false;
      if (deptFilter !== 'ALL' && v.department !== deptFilter) return false;
      if (!q) return true;
      return (
        v.productName.toLowerCase().includes(q) ||
        v.reason.toLowerCase().includes(q) ||
        (v.notes || '').toLowerCase().includes(q)
      );
    });
  }, [productionVariances, dateFrom, dateTo, deptFilter, search]);

  const handleAddDraftIngredient = () => {
    if (!ingPickId) {
      setRecipeError('Select an ingredient product from stock.');
      return;
    }
    const qty = Number(ingPickQty) || 0;
    if (qty <= 0) {
      setRecipeError('Ingredient qty must be greater than 0.');
      return;
    }
    setRecipeError('');
    setRecipeIngredients((prev) => {
      const idx = prev.findIndex((x) => x.productId === ingPickId);
      if (idx >= 0) {
        return prev.map((x, i) =>
          i === idx
            ? { ...x, qtyPerUnit: String(round2((Number(x.qtyPerUnit) || 0) + qty)) }
            : x
        );
      }
      return [...prev, { productId: ingPickId, qtyPerUnit: String(qty) }];
    });
    setIngPickId('');
    setIngPickQty('1');
  };

  const handleSaveRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createProductionRecipe({
      name: recipeName,
      department: recipeDept,
      sellPrice: Number(recipeSellPrice) || 0,
      ingredients: recipeIngredients.map((i) => ({
        productId: i.productId,
        qtyPerUnit: Number(i.qtyPerUnit) || 0,
      })),
    });
    if (!res.ok || !res.recipe) {
      setRecipeError(res.error || 'Could not save recipe.');
      return;
    }
    setShowNewRecipe(false);
    setRecipeName('');
    setRecipeSellPrice('');
    setRecipeIngredients([]);
    setRecipeError('');
    setToast({
      ok: true,
      text: `Recipe "${res.recipe.name}" created & added to POS/Stock.`,
    });
  };

  // Make Now Calculations
  const makeQtyNum = Math.max(0, Number(qtyToMake) || 0);
  const makeBreakdown = useMemo(() => {
    if (!makeRecipe) return { lines: [], shortfall: null as string | null, stdUnitCost: 0 };
    let shortfall: string | null = null;
    const lines = makeRecipe.ingredients.map((ing) => {
      const p = prodMap.get(ing.productId);
      const have = Number(p?.stockUnits) || 0;
      const need = Math.round(ing.qtyPerUnit * makeQtyNum * 1000) / 1000;
      const enough = Boolean(p) && have >= need - 1e-6;
      if (!enough && !shortfall && makeQtyNum > 0) {
        shortfall = `Not enough ${p?.name || ing.productName} - Have ${have}, Need ${need}`;
      }
      return {
        ...ing,
        have,
        need,
        enough,
        unitCost: Number(p?.unitCost ?? ing.unitCostAtSave) || 0,
      };
    });
    const stdUnitCost = liveRecipeCost(makeRecipe);
    return { lines, shortfall, stdUnitCost };
  }, [makeRecipe, makeQtyNum, prodMap]);

  const openMakeModal = (rcp: ProductionRecipe) => {
    const std = liveRecipeCost(rcp);
    setMakeRecipe(rcp);
    setQtyToMake('1');
    setActualCostOverride(std.toFixed(2));
    setMakeError('');
  };

  const handleConfirmMake = (e: React.FormEvent) => {
    e.preventDefault();
    if (!makeRecipe) return;
    const overrideCost =
      actualCostOverride.trim() !== '' ? Number(actualCostOverride) : undefined;
    const res = produceRecipeBatch({
      recipeId: makeRecipe.id,
      qtyToMake: Number(qtyToMake) || 0,
      actualUnitCostOverride: overrideCost,
    });
    if (!res.ok || !res.batch) {
      setMakeError(res.error || 'Cannot complete production.');
      return;
    }
    const createdBatch = res.batch;
    setMakeRecipe(null);
    setMakeError('');
    setToast({
      ok: true,
      text: `Made ${createdBatch.qtyMade}x ${createdBatch.finishedProductName} (Cost ${formatUsd(createdBatch.totalActualCostUsd)}).`,
    });
    // Offer immediate post-production Cost/Sell Price adjustment as requested in Section 9
    setEditBatch(createdBatch);
    setEditCostInput(createdBatch.actualUnitCost.toFixed(2));
    setEditSellInput(createdBatch.sellPriceAtProduction.toFixed(2));
    setEditScope('ALL_STOCK');
    setEditError('');
  };

  const openEditBatchModal = (b: ProductionBatch) => {
    const liveProd = prodMap.get(b.finishedProductId);
    setEditBatch(b);
    setEditCostInput(b.actualUnitCost.toFixed(2));
    setEditSellInput((liveProd?.sellingPrice ?? b.sellPriceAtProduction).toFixed(2));
    setEditScope(b.priceScope || 'ALL_STOCK');
    setEditError('');
  };

  const editNewCost = round2(Math.max(0, Number(editCostInput) || 0));
  const editNewSell = round2(Math.max(0, Number(editSellInput) || 0));
  const editPreviewVariance = editBatch
    ? round2((editBatch.standardUnitCost - editNewCost) * editBatch.qtyMade)
    : 0;
  const showLossWarning = editBatch !== null && editNewCost > editNewSell;

  const handleSaveBatchPriceCost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editBatch) return;
    const res = applyBatchPriceCostEdit({
      batchId: editBatch.id,
      newActualUnitCost: editNewCost,
      newSellPrice: editNewSell,
      scope: editScope,
    });
    if (!res.ok) {
      setEditError(res.error || 'Failed to update batch cost/sell price.');
      return;
    }
    setEditBatch(null);
    setToast({
      ok: true,
      text: `Updated cost & sell price (${editScope === 'THIS_BATCH' ? 'This Batch Only' : 'All Stock'}).`,
    });
  };

  const handleSaveManualVariance = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addManualVariance({
      productId: varProdId,
      qtyVariance: Number(varQty) || 0,
      costVarianceUsd: Number(varCostUsd) || 0,
      reason: varReason,
      notes: varNotes,
    });
    if (!res.ok) {
      setVarError(res.error || 'Could not save variance.');
      return;
    }
    setShowVarModal(false);
    setVarProdId('');
    setVarQty('0');
    setVarCostUsd('0');
    setVarNotes('');
    setVarError('');
    setToast({ ok: true, text: `Recorded ${varReason} variance.` });
  };

  const handleConfirmDeleteVariance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinTargetVarId) return;
    const res = deleteProductionVariance(pinTargetVarId, adminPinInput);
    if (!res.ok) {
      setPinError(res.error || 'Invalid Admin PIN.');
      return;
    }
    setPinTargetVarId(null);
    setAdminPinInput('');
    setPinError('');
    setToast({ ok: true, text: 'Variance record deleted.' });
  };

  const netVarianceTotal = round2(
    filteredVariances.reduce((s, v) => s + (Number(v.costVarianceUsd) || 0), 0)
  );

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[18px] font-bold text-white flex items-center gap-2">
            <ChefHat className="w-5 h-5 text-emerald-400" />
            <span>Production &amp; Recipes</span>
          </h1>
          <p className="text-[12px] text-neutral-400">
            Recipes, batch manufacturing, ingredient deductions, and cost/wastage variances
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowVarModal(true);
              setVarError('');
            }}
            className="min-h-[38px] px-3 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 border border-amber-600/60 text-amber-300 text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Log Variance</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowNewRecipe(true);
              setRecipeError('');
            }}
            className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Recipe</span>
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`px-3 py-2.5 rounded-xl border text-[12px] font-bold flex items-center justify-between gap-2 ${
            toast.ok
              ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
              : 'bg-rose-950/60 border-rose-700 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="px-1.5 text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="grid grid-cols-3 gap-1.5 bg-neutral-900 border border-neutral-800 rounded-xl p-1">
        {(
          [
            { id: 'RECIPES', label: `Recipes (${productionRecipes.length})` },
            { id: 'HISTORY', label: `History (${productionBatches.length})` },
            { id: 'VARIANCES', label: `Variances (${productionVariances.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[36px] px-2 rounded-lg text-[12px] font-bold transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-emerald-600 text-white'
                : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-4 gap-2">
        <div className="relative">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search recipe, item..."
            className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl pl-9 pr-3 text-[12px] text-white"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white"
        >
          <option value="ALL">All Departments</option>
          {deptNames.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        {tab !== 'RECIPES' && (
          <>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white font-mono"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white font-mono"
            />
          </>
        )}
      </div>

      {/* TAB 1: RECIPES */}
      {tab === 'RECIPES' && (
        <div className="space-y-2">
          {filteredRecipes.length === 0 ? (
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center space-y-2">
              <ChefHat className="w-8 h-8 mx-auto text-neutral-500" />
              <p className="text-[13px] font-bold text-neutral-300">No production recipes yet</p>
              <p className="text-[12px] text-neutral-500">
                Create a recipe with stock ingredients and sell the finished item in POS.
              </p>
            </div>
          ) : (
            filteredRecipes.map((rcp) => {
              const stdCost = liveRecipeCost(rcp);
              const liveProd = prodMap.get(rcp.finishedProductId);
              const currentSell = liveProd?.sellingPrice ?? rcp.sellPrice;
              const currentStock = liveProd?.stockUnits ?? 0;
              const marginLoss = stdCost > currentSell;
              return (
                <div
                  key={rcp.id}
                  className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-[15px] font-extrabold text-white">{rcp.name}</div>
                      <div className="text-[11px] text-neutral-400">
                        {rcp.department} · POS Stock:{' '}
                        <span className="font-mono font-bold text-white">{currentStock}</span> ·
                        Std Cost:{' '}
                        <span className="font-mono font-bold text-amber-300">
                          {formatUsd(stdCost)}
                        </span>{' '}
                        · Sell:{' '}
                        <span className="font-mono font-bold text-emerald-400">
                          {formatUsd(currentSell)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openMakeModal(rcp)}
                        className="min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Make Now</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteProductionRecipe(rcp.id)}
                        className="min-h-[36px] px-2.5 rounded-xl bg-neutral-950 hover:bg-rose-950/60 border border-neutral-800 text-neutral-400 hover:text-rose-400 cursor-pointer"
                        title="Delete Recipe"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {marginLoss && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-rose-950/70 border border-rose-700 text-rose-200 text-[11px] font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <span>
                        You are losing money - Cost {formatUsd(stdCost)} &gt; Sell{' '}
                        {formatUsd(currentSell)} - Increase Sell Price?
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {rcp.ingredients.map((ing) => {
                      const live = prodMap.get(ing.productId);
                      return (
                        <span
                          key={ing.productId}
                          className="px-2 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] text-neutral-300 font-mono"
                        >
                          {ing.qtyPerUnit} {ing.baseUnit} × {ing.productName} (avail:{' '}
                          {live?.stockUnits ?? 0})
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: PRODUCTION HISTORY */}
      {tab === 'HISTORY' && (
        <div className="space-y-3">
          <ReportExportBar
            compact
            onExportPdf={() =>
              downloadProductionReportPdf({
                batches: filteredBatches,
                variances: filteredVariances,
                dateFrom,
                dateTo,
                department: deptFilter,
                shopProfile,
              })
            }
            onExportExcel={() =>
              downloadProductionReportToExcel({
                batches: filteredBatches,
                variances: filteredVariances,
                dateFrom,
                dateTo,
                department: deptFilter,
                shopName: shopProfile.shopName,
              })
            }
            onExportCsv={() =>
              downloadProductionReportToCsv({
                batches: filteredBatches,
                variances: filteredVariances,
                dateFrom,
                dateTo,
                department: deptFilter,
                shopName: shopProfile.shopName,
              })
            }
          />

          {filteredBatches.length === 0 ? (
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center text-[12px] text-neutral-400">
              <History className="w-7 h-7 mx-auto mb-1 text-neutral-500" />
              No production batches in selected period.
            </div>
          ) : (
            filteredBatches.map((b) => {
              const liveProd = prodMap.get(b.finishedProductId);
              const sellPrice = liveProd?.sellingPrice ?? b.sellPriceAtProduction;
              const losing = b.varianceCostUsd < 0 && b.actualUnitCost > sellPrice;
              return (
                <div
                  key={b.id}
                  className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2 text-[12px]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-white text-[14px]">
                        {b.recipeName} × <span className="font-mono text-emerald-400">{b.qtyMade}</span>
                      </div>
                      <div className="text-neutral-400 text-[11px]">
                        {new Date(b.createdAt).toLocaleString()} · {b.department} · Made by {b.madeBy}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-white font-bold">
                        Actual: {formatUsd(b.totalActualCostUsd)} ({formatUsd(b.actualUnitCost)}/u)
                      </div>
                      <div
                        className={
                          b.varianceCostUsd < 0
                            ? 'text-rose-400 font-bold'
                            : b.varianceCostUsd > 0
                            ? 'text-emerald-400 font-bold'
                            : 'text-neutral-400'
                        }
                      >
                        Var: {b.varianceCostUsd >= 0 ? '+' : ''}
                        {formatUsd(b.varianceCostUsd)}
                      </div>
                    </div>
                  </div>

                  {losing && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-rose-950/70 border border-rose-700 text-rose-200 text-[11px] font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <span>
                        You are losing money - Cost {formatUsd(b.actualUnitCost)} &gt; Sell{' '}
                        {formatUsd(sellPrice)} - Increase Sell Price?
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-neutral-800">
                    <div className="text-[11px] text-neutral-400">
                      Std Cost: <span className="font-mono">{formatUsd(b.standardUnitCost)}/u</span> ·
                      Sell: <span className="font-mono text-emerald-400">{formatUsd(sellPrice)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditBatchModal(b)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-[11px] font-bold text-neutral-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit Cost / Sell Price</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: VARIANCES & WASTAGE */}
      {tab === 'VARIANCES' && (
        <div className="space-y-2.5">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex items-center justify-between text-[12px]">
            <span className="text-neutral-300 font-semibold">
              Total Variance Impact in Period (Negative reduces Dept Profit &amp; Shop Profit)
            </span>
            <span
              className={`font-mono font-extrabold text-[15px] ${
                netVarianceTotal < 0 ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              {netVarianceTotal >= 0 ? '+' : ''}
              {formatUsd(netVarianceTotal)}
            </span>
          </div>

          {filteredVariances.length === 0 ? (
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center text-[12px] text-neutral-400">
              0 variance adjustments in selected period.
            </div>
          ) : (
            filteredVariances.map((v) => {
              const liveProd = prodMap.get(v.productId);
              const losing =
                v.costVarianceUsd < 0 &&
                liveProd &&
                liveProd.unitCost > liveProd.sellingPrice;
              return (
                <div
                  key={v.id}
                  className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-[12px]"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white flex items-center gap-2 flex-wrap">
                      <span>{v.productName}</span>
                      <span className="px-2 py-0.5 rounded-md bg-neutral-950 border border-neutral-700 text-[10px] text-amber-300">
                        {v.reason}
                      </span>
                    </div>
                    <div className="text-neutral-400 text-[11px]">
                      {new Date(v.createdAt).toLocaleString()} · {v.department} · By {v.recordedBy}
                      {v.notes ? ` · ${v.notes}` : ''}
                    </div>
                    {losing && liveProd && (
                      <div className="text-rose-400 text-[11px] font-bold mt-1">
                        You are losing money - Cost {formatUsd(liveProd.unitCost)} &gt; Sell{' '}
                        {formatUsd(liveProd.sellingPrice)} - Increase Sell Price?
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right font-mono">
                      {v.qtyVariance !== 0 && (
                        <div className="text-neutral-300 text-[11px]">
                          Qty: {v.qtyVariance > 0 ? `+${v.qtyVariance}` : v.qtyVariance}
                        </div>
                      )}
                      <div
                        className={`font-bold ${
                          v.costVarianceUsd < 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {v.costVarianceUsd >= 0 ? '+' : ''}
                        {formatUsd(v.costVarianceUsd)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPinTargetVarId(v.id);
                        setAdminPinInput('');
                        setPinError('');
                      }}
                      className="p-2 rounded-lg bg-neutral-950 hover:bg-rose-950/70 border border-neutral-800 text-neutral-400 hover:text-rose-400 cursor-pointer"
                      title="Delete Variance (Admin PIN Required)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* MODAL: NEW RECIPE */}
      {showNewRecipe && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 overflow-y-auto">
          <form
            onSubmit={handleSaveRecipe}
            className="w-full max-w-lg bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 my-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-white">+ New Production Recipe</h3>
              <button
                type="button"
                onClick={() => setShowNewRecipe(false)}
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Recipe / Finished Item Name
                </label>
                <input
                  type="text"
                  required
                  value={recipeName}
                  onChange={(e) => setRecipeName(e.target.value)}
                  placeholder="e.g. Fresh Meat Pie"
                  className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white text-[13px]"
                />
              </div>
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Department
                </label>
                <select
                  value={recipeDept}
                  onChange={(e) => setRecipeDept(e.target.value)}
                  className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white text-[13px]"
                >
                  {deptNames.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Sell Price ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={recipeSellPrice}
                onChange={(e) => setRecipeSellPrice(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono text-[13px]"
              />
            </div>

            <div className="border-t border-neutral-800 pt-2.5 space-y-2">
              <div className="text-[12px] font-bold text-neutral-300">
                Ingredients Needed per 1 Finished Item
              </div>
              <div className="flex gap-2">
                <select
                  value={ingPickId}
                  onChange={(e) => setIngPickId(e.target.value)}
                  className="flex-1 min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white"
                >
                  <option value="">Select ingredient from stock...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.stockUnits} {p.baseUnit || 'Units'} @ {formatUsd(p.unitCost)})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={ingPickQty}
                  onChange={(e) => setIngPickQty(e.target.value)}
                  className="w-20 min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2 text-white font-mono text-[12px]"
                  placeholder="Qty"
                />
                <button
                  type="button"
                  onClick={handleAddDraftIngredient}
                  className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[12px] font-bold cursor-pointer"
                >
                  Add
                </button>
              </div>

              {recipeIngredients.length === 0 ? (
                <div className="text-[11px] text-amber-400 bg-amber-950/30 border border-amber-800/50 rounded-xl px-3 py-2">
                  Add 1 product to save
                </div>
              ) : (
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {recipeIngredients.map((line) => {
                    const p = prodMap.get(line.productId);
                    const qty = Number(line.qtyPerUnit) || 0;
                    const lineCost = round2(qty * (Number(p?.unitCost) || 0));
                    return (
                      <div
                        key={line.productId}
                        className="flex items-center justify-between gap-2 bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-1.5 text-[12px]"
                      >
                        <span className="text-neutral-200 truncate">
                          {qty} {p?.baseUnit || 'Units'} × {p?.name || 'Item'}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-amber-300">{formatUsd(lineCost)}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setRecipeIngredients((prev) =>
                                prev.filter((x) => x.productId !== line.productId)
                              )
                            }
                            className="text-neutral-500 hover:text-rose-400 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex items-center justify-between text-[12px] font-mono">
                <span className="text-neutral-400">Auto Cost per 1 Finished Item</span>
                <span className="text-emerald-400 font-extrabold">{formatUsd(draftStandardCost)}</span>
              </div>
            </div>

            {recipeError && (
              <div className="text-[12px] font-bold text-rose-300 bg-rose-950/60 border border-rose-800 rounded-xl px-3 py-2">
                {recipeError}
              </div>
            )}

            <button
              type="submit"
              disabled={!recipeName.trim() || recipeIngredients.length === 0}
              className="w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl font-bold cursor-pointer"
            >
              {recipeIngredients.length === 0 ? 'Add 1 product to save' : 'Save Recipe & POS Item'}
            </button>
          </form>
        </div>
      )}

      {/* MODAL: MAKE NOW */}
      {makeRecipe && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 overflow-y-auto">
          <form
            onSubmit={handleConfirmMake}
            className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 my-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-white">Make Now · {makeRecipe.name}</h3>
              <button
                type="button"
                onClick={() => setMakeRecipe(null)}
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Qty to Make
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  autoFocus
                  required
                  value={qtyToMake}
                  onChange={(e) => {
                    setQtyToMake(e.target.value);
                    setMakeError('');
                  }}
                  className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono text-[14px]"
                />
              </div>
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Actual Unit Cost ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={actualCostOverride}
                  onChange={(e) => setActualCostOverride(e.target.value)}
                  className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono text-[14px]"
                />
              </div>
            </div>

            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-1.5 text-[12px]">
              <div className="font-bold text-neutral-300">What Will Be USED:</div>
              {makeBreakdown.lines.map((line) => (
                <div
                  key={line.productId}
                  className={`flex items-center justify-between font-mono ${
                    line.enough ? 'text-neutral-200' : 'text-rose-400 font-bold'
                  }`}
                >
                  <span className="truncate">{line.productName}</span>
                  <span>
                    -{line.need} {line.baseUnit} (Have: {line.have})
                  </span>
                </div>
              ))}
              <div className="border-t border-neutral-800 pt-1.5 flex items-center justify-between font-bold text-emerald-400">
                <span>What Will Be MADE:</span>
                <span className="font-mono">
                  +{makeQtyNum} {makeRecipe.name}
                </span>
              </div>
            </div>

            {(makeBreakdown.shortfall || makeError) && (
              <div className="text-[12px] font-bold text-rose-300 bg-rose-950/60 border border-rose-800 rounded-xl px-3 py-2 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{makeError || makeBreakdown.shortfall}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={Boolean(makeBreakdown.shortfall) || makeQtyNum <= 0}
              className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl font-bold cursor-pointer"
            >
              Confirm Production
            </button>
          </form>
        </div>
      )}

      {/* MODAL: POST-PRODUCTION EDIT COST & SELL PRICE */}
      {editBatch && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 overflow-y-auto">
          <form
            onSubmit={handleSaveBatchPriceCost}
            className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 my-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-white">
                Edit Cost &amp; Sell Price · {editBatch.finishedProductName}
              </h3>
              <button
                type="button"
                onClick={() => setEditBatch(null)}
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Actual Cost Price / Unit ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={editCostInput}
                  onChange={(e) => setEditCostInput(e.target.value)}
                  className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Sell Price ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={editSellInput}
                  onChange={(e) => setEditSellInput(e.target.value)}
                  className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[12px] font-bold text-neutral-300">
                Apply to This Batch Only or All Stock?
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEditScope('THIS_BATCH')}
                  className={`min-h-[38px] rounded-xl border text-[12px] font-bold cursor-pointer ${
                    editScope === 'THIS_BATCH'
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-neutral-950 border-neutral-800 text-neutral-300'
                  }`}
                >
                  This Batch Only
                </button>
                <button
                  type="button"
                  onClick={() => setEditScope('ALL_STOCK')}
                  className={`min-h-[38px] rounded-xl border text-[12px] font-bold cursor-pointer ${
                    editScope === 'ALL_STOCK'
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-neutral-950 border-neutral-800 text-neutral-300'
                  }`}
                >
                  All Stock
                </button>
              </div>
            </div>

            <div className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex items-center justify-between text-[12px] font-mono">
              <span className="text-neutral-400">Production Variance Impact</span>
              <span
                className={
                  editPreviewVariance < 0
                    ? 'text-rose-400 font-bold'
                    : 'text-emerald-400 font-bold'
                }
              >
                {editPreviewVariance >= 0 ? '+' : ''}
                {formatUsd(editPreviewVariance)}
              </span>
            </div>

            {showLossWarning && (
              <div className="bg-rose-950/70 border border-rose-700 rounded-xl px-3 py-2 text-[12px] font-bold text-rose-200 flex items-center justify-between gap-2">
                <span>
                  You are losing money - Cost {formatUsd(editNewCost)} &gt; Sell{' '}
                  {formatUsd(editNewSell)} - Increase Sell Price?
                </span>
                <button
                  type="button"
                  onClick={() => setEditSellInput((editNewCost * 1.25).toFixed(2))}
                  className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] shrink-0 cursor-pointer"
                >
                  Fix Price
                </button>
              </div>
            )}

            {editError && (
              <div className="text-[12px] font-bold text-rose-300">{editError}</div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditBatch(null)}
                className="flex-1 min-h-[40px] rounded-xl bg-neutral-800 text-neutral-200 text-[12px] font-bold cursor-pointer"
              >
                Keep Current
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[12px] font-bold cursor-pointer"
              >
                Save Pricing
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: MANUAL VARIANCE ADJUSTMENT */}
      {showVarModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 overflow-y-auto">
          <form
            onSubmit={handleSaveManualVariance}
            className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 my-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-white">Manual Variance Adjustment</h3>
              <button
                type="button"
                onClick={() => setShowVarModal(false)}
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Product
              </label>
              <select
                required
                value={varProdId}
                onChange={(e) => setVarProdId(e.target.value)}
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white"
              >
                <option value="">Select product...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.stockUnits} {p.baseUnit || 'Units'} @ {formatUsd(p.unitCost)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Reason
              </label>
              <select
                value={varReason}
                onChange={(e) =>
                  setVarReason(
                    e.target.value as Exclude<ProductionVarianceReason, 'Production Variance'>
                  )
                }
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white"
              >
                {VARIANCE_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Qty Variance (+/-)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={varQty}
                  onChange={(e) => setVarQty(e.target.value)}
                  className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono text-[13px]"
                />
              </div>
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Cost Variance (+/- $)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={varCostUsd}
                  onChange={(e) => setVarCostUsd(e.target.value)}
                  className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono text-[13px]"
                />
              </div>
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Notes
              </label>
              <input
                type="text"
                value={varNotes}
                onChange={(e) => setVarNotes(e.target.value)}
                placeholder="Optional note..."
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white text-[13px]"
              />
            </div>

            {varError && (
              <div className="text-[12px] font-bold text-rose-300 bg-rose-950/60 border border-rose-800 rounded-xl px-3 py-2">
                {varError}
              </div>
            )}

            <button
              type="submit"
              className="w-full min-h-[42px] bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold cursor-pointer"
            >
              Save Variance
            </button>
          </form>
        </div>
      )}

      {/* MODAL: ADMIN PIN TO DELETE VARIANCE */}
      {pinTargetVarId && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3">
          <form
            onSubmit={handleConfirmDeleteVariance}
            className="w-full max-w-xs bg-neutral-900 border border-rose-700 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-white font-bold text-[14px]">
                <Lock className="w-4 h-4 text-rose-400" />
                <span>Admin PIN Required</span>
              </div>
              <button
                type="button"
                onClick={() => setPinTargetVarId(null)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[12px] text-neutral-400">
              Enter Admin 4-digit PIN to delete this variance entry.
            </p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              required
              value={adminPinInput}
              onChange={(e) => {
                setAdminPinInput(e.target.value.replace(/\D/g, ''));
                setPinError('');
              }}
              placeholder="Admin PIN"
              className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-center text-white font-mono text-[16px] tracking-widest"
            />
            {pinError && <div className="text-[12px] text-rose-400 font-bold">{pinError}</div>}
            <button
              type="submit"
              className="w-full min-h-[40px] bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold text-[13px] cursor-pointer"
            >
              Delete Variance
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
