import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Container as ContainerIcon,
  FileText,
  Plus,
  Receipt,
  TrendingUp,
  Truck,
  Wallet,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { RentalStatusBadge } from '../components/ui'
import {
  computeIncomeStatement,
  computeMonthlyCashflowSeries,
  computeVatSummary,
} from '../services/accountingEngine'
import type {
  Account,
  CompanySettings,
  Container,
  ExpensePurchase,
  Invoice,
  JournalEntry,
  PageId,
  RentalOrder,
} from '../types/models'
import { formatDateAr, formatMoney, monthLabelAr, startOfMonthISO, todayISO } from '../utils/format'

export function DashboardPage({
  settings,
  accounts,
  containers,
  rentals,
  invoices,
  expenses,
  journalEntries,
  onNavigate,
}: {
  settings: CompanySettings
  accounts: Account[]
  containers: Container[]
  rentals: RentalOrder[]
  invoices: Invoice[]
  expenses: ExpensePurchase[]
  journalEntries: JournalEntry[]
  onNavigate: (page: PageId) => void
}) {
  const today = todayISO()
  const monthStart = startOfMonthISO(today)

  const monthIncome = computeIncomeStatement(accounts, journalEntries, monthStart, today)
  const monthVat = computeVatSummary(invoices, expenses, monthStart, today)
  const cashflowSeries = computeMonthlyCashflowSeries(journalEntries, 6).map((row) => ({
    ...row,
    label: monthLabelAr(row.month),
  }))

  const activeContainers = containers.filter((c) => c.status !== 'retired')
  const availableCount = activeContainers.filter((c) => c.status === 'available').length
  const rentedCount = activeContainers.filter((c) => c.status === 'rented').length
  const maintenanceCount = activeContainers.filter((c) => c.status === 'maintenance').length
  const utilizationPct =
    activeContainers.length > 0 ? Math.round((rentedCount / activeContainers.length) * 100) : 0

  const unpaidReceivables = invoices
    .filter((i) => i.status !== 'cancelled' && i.status !== 'paid')
    .reduce((sum, i) => sum + Math.max(0, i.grandTotal - i.paidAmount), 0)

  const duePickups = rentals
    .filter(
      (r) =>
        (r.status === 'active' || r.status === 'pending_pickup') &&
        (r.status === 'pending_pickup' || r.expectedPickupDate <= today),
    )
    .sort((a, b) => a.expectedPickupDate.localeCompare(b.expectedPickupDate))

  const recentRentals = [...rentals].sort((a, b) => b.deliveryDate.localeCompare(a.deliveryDate)).slice(0, 5)

  return (
    <>
      {settings.hasDemoData && (
        <div className="alert alert-info">
          <div>
            <strong>وضع الاستكشاف والتجربة:</strong> يعرض النظام حالياً بيانات تجريبية لشركة تأجير حاويات 20 ياردة لتسهيل المراجعة. يمكنك مسحها وبدء العمل الفعلي من صفحة الإعدادات في أي وقت.
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('settings')}
          >
            الإعدادات والبيانات
          </button>
        </div>
      )}

      <div className="toolbar">
        <div className="quick-actions">
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('rentals')}>
            <Plus size={16} />
            عقد تأجير حاوية
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onNavigate('invoices')}>
            <FileText size={16} />
            فاتورة ضريبية
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onNavigate('expenses')}>
            <Receipt size={16} />
            تسجيل مصروف / ديزل
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onNavigate('vouchers')}>
            <Banknote size={16} />
            سند قبض / صرف
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">إيرادات الشهر</span>
            <div className="kpi-icon">
              <TrendingUp size={18} />
            </div>
          </div>
          <div className="kpi-value num">{formatMoney(monthIncome.totalRevenue, settings.currency)}</div>
          <div className="kpi-meta">قبل ضريبة القيمة المضافة</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">صافي ربح الشهر</span>
            <div className={`kpi-icon ${monthIncome.netProfit >= 0 ? '' : 'danger'}`}>
              <Wallet size={18} />
            </div>
          </div>
          <div
            className="kpi-value num"
            style={{ color: monthIncome.netProfit >= 0 ? 'var(--success)' : 'var(--danger)' }}
          >
            {formatMoney(monthIncome.netProfit, settings.currency)}
          </div>
          <div className="kpi-meta">
            المصروفات: <span className="num">{formatMoney(monthIncome.totalExpense, settings.currency)}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">أسطول الحاويات (الإشغال)</span>
            <div className="kpi-icon amber">
              <ContainerIcon size={18} />
            </div>
          </div>
          <div className="kpi-value num">
            {rentedCount} / {activeContainers.length}
            <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--amber-text)', marginRight: 8 }}>
              ({utilizationPct}%)
            </span>
          </div>
          <div className="kpi-meta">
            متاحة: <strong>{availableCount}</strong> | صيانة: <strong>{maintenanceCount}</strong>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">ذمم العملاء (غير محصلة)</span>
            <div className="kpi-icon info">
              <FileText size={18} />
            </div>
          </div>
          <div className="kpi-value num">{formatMoney(unpaidReceivables, settings.currency)}</div>
          <div className="kpi-meta">
            صافي الضريبة المستحقة:{' '}
            <span className="num">{formatMoney(monthVat.netVatPayable, settings.currency)}</span>
          </div>
        </div>
      </div>

      <div className="grid-dashboard-main">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">الإيرادات والمصروفات (آخر 6 أشهر)</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('reports')}>
              التقارير التفصيلية
              <ArrowLeft size={14} />
            </button>
          </div>
          <div className="card-body" style={{ height: 280, direction: 'ltr' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cashflowSeries} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E3" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#53615C' }} />
                <YAxis tick={{ fontSize: 11.5, fill: '#76847E' }} width={58} />
                <Tooltip
                  formatter={(value) => formatMoney(Number(value), settings.currency)}
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #E1E5DF',
                    fontFamily: 'IBM Plex Sans Arabic, sans-serif',
                    direction: 'rtl',
                  }}
                />
                <Legend
                  wrapperStyle={{
                    fontFamily: 'IBM Plex Sans Arabic, sans-serif',
                    fontSize: 12.5,
                    paddingTop: 8,
                  }}
                />
                <Bar dataKey="revenue" name="الإيرادات" fill="#0F6E5C" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expense" name="المصروفات" fill="#C47B1B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <AlertTriangle size={17} color="#C47B1B" />
              حاويات مستحق رفعها
            </h2>
            <span className="badge badge-warning">{duePickups.length}</span>
          </div>
          <div className="card-body-flush">
            {duePickups.length === 0 ? (
              <div className="empty-state" style={{ padding: '28px 16px' }}>
                <Truck size={28} color="#18794E" />
                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                  لا توجد حاويات متأخرة عن موعد الرفع
                </div>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>الحاوية</th>
                      <th>العميل والموقع</th>
                      <th>موعد الرفع</th>
                    </tr>
                  </thead>
                  <tbody>
                    {duePickups.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <strong className="num">{r.containerCode}</strong>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{r.sizeLabel}</div>
                        </td>
                        <td>
                          <div dir="auto" style={{ fontWeight: 600 }}>{r.customerName}</div>
                          <div dir="auto" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            {r.siteLocation}
                          </div>
                        </td>
                        <td>
                          <div className="num" style={{ color: 'var(--danger)', fontWeight: 600 }}>
                            {formatDateAr(r.expectedPickupDate)}
                          </div>
                          <RentalStatusBadge status={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">أحدث عقود التأجير</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('rentals')}>
            عرض الكل
            <ArrowLeft size={14} />
          </button>
        </div>
        <div className="card-body-flush">
          {recentRentals.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 16px' }}>
              لا توجد عقود تأجير مسجلة بعد.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>رقم العقد</th>
                    <th>العميل</th>
                    <th>الحاوية</th>
                    <th>الموقع</th>
                    <th>تاريخ التنزيل</th>
                    <th>موعد الرفع</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {recentRentals.map((r) => (
                    <tr key={r.id}>
                      <td className="num" style={{ fontWeight: 600 }}>{r.orderNumber}</td>
                      <td dir="auto">{r.customerName}</td>
                      <td>
                        <strong className="num">{r.containerCode}</strong>{' '}
                        <span className="badge badge-neutral">{r.sizeLabel}</span>
                      </td>
                      <td dir="auto">{r.siteLocation}</td>
                      <td className="num">{formatDateAr(r.deliveryDate)}</td>
                      <td className="num">{formatDateAr(r.expectedPickupDate)}</td>
                      <td><RentalStatusBadge status={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
