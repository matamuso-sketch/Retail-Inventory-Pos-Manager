import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Edit2,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { DEFAULT_CATEGORIES, ExpenseCode } from '../../types/retail';
import { getEffectiveExpenseCode } from '../../utils/financialReports';
import { formatUsd, round2 } from '../../utils/packUtils';

interface ExpenseCodesViewProps {
  embedded?: boolean;
  onBackToExpenses?: () => void;
}

const STANDARD_EXPENSE_CATEGORIES = [
  'Rent & Utilities',
  'Salaries & Wages',
  'Transport & Fuel',
  'Airtime & Internet',
  'Repairs & Maintenance',
  'Packaging & Supplies',
  'Marketing',
  'Operations',
];

export const ExpenseCodesView: React.FC<ExpenseCodesViewProps> = ({
  embedded = false,
  onBackToExpenses,
}) => {
  const {
    expenseCodes,
    expenses,
    departments,
    activePermissions,
    addExpenseCode,
    updateExpenseCode,
    deleteExpenseCode,
  } = useRetail();

  const [editing, setEditing] = useState<ExpenseCode | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [categoryInput, setCategoryInput] = useState('Rent & Utilities');
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>([
      ...STANDARD_EXPENSE_CATEGORIES,
      ...departments.map((d) => d.name),
      ...DEFAULT_CATEGORIES,
    ]);
    return Array.from(set);
  }, [departments]);

  const usageByCode = useMemo(() => {
    const map = new Map<string, { count: number; totalUsd: number }>();
    expenses.forEach((exp) => {
      const codeKey = (exp.expenseCodeId || getEffectiveExpenseCode(exp)).trim().toUpperCase();
      const rawCode = getEffectiveExpenseCode(exp);
      [codeKey, rawCode].forEach((k) => {
        if (!k) return;
        const cur = map.get(k);
        if (cur) {
          cur.count += 1;
          cur.totalUsd = round2(cur.totalUsd + (Number(exp.amountUsd) || 0));
        } else {
          map.set(k, { count: 1, totalUsd: round2(Number(exp.amountUsd) || 0) });
        }
      });
    });
    return map;
  }, [expenses]);

  const getUsage = (item: ExpenseCode) => {
    const byId = usageByCode.get(item.id.toUpperCase());
    const byCode = usageByCode.get(item.code.trim().toUpperCase());
    return {
      count: Math.max(byId?.count ?? 0, byCode?.count ?? 0),
      totalUsd: byId?.totalUsd ?? byCode?.totalUsd ?? 0,
    };
  };

  const resetForm = () => {
    setEditing(null);
    setCodeInput('');
    setNameInput('');
    setCategoryInput('Rent & Utilities');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    if (editing) {
      const res = updateExpenseCode(editing.id, {
        code: codeInput,
        name: nameInput,
        category: categoryInput,
      });
      if (!res.ok) {
        setStatusMsg({ ok: false, text: res.error || 'Could not update expense code.' });
        return;
      }
      setStatusMsg({ ok: true, text: `Updated expense code ${codeInput.trim().toUpperCase()}.` });
      resetForm();
    } else {
      const res = addExpenseCode({
        code: codeInput,
        name: nameInput,
        category: categoryInput,
      });
      if (!res.ok) {
        setStatusMsg({ ok: false, text: res.error || 'Could not create expense code.' });
        return;
      }
      setStatusMsg({
        ok: true,
        text: `Created expense code ${res.expenseCode?.code} — ${res.expenseCode?.name}.`,
      });
      resetForm();
    }
  };

  const handleDelete = (item: ExpenseCode) => {
    setStatusMsg(null);
    const res = deleteExpenseCode(item.id);
    if (!res.ok) {
      setStatusMsg({
        ok: false,
        text: res.error || `Cannot delete ${item.code}: it has recorded expenses.`,
      });
      return;
    }
    if (editing?.id === item.id) {
      resetForm();
    }
    setStatusMsg({ ok: true, text: `Deleted expense code ${item.code}.` });
  };

  const canManage =
    activePermissions.canAddExpenses ||
    activePermissions.canApproveExpenses ||
    activePermissions.canManageSettings;

  return (
    <div className="space-y-3">
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-[18px] font-bold text-white">Manage Expense Codes</h1>
            <p className="text-[12px] text-neutral-400">
              Create, edit, or remove unique Expense Codes &amp; Names for structured P&amp;L tracking
            </p>
          </div>
          {onBackToExpenses && (
            <button
              type="button"
              onClick={onBackToExpenses}
              className="min-h-[38px] px-3 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-100 rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Expenses</span>
            </button>
          )}
        </div>
      )}

      {embedded && onBackToExpenses && (
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold text-white">Manage Expense Codes</h2>
          <button
            type="button"
            onClick={onBackToExpenses}
            className="min-h-[34px] px-3 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Expenses</span>
          </button>
        </div>
      )}

      {statusMsg && (
        <div
          className={`rounded-xl px-3 py-2.5 text-[12px] font-semibold flex items-center justify-between gap-2 border ${
            statusMsg.ok
              ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
              : 'bg-rose-950/60 border-rose-700 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMsg.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{statusMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="p-0.5 text-neutral-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {canManage ? (
        <form
          onSubmit={handleSubmit}
          className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2.5 text-[12px]"
        >
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-bold text-white flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-emerald-400" />
              <span>{editing ? `Edit Expense Code (${editing.code})` : 'Add New Expense Code'}</span>
            </span>
            {editing && (
              <button
                type="button"
                onClick={resetForm}
                className="text-[11px] font-semibold text-neutral-400 hover:text-white cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Expense Code *
              </label>
              <input
                type="text"
                required
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value.toUpperCase());
                  setStatusMsg(null);
                }}
                placeholder="e.g. RENT-001"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono uppercase focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Expense Name *
              </label>
              <input
                type="text"
                required
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  setStatusMsg(null);
                }}
                placeholder="e.g. Shop Rent"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Category / Department
              </label>
              <select
                value={categoryInput}
                onChange={(e) => setCategoryInput(e.target.value)}
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white focus:border-emerald-500 focus:outline-hidden"
              >
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="min-h-[38px] px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{editing ? 'Save Code Changes' : 'Create Expense Code'}</span>
          </button>
        </form>
      ) : (
        <div className="bg-amber-950/30 border border-amber-800/60 rounded-xl p-3 text-[12px] text-amber-200">
          You need &ldquo;Add Expenses&rdquo; or Settings permissions to create or edit Expense Codes.
        </div>
      )}

      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-neutral-800 flex items-center justify-between text-[12px]">
          <span className="font-bold text-white">Expense Codes ({expenseCodes.length})</span>
          <span className="text-neutral-400">Code &amp; Name must be unique</span>
        </div>

        {expenseCodes.length === 0 ? (
          <div className="p-6 text-center text-[12px] text-neutral-400">
            No expense codes configured yet.
          </div>
        ) : (
          <div className="divide-y divide-neutral-800">
            {expenseCodes.map((ec) => {
              const usage = getUsage(ec);
              return (
                <div
                  key={ec.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-extrabold text-emerald-400">{ec.code}</span>
                      <span className="font-bold text-white">{ec.name}</span>
                    </div>
                    <div className="text-[11px] text-neutral-400">
                      {ec.category} · {usage.count}{' '}
                      {usage.count === 1 ? 'expense' : 'expenses'} ({formatUsd(usage.totalUsd)})
                    </div>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(ec);
                          setCodeInput(ec.code);
                          setNameInput(ec.name);
                          setCategoryInput(ec.category || 'Operations');
                          setStatusMsg(null);
                        }}
                        className="p-1.5 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-neutral-200 cursor-pointer"
                        title="Edit Expense Code"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ec)}
                        className="p-1.5 bg-neutral-800 hover:bg-rose-950 rounded-lg text-rose-400 cursor-pointer"
                        title={
                          usage.count > 0
                            ? 'Cannot delete: has recorded expenses'
                            : 'Delete Expense Code'
                        }
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
