import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownAZ,
  ArrowUpDown,
  CalendarDays,
  ChevronRight,
  CircleDollarSign,
  PackageCheck,
  PieChart,
  ReceiptText,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
  WalletCards,
} from 'lucide-react';
import { Input } from '@/components/atoms/Input';
import { Select } from '@/components/atoms/Select';
import { Button } from '@/components/atoms/Button';
import { Badge } from '@/components/atoms/Badge';
import { Modal } from '@/components/molecules/Modal';
import { listServiceCategories } from '@/features/customers/categoryService';
import { CURRENCY_CODES } from '@/features/customers/financeConstants';
import {
  CategoryInvoiceReportRow,
  getCategoryInvoiceReport,
} from '@/features/customers/invoiceService';

const PIE_COLORS = ['#4f46e5', '#0ea5e9', '#14b8a6', '#22c55e', '#eab308', '#f97316', '#ef4444', '#ec4899', '#8b5cf6', '#64748b', '#06b6d4', '#84cc16'];

export function InvoiceReportPage() {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [category, setCategory] = useState('');
  const [currency, setCurrency] = useState('');
  const [sortBy, setSortBy] = useState<'amount'|'orderCount'|'category'>('amount');
  const [sortOrder, setSortOrder] = useState<'asc'|'desc'>('desc');
  const [selectedRow, setSelectedRow] = useState<CategoryInvoiceReportRow | null>(null);

  const categories = useQuery({ queryKey: ['service-categories'], queryFn: listServiceCategories });
  const report = useQuery({
    queryKey: ['invoice-category-report', fromDate, toDate, category, currency, sortBy, sortOrder],
    queryFn: () => getCategoryInvoiceReport({
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      category: category || undefined,
      currency: currency || undefined,
      sortBy,
      sortOrder,
    }),
  });

  const rows = report.data?.rows ?? [];
  const currencies = useMemo(() => Array.from(new Set(rows.map((row) => row.currency))), [rows]);
  const chartUsesAmount = currencies.length <= 1;
  const chartData = useMemo(() => {
    const grouped = new Map<string, number>();
    rows.forEach((row) => {
      grouped.set(row.category, (grouped.get(row.category) ?? 0) + (chartUsesAmount ? row.amount : row.orderCount));
    });
    return Array.from(grouped.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [rows, chartUsesAmount]);
  const chartTotal = chartData.reduce((sum, item) => sum + item.value, 0);
  const topCategory = chartData[0];

  const reset = () => {
    setFromDate('');
    setToDate('');
    setCategory('');
    setCurrency('');
    setSortBy('amount');
    setSortOrder('desc');
  };

  return (
    <div className="space-y-6">
      <header className="overflow-hidden rounded-3xl border border-line bg-surface shadow-panel">
        <div className="grid gap-6 p-6 lg:grid-cols-[1fr_auto] lg:items-center lg:p-8">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700 dark:bg-primary-950/30 dark:text-primary-300">
              <TrendingUp className="h-3.5 w-3.5" /> Sales analytics
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-heading sm:text-3xl">Invoice category report</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-subtle">
              See which services are selling, how much business each category generates, and open any category to view the exact invoices behind it.
            </p>
          </div>
          <div className="hidden h-20 w-20 items-center justify-center rounded-3xl bg-primary-50 text-primary-600 dark:bg-primary-950/30 lg:flex">
            <PieChart className="h-9 w-9" />
          </div>
        </div>
      </header>

      <section className="rounded-2xl border border-line bg-surface p-4 shadow-panel">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-heading">Report filters</p>
            <p className="text-xs text-faint">All cards, chart values and drill-down orders follow these filters.</p>
          </div>
          <Button variant="secondary" onClick={reset}><RotateCcw className="mr-2 h-4 w-4" />Reset</Button>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
          <FilterField label="From date"><Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></FilterField>
          <FilterField label="To date"><Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} /></FilterField>
          <FilterField label="Category"><Select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{(categories.data ?? []).map((c) => <option key={c._id} value={c.name}>{c.name}</option>)}</Select></FilterField>
          <FilterField label="Currency"><Select value={currency} onChange={(e) => setCurrency(e.target.value)}><option value="">All currencies</option>{CURRENCY_CODES.map((c) => <option key={c} value={c}>{c}</option>)}</Select></FilterField>
          <FilterField label="Sort metric"><Select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}><option value="amount">Sales amount</option><option value="orderCount">Order count</option><option value="category">Category name</option></Select></FilterField>
          <FilterField label="Sort direction"><Select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as typeof sortOrder)}><option value="desc">High → low / Z → A</option><option value="asc">Low → high / A → Z</option></Select></FilterField>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Summary icon={ReceiptText} label="Category orders" value={String(report.data?.totals.orderCount ?? 0)} helper="Distinct invoice/category orders" />
        <Summary icon={WalletCards} label="Sales value" value={formatAmounts(report.data?.totals.amountsByCurrency ?? {})} helper="After discount, before VAT" />
        <Summary icon={PackageCheck} label="Active categories" value={String(new Set(rows.map((r) => r.category)).size)} helper={`${rows.length} category / currency groups`} />
        <Summary icon={TrendingUp} label="Top category" value={topCategory?.name ?? '—'} helper={topCategory ? (chartUsesAmount ? `${currencies[0] ?? ''} ${topCategory.value.toFixed(3)}`.trim() : `${topCategory.value} orders`) : 'No sales in this period'} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)]">
        <section className="rounded-3xl border border-line bg-surface p-5 shadow-panel sm:p-6">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 className="font-bold text-heading">Category sales mix</h2>
              <p className="mt-1 text-xs leading-5 text-subtle">
                {chartUsesAmount
                  ? `Share of sales amount${currencies[0] ? ` in ${currencies[0]}` : ''}.`
                  : 'Multiple currencies are present, so the chart uses order-count share instead of mixing currency amounts.'}
              </p>
            </div>
            <div className="rounded-xl bg-muted p-2 text-faint"><PieChart className="h-4 w-4" /></div>
          </div>

          {chartData.length ? (
            <>
              <DonutChart data={chartData} total={chartTotal} usesAmount={chartUsesAmount} currency={currencies[0]} />
              <div className="mt-6 space-y-3">
                {chartData.map((item, index) => {
                  const percentage = chartTotal ? (item.value / chartTotal) * 100 : 0;
                  return (
                    <div key={item.name} className="flex items-center gap-3">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: PIE_COLORS[index % PIE_COLORS.length] }} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="truncate font-medium text-heading">{item.name}</span>
                          <span className="shrink-0 font-semibold text-subtle">{percentage.toFixed(1)}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full" style={{ width: `${percentage}%`, backgroundColor: PIE_COLORS[index % PIE_COLORS.length] }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <EmptyState compact />
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3 px-1">
            <div>
              <h2 className="font-bold text-heading">Category performance</h2>
              <p className="text-xs text-subtle">Click a category to see the exact invoices/orders included in its totals.</p>
            </div>
            <div className="flex items-center gap-2 text-xs text-faint"><ArrowUpDown className="h-3.5 w-3.5" /> {sortBy === 'amount' ? 'Sales' : sortBy === 'orderCount' ? 'Orders' : 'Name'}</div>
          </div>

          {rows.map((row, index) => (
            <button
              key={`${row.category}-${row.currency}`}
              type="button"
              onClick={() => setSelectedRow(row)}
              className="group w-full rounded-2xl border border-line bg-surface p-5 text-left shadow-panel transition hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-floating dark:hover:border-primary-700"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-muted text-sm font-extrabold text-heading">
                    {String(index + 1).padStart(2, '0')}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-bold text-heading">{row.category}</h3>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-subtle">{row.currency}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-subtle">
                      <span className="inline-flex items-center gap-1.5"><ShoppingBag className="h-3.5 w-3.5" />{row.orderCount} {row.orderCount === 1 ? 'order' : 'orders'}</span>
                      <span className="inline-flex items-center gap-1.5"><CircleDollarSign className="h-3.5 w-3.5" />Before VAT</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-line pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
                  <div className="sm:text-right">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Sales amount</p>
                    <p className="mt-1 text-xl font-extrabold text-heading">{row.currency} {row.amount.toFixed(3)}</p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted text-faint transition group-hover:bg-primary-50 group-hover:text-primary-600 dark:group-hover:bg-primary-950/30">
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </div>
              </div>
            </button>
          ))}

          {!report.isLoading && !rows.length && <EmptyState />}
          {report.isLoading && <div className="rounded-2xl border border-line bg-surface p-10 text-center text-sm text-subtle">Loading invoice analytics…</div>}
        </section>
      </div>

      <Modal
        isOpen={Boolean(selectedRow)}
        onClose={() => setSelectedRow(null)}
        title={selectedRow ? `${selectedRow.category} — Orders` : 'Category orders'}
        size="large"
      >
        {selectedRow && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <MiniStat label="Orders" value={String(selectedRow.orderCount)} />
              <MiniStat label="Sales amount" value={`${selectedRow.currency} ${selectedRow.amount.toFixed(3)}`} />
              <MiniStat label="Currency" value={selectedRow.currency} />
            </div>
            <div>
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-heading">Contributing invoices</p>
                  <p className="text-xs text-subtle">Newest invoice first. Amount shown is this category's contribution inside that invoice.</p>
                </div>
              </div>
              <div className="space-y-3">
                {selectedRow.orders.map((order) => (
                  <article key={order.invoiceId} className="rounded-2xl border border-line bg-muted/50 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-heading">{order.invoiceNumber}</p>
                          <StatusBadge status={order.status} />
                        </div>
                        <p className="mt-1 truncate text-sm font-medium text-body">{order.customerName}</p>
                        {order.subject && <p className="mt-1 text-xs text-subtle">{order.subject}</p>}
                      </div>
                      <div className="sm:text-right">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Category amount</p>
                        <p className="mt-1 text-lg font-extrabold text-heading">{selectedRow.currency} {Number(order.amount).toFixed(3)}</p>
                      </div>
                    </div>
                    <div className="mt-4 grid gap-3 border-t border-line pt-3 text-xs sm:grid-cols-4">
                      <OrderMeta label="Order no." value={order.orderNumber || '—'} />
                      <OrderMeta label="Invoice date" value={formatDate(order.invoiceDate)} />
                      <OrderMeta label="Due date" value={formatDate(order.dueDate)} />
                      <OrderMeta label="Quantity" value={Number(order.quantity).toFixed(2)} />
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="space-y-1.5"><span className="text-[11px] font-bold uppercase tracking-wide text-faint">{label}</span>{children}</label>;
}

function Summary({ icon: Icon, label, value, helper }: { icon: any; label: string; value: string; helper: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-5 shadow-panel">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-950/30"><Icon className="h-4 w-4" /></div>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-faint">{label}</p>
          <p className="mt-1 truncate text-xl font-extrabold text-heading" title={value}>{value}</p>
          <p className="mt-1 text-xs text-subtle">{helper}</p>
        </div>
      </div>
    </div>
  );
}

function DonutChart({ data, total, usesAmount, currency }: { data: Array<{ name: string; value: number }>; total: number; usesAmount: boolean; currency?: string }) {
  const radius = 68;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="relative mx-auto h-64 w-64">
      <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90" role="img" aria-label="Category sales pie chart">
        <circle cx="90" cy="90" r={radius} fill="none" stroke="rgb(var(--color-muted))" strokeWidth="24" />
        {data.map((item, index) => {
          const fraction = total ? item.value / total : 0;
          const dash = fraction * circumference;
          const currentOffset = offset;
          offset += dash;
          return (
            <circle
              key={item.name}
              cx="90"
              cy="90"
              r={radius}
              fill="none"
              stroke={PIE_COLORS[index % PIE_COLORS.length]}
              strokeWidth="24"
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-currentOffset}
              strokeLinecap="butt"
            />
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <p className="text-[10px] font-bold uppercase tracking-wider text-faint">{usesAmount ? 'Sales' : 'Orders'}</p>
        <p className="mt-1 max-w-[120px] text-lg font-extrabold leading-tight text-heading">
          {usesAmount ? `${currency ?? ''} ${total.toFixed(3)}`.trim() : String(total)}
        </p>
        <p className="mt-1 text-[10px] text-subtle">{data.length} categories</p>
      </div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl bg-muted p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-faint">{label}</p><p className="mt-1 font-extrabold text-heading">{value}</p></div>;
}

function OrderMeta({ label, value }: { label: string; value: string }) {
  return <div><p className="text-[10px] font-bold uppercase tracking-wider text-faint">{label}</p><p className="mt-1 font-semibold text-body">{value}</p></div>;
}

function StatusBadge({ status }: { status: 'issued'|'partially_paid'|'paid' }) {
  const variant = status === 'paid' ? 'success' : status === 'partially_paid' ? 'warning' : 'info';
  return <Badge tone={variant}>{status === 'partially_paid' ? 'Partially paid' : status.charAt(0).toUpperCase() + status.slice(1)}</Badge>;
}

function EmptyState({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`rounded-2xl border border-dashed border-line text-center ${compact ? 'p-8' : 'p-12'}`}>
      <ArrowDownAZ className="mx-auto h-6 w-6 text-faint" />
      <p className="mt-3 font-semibold text-heading">No invoice sales found</p>
      <p className="mt-1 text-xs text-subtle">Try changing the date, category or currency filters.</p>
    </div>
  );
}

function formatAmounts(amounts: Record<string, number>) {
  const entries = Object.entries(amounts);
  if (!entries.length) return '0.000';
  return entries.map(([code, value]) => `${code} ${Number(value).toFixed(3)}`).join(' · ');
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}
