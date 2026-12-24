import React from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, Search, X } from 'lucide-react';

export interface SearchFilterState {
  query: string;
  dateFrom: string;
  dateTo: string;
  status: string;
  department: string;
  partyId: string;
}

export const EMPTY_SEARCH_FILTERS: SearchFilterState = {
  query: '',
  dateFrom: '',
  dateTo: '',
  status: 'ALL',
  department: 'ALL',
  partyId: 'ALL',
};

interface SelectOption {
  value: string;
  label: string;
}

interface SearchPanelProps {
  title: string;
  filters: SearchFilterState;
  onChange: (next: SearchFilterState) => void;
  onSearch?: () => void;
  onClear: () => void;
  statusOptions: SelectOption[];
  departmentOptions: string[];
  partyLabel: string;
  partyOptions: SelectOption[];
  searchPlaceholder?: string;
}

export const SearchPanel: React.FC<SearchPanelProps> = ({
  title,
  filters,
  onChange,
  onSearch,
  onClear,
  statusOptions,
  departmentOptions,
  partyLabel,
  partyOptions,
  searchPlaceholder = 'Search Name, Code, Ref...',
}) => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch?.();
  };

  const hasActiveFilter =
    Boolean(filters.query.trim()) ||
    Boolean(filters.dateFrom) ||
    Boolean(filters.dateTo) ||
    filters.status !== 'ALL' ||
    filters.department !== 'ALL' ||
    filters.partyId !== 'ALL';

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5 text-[12px]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold text-white text-[13px]">
          <Search className="w-4 h-4 text-emerald-400" />
          <span>{title}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-emerald-400/90 font-medium">
            Live search
          </span>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={onClear}
              className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Text search + Date Range */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <div className="sm:col-span-2 relative min-w-0">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filters.query}
            onChange={(e) => onChange({ ...filters, query: e.target.value })}
            placeholder={searchPlaceholder}
            autoComplete="off"
            className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl pl-8 pr-9 text-white focus:border-emerald-500 focus:outline-hidden"
          />
          {filters.query.length > 0 && (
            <button
              type="button"
              aria-label="Clear search"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onChange({ ...filters, query: '' })}
              className="w-7 h-7 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div>
          <input
            type="date"
            aria-label="Date From"
            value={filters.dateFrom}
            onChange={(e) => onChange({ ...filters, dateFrom: e.target.value })}
            className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
            title="Date From"
          />
        </div>
        <div>
          <input
            type="date"
            aria-label="Date To"
            value={filters.dateTo}
            onChange={(e) => onChange({ ...filters, dateTo: e.target.value })}
            className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
            title="Date To"
          />
        </div>
      </div>

      {/* Status + Department + Supplier/Customer */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div>
          <label className="text-[11px] text-neutral-400 font-semibold block mb-0.5">
            Status
          </label>
          <select
            value={filters.status}
            onChange={(e) => onChange({ ...filters, status: e.target.value })}
            className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
          >
            <option value="ALL">All Statuses</option>
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11px] text-neutral-400 font-semibold block mb-0.5">
            Department
          </label>
          <select
            value={filters.department}
            onChange={(e) => onChange({ ...filters, department: e.target.value })}
            className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
          >
            <option value="ALL">All Departments</option>
            {departmentOptions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11px] text-neutral-400 font-semibold block mb-0.5">
            {partyLabel}
          </label>
          <select
            value={filters.partyId}
            onChange={(e) => onChange({ ...filters, partyId: e.target.value })}
            className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
          >
            <option value="ALL">All {partyLabel}s</option>
            {partyOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </form>
  );
};

interface PaginationBarProps {
  totalResults: number;
  page: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  totalResults,
  page,
  pageSize,
  onPageChange,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalResults / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-neutral-900/70 border border-neutral-800 rounded-xl px-3 py-2 text-[12px]">
      <span className="font-bold text-neutral-200">
        Showing {totalResults} {totalResults === 1 ? 'result' : 'results'}
      </span>
      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="h-7 px-2 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-white rounded-lg flex items-center gap-0.5 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>
          <span className="font-mono text-neutral-300 px-1">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="h-7 px-2 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-white rounded-lg flex items-center gap-0.5 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
