import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, TrendingUp } from 'lucide-react';
import { Product, Sale } from '../../types/retail';
import { formatUsd, round2 } from '../../utils/packUtils';

interface DashboardChartsProps {
  sales: Sale[];
  products: Product[];
}

interface DailyRevenuePoint {
  dateKey: string;
  label: string;
  revenueUsd: number;
  profitUsd: number;
  receipts: number;
}

interface CategoryPerformancePoint {
  category: string;
  revenueUsd: number;
  units: number;
}

const CATEGORY_COLORS = ['#10b981', '#059669', '#34d399', '#14b8a6', '#0ea5e9'];

export const DashboardCharts: React.FC<DashboardChartsProps> = ({
  sales,
  products,
}) => {
  const dailyData = useMemo<DailyRevenuePoint[]>(() => {
    const days: DailyRevenuePoint[] = [];
    const byDate = new Map<string, { revenue: number; profit: number; count: number }>();

    sales.forEach((sale) => {
      const key = (sale.createdAt || '').slice(0, 10);
      if (!key) return;
      const cur = byDate.get(key) || { revenue: 0, profit: 0, count: 0 };
      cur.revenue = round2(cur.revenue + (Number(sale.totalUsd) || 0));
      cur.profit = round2(cur.profit + (Number(sale.profitUsd) || 0));
      cur.count += 1;
      byDate.set(key, cur);
    });

    const now = new Date();
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - offset);
      const dateKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString(undefined, { weekday: 'short' });
      const stats = byDate.get(dateKey);
      days.push({
        dateKey,
        label,
        revenueUsd: stats?.revenue || 0,
        profitUsd: stats?.profit || 0,
        receipts: stats?.count || 0,
      });
    }
    return days;
  }, [sales]);

  const categoryData = useMemo<CategoryPerformancePoint[]>(() => {
    const productCategoryById = new Map<string, string>();
    products.forEach((p) => {
      productCategoryById.set(p.id, p.category || 'Other');
    });

    const totals = new Map<string, { revenueUsd: number; units: number }>();
    sales.forEach((sale) => {
      sale.items.forEach((item) => {
        const cat = productCategoryById.get(item.productId) || 'Other';
        const cur = totals.get(cat) || { revenueUsd: 0, units: 0 };
        cur.revenueUsd = round2(cur.revenueUsd + (Number(item.lineTotal) || 0));
        cur.units += Number(item.qtyUnits) || 0;
        totals.set(cat, cur);
      });
    });

    return Array.from(totals.entries())
      .map(([category, vals]) => ({
        category,
        revenueUsd: vals.revenueUsd,
        units: vals.units,
      }))
      .sort((a, b) => b.revenueUsd - a.revenueUsd)
      .slice(0, 5);
  }, [sales, products]);

  const weekTotalUsd = useMemo(
    () => round2(dailyData.reduce((s, d) => s + d.revenueUsd, 0)),
    [dailyData]
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
      {/* 7-Day Daily Revenue Trend */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 min-w-0 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-[12px] font-bold text-neutral-200 truncate">
              Daily Revenue (7d)
            </span>
          </div>
          <span className="text-[12px] font-mono font-bold text-emerald-400 shrink-0 tabular-nums">
            {formatUsd(weekTotalUsd)}
          </span>
        </div>

        <div className="h-[145px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart
              data={dailyData}
              margin={{ top: 6, right: 6, left: -20, bottom: 0 }}
            >
              <defs>
                <linearGradient id="musoRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#a3a3a3', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#a3a3a3', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `$${v}`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0a0a0a',
                  border: '1px solid #262626',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#f5f5f5',
                }}
                formatter={(value: unknown, _name: unknown, props: { payload?: DailyRevenuePoint }) => {
                  const num = Number(value) || 0;
                  const receipts = props?.payload?.receipts ?? 0;
                  return [`${formatUsd(num)} (${receipts} sales)`, 'Revenue'];
                }}
                labelFormatter={(_label: unknown, payload: ReadonlyArray<{ payload?: DailyRevenuePoint }>) =>
                  payload?.[0]?.payload?.dateKey || String(_label ?? '')
                }
              />
              <Area
                type="monotone"
                dataKey="revenueUsd"
                stroke="#10b981"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#musoRevenueGrad)"
                activeDot={{ r: 4, fill: '#34d399', stroke: '#0a0a0a', strokeWidth: 1.5 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top Product Categories */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 min-w-0 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <BarChart3 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-[12px] font-bold text-neutral-200 truncate">
              Top Product Categories
            </span>
          </div>
          <span className="text-[11px] text-neutral-400 shrink-0">
            By revenue
          </span>
        </div>

        {categoryData.length === 0 ? (
          <div className="h-[145px] flex items-center justify-center text-center px-3">
            <p className="text-[12px] text-neutral-500">
              No category sales yet. Complete a POS sale to see top categories.
            </p>
          </div>
        ) : (
          <div className="h-[145px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={categoryData}
                layout="vertical"
                margin={{ top: 4, right: 12, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#262626" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: '#a3a3a3', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${v}`}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={78}
                  tick={{ fill: '#e5e5e5', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  contentStyle={{
                    backgroundColor: '#0a0a0a',
                    border: '1px solid #262626',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#f5f5f5',
                  }}
                  formatter={(value: unknown, _name: unknown, props: { payload?: CategoryPerformancePoint }) => {
                    const num = Number(value) || 0;
                    const units = props?.payload?.units ?? 0;
                    return [`${formatUsd(num)} (${units} units)`, 'Sales'];
                  }}
                />
                <Bar dataKey="revenueUsd" radius={[0, 6, 6, 0]} barSize={16}>
                  {categoryData.map((entry, idx) => (
                    <Cell
                      key={entry.category}
                      fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};
