import { useMemo, useState } from 'react'
import { CheckCircle2, Download, Printer } from 'lucide-react'
import {
  computeBalanceSheet,
  computeIncomeStatement,
  computeTrialBalance,
  computeVatSummary,
} from '../services/accountingEngine'
import type {
  Account,
  CompanySettings,
  Container,
  ExpensePurchase,
  Invoice,
  JournalEntry,
  RentalOrder,
} from '../types/models'
import { CONTAINER_STATUS_LABELS } from '../types/models'
import { downloadCsv, formatMoney, startOfMonthISO, todayISO } from '../utils/format'

type ReportTab = 'trial' | 'income' | 'balance' | 'vat' | 'fleet'

export function ReportsPage({
  settings,
  accounts,
  journalEntries,
  invoices,
  expenses,
  containers,
  rentals,
}: {
  settings: CompanySettings
  accounts: Account[]
  journalEntries: JournalEntry[]
  invoices: Invoice[]
  expenses: ExpensePurchase[]
  containers: Container[]
  rentals: RentalOrder[]
}) {
  const [tab, setTab] = useState<ReportTab>('trial')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState(todayISO())

  const trial = useMemo(
    () => computeTrialBalance(accounts, journalEntries, fromDate || undefined, toDate || undefined),
    [accounts, journalEntries, fromDate, toDate],
  )
  const income = useMemo(
    () => computeIncomeStatement(accounts, journalEntries, fromDate || undefined, toDate || undefined),
    [accounts, journalEntries, fromDate, toDate],
  )
  const balance = useMemo(
    () => computeBalanceSheet(accounts, journalEntries, toDate || undefined),
    [accounts, journalEntries, toDate],
  )
  const vat = useMemo(
    () => computeVatSummary(invoices, expenses, fromDate || undefined, toDate || undefined),
    [invoices, expenses, fromDate, toDate],
  )

  const fleetReport = useMemo(() => {
    return containers
      .map((c) => {
        const cRentals = rentals.filter((r) => r.containerId === c.id && r.status !== 'cancelled')
        const revenue = cRentals.reduce((s, r) => s + r.basePrice + r.extraTripsCount * r.extraTripPrice, 0)
        const extraTrips = cRentals.reduce((s, r) => s + r.extraTripsCount, 0)
        return { container: c, rentalCount: cRentals.length, extraTrips, revenue }
      })
      .sort((a, b) => b.revenue - a.revenue)
  }, [containers, rentals])

  const handleExport = () => {
    if (tab === 'trial') {
      downloadCsv(
        `trial-balance-${toDate}`,
        ['الرمز', 'الحساب', 'إجمالي مدين', 'إجمالي دائن', 'رصيد مدين', 'رصيد دائن'],
        trial.rows.map((r) => [r.code, r.nameAr, r.totalDebit, r.totalCredit, r.debitBalance, r.creditBalance]),
      )
    } else if (tab === 'income') {
      downloadCsv(
        `income-statement-${toDate}`,
        ['الفئة', 'الرمز', 'الحساب', 'المبلغ'],
        [
          ...income.revenues.map((r) => ['إيراد', r.accountCode, r.nameAr, r.amount]),
          ...income.expenses.map((e) => ['مصروف', e.accountCode, e.nameAr, e.amount]),
          ['صافي الربح', '', '', income.netProfit],
        ],
      )
    } else if (tab === 'balance') {
      downloadCsv(
        `balance-sheet-${toDate}`,
        ['القسم', 'الرمز', 'الحساب', 'المبلغ'],
        [
          ...balance.assets.map((a) => ['الأصول', a.accountCode, a.nameAr, a.amount]),
          ...balance.liabilities.map((l) => ['الالتزامات', l.accountCode, l.nameAr, l.amount]),
          ...balance.equity.map((q) => ['حقوق الملكية', q.accountCode, q.nameAr, q.amount]),
          ['حقوق الملكية', '', 'أرباح/خسائر الفترة', balance.currentPeriodNetProfit],
        ],
      )
    } else if (tab === 'vat') {
      downloadCsv(
        `vat-return-${toDate}`,
        ['البند', 'المبلغ الخاضع', 'قيمة الضريبة'],
        [
          ['المبيعات الخاضعة (مخرجات)', vat.salesTaxable, vat.outputVat],
          ['المشتريات الخاضعة (مدخلات)', vat.purchasesTaxable, vat.inputVat],
          ['صافي الضريبة المستحقة', '', vat.netVatPayable],
        ],
      )
    } else {
      downloadCsv(
        `containers-performance-${toDate}`,
        ['رقم الحاوية', 'المقاس', 'الحالة', 'عدد العقود', 'رحلات إضافية', 'إجمالي الإيراد التقديري'],
        fleetReport.map((f) => [
          f.container.code,
          f.container.sizeLabel,
          CONTAINER_STATUS_LABELS[f.container.status],
          f.rentalCount,
          f.extraTrips,
          f.revenue,
        ]),
      )
    }
  }

  return (
    <>
      <div className="toolbar no-print">
        <div className="tabs">
          <button type="button" className={`tab-btn ${tab === 'trial' ? 'active' : ''}`} onClick={() => setTab('trial')}>ميزان المراجعة</button>
          <button type="button" className={`tab-btn ${tab === 'income' ? 'active' : ''}`} onClick={() => setTab('income')}>قائمة الدخل</button>
          <button type="button" className={`tab-btn ${tab === 'balance' ? 'active' : ''}`} onClick={() => setTab('balance')}>الميزانية العمومية</button>
          <button type="button" className={`tab-btn ${tab === 'vat' ? 'active' : ''}`} onClick={() => setTab('vat')}>الإقرار الضريبي</button>
          <button type="button" className={`tab-btn ${tab === 'fleet' ? 'active' : ''}`} onClick={() => setTab('fleet')}>أداء الحاويات</button>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setFromDate(startOfMonthISO()); setToDate(todayISO()) }}>
            هذا الشهر
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setFromDate(''); setToDate(todayISO()) }}>
            الكل
          </button>
          <input type="date" className="input" style={{ width: 'auto' }} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <input type="date" className="input" style={{ width: 'auto' }} value={toDate} onChange={(e) => setToDate(e.target.value)} />
          <button type="button" className="btn btn-secondary" onClick={handleExport}>
            <Download size={15} /> Excel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={15} /> طباعة
          </button>
        </div>
      </div>

      {tab === 'trial' && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">ميزان المراجعة (Trial Balance)</h2>
            <span className={`badge ${trial.isBalanced ? 'badge-success' : 'badge-danger'}`}>
              <CheckCircle2 size={14} />
              {trial.isBalanced ? 'الميزان متوازن 100%' : 'يوجد فرق في التوازن'}
            </span>
          </div>
          <div className="card-body-flush table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>الرمز</th>
                  <th>اسم الحساب</th>
                  <th>مجموع مدين</th>
                  <th>مجموع دائن</th>
                  <th>رصيد مدين</th>
                  <th>رصيد دائن</th>
                </tr>
              </thead>
              <tbody>
                {trial.rows.map((r) => (
                  <tr key={r.code}>
                    <td className="num">{r.code}</td>
                    <td style={{ fontWeight: 600 }}>{r.nameAr}</td>
                    <td className="num">{formatMoney(r.totalDebit, settings.currency)}</td>
                    <td className="num">{formatMoney(r.totalCredit, settings.currency)}</td>
                    <td className="num">{r.debitBalance > 0 ? formatMoney(r.debitBalance, settings.currency) : '—'}</td>
                    <td className="num">{r.creditBalance > 0 ? formatMoney(r.creditBalance, settings.currency) : '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2}>الإجمالي</td>
                  <td className="num">{formatMoney(trial.totalDebit, settings.currency)}</td>
                  <td className="num">{formatMoney(trial.totalCredit, settings.currency)}</td>
                  <td className="num">{formatMoney(trial.totalDebitBalance, settings.currency)}</td>
                  <td className="num">{formatMoney(trial.totalCreditBalance, settings.currency)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {tab === 'income' && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">قائمة الدخل — الأرباح والخسائر</h2>
            <div className={`badge ${income.netProfit >= 0 ? 'badge-success' : 'badge-danger'} num`}>
              صافي الربح: {formatMoney(income.netProfit, settings.currency)}
            </div>
          </div>
          <div className="grid-2" style={{ gap: 0 }}>
            <div style={{ borderLeft: '1px solid var(--border-subtle)' }}>
              <div className="report-section-title">الإيرادات</div>
              <table className="data-table">
                <tbody>
                  {income.revenues.map((r) => (
                    <tr key={r.accountCode}>
                      <td>{r.nameAr}</td>
                      <td className="num" style={{ fontWeight: 600, textAlign: 'left' }}>{formatMoney(r.amount, settings.currency)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>إجمالي الإيرادات</td>
                    <td className="num" style={{ textAlign: 'left', color: 'var(--success)' }}>
                      {formatMoney(income.totalRevenue, settings.currency)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div>
              <div className="report-section-title" style={{ background: 'var(--amber-soft)', color: 'var(--amber-text)' }}>
                المصروفات
              </div>
              <table className="data-table">
                <tbody>
                  {income.expenses.map((e) => (
                    <tr key={e.accountCode}>
                      <td>{e.nameAr}</td>
                      <td className="num" style={{ fontWeight: 600, textAlign: 'left' }}>{formatMoney(e.amount, settings.currency)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>إجمالي المصروفات</td>
                    <td className="num" style={{ textAlign: 'left', color: 'var(--danger)' }}>
                      {formatMoney(income.totalExpense, settings.currency)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'balance' && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">الميزانية العمومية (المركز المالي)</h2>
            <span className={`badge ${balance.isBalanced ? 'badge-success' : 'badge-danger'}`}>
              {balance.isBalanced ? 'الأصول = الالتزامات + حقوق الملكية' : 'غير متوازنة'}
            </span>
          </div>
          <div className="grid-2" style={{ gap: 0 }}>
            <div style={{ borderLeft: '1px solid var(--border-subtle)' }}>
              <div className="report-section-title">الأصول (Assets)</div>
              <table className="data-table">
                <tbody>
                  {balance.assets.map((a) => (
                    <tr key={a.accountCode}>
                      <td>{a.nameAr}</td>
                      <td className="num" style={{ textAlign: 'left', fontWeight: 600 }}>{formatMoney(a.amount, settings.currency)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>إجمالي الأصول</td>
                    <td className="num" style={{ textAlign: 'left' }}>{formatMoney(balance.totalAssets, settings.currency)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div>
              <div className="report-section-title" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
                الالتزامات وحقوق الملكية
              </div>
              <table className="data-table">
                <tbody>
                  {balance.liabilities.map((l) => (
                    <tr key={l.accountCode}>
                      <td>{l.nameAr}</td>
                      <td className="num" style={{ textAlign: 'left' }}>{formatMoney(l.amount, settings.currency)}</td>
                    </tr>
                  ))}
                  {balance.equity.map((q) => (
                    <tr key={q.accountCode}>
                      <td style={{ fontWeight: 600 }}>{q.nameAr}</td>
                      <td className="num" style={{ textAlign: 'left', fontWeight: 600 }}>{formatMoney(q.amount, settings.currency)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td style={{ fontWeight: 600, color: 'var(--brand-text)' }}>صافي ربح / خسارة الفترة</td>
                    <td className="num" style={{ textAlign: 'left', fontWeight: 700, color: balance.currentPeriodNetProfit >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                      {formatMoney(balance.currentPeriodNetProfit, settings.currency)}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr>
                    <td>إجمالي الالتزامات وحقوق الملكية</td>
                    <td className="num" style={{ textAlign: 'left' }}>{formatMoney(balance.totalLiabilitiesAndEquity, settings.currency)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'vat' && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">ملخص إقرار ضريبة القيمة المضافة ({Math.round(settings.vatRate * 100)}%)</h2>
          </div>
          <div className="card-body">
            <div className="kpi-grid" style={{ marginBottom: 16 }}>
              <div className="kpi-card">
                <span className="kpi-label">ضريبة المبيعات (مخرجات)</span>
                <div className="kpi-value num">{formatMoney(vat.outputVat, settings.currency)}</div>
                <div className="kpi-meta">{vat.invoiceCount} فاتورة</div>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">ضريبة المشتريات (مدخلات)</span>
                <div className="kpi-value num">{formatMoney(vat.inputVat, settings.currency)}</div>
                <div className="kpi-meta">{vat.expenseCount} مصروف/مشتريات</div>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">صافي الضريبة المستحقة للهيئة</span>
                <div className="kpi-value num" style={{ color: vat.netVatPayable >= 0 ? 'var(--amber-text)' : 'var(--success)' }}>
                  {formatMoney(vat.netVatPayable, settings.currency)}
                </div>
                <div className="kpi-meta">{vat.netVatPayable >= 0 ? 'مبلغ مستحق السداد' : 'رصيد دائن لصالح الشركة'}</div>
              </div>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>البند الضريبي</th>
                  <th>المبلغ الخاضع للضريبة</th>
                  <th>مبلغ الضريبة</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>المبيعات المحلية الخاضعة للنسبة الأساسية (15%)</td>
                  <td className="num">{formatMoney(vat.salesTaxable, settings.currency)}</td>
                  <td className="num" style={{ fontWeight: 700 }}>{formatMoney(vat.outputVat, settings.currency)}</td>
                </tr>
                <tr>
                  <td>المشتريات والمصروفات المحلية الخاضعة للنسبة الأساسية (15%)</td>
                  <td className="num">{formatMoney(vat.purchasesTaxable, settings.currency)}</td>
                  <td className="num" style={{ fontWeight: 700 }}>{formatMoney(vat.inputVat, settings.currency)}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2}>صافي ضريبة القيمة المضافة المستحقة</td>
                  <td className="num">{formatMoney(vat.netVatPayable, settings.currency)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {tab === 'fleet' && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">تقرير أداء وإيرادات أسطول الحاويات</h2>
          </div>
          <div className="card-body-flush table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>رقم الحاوية</th>
                  <th>المقاس</th>
                  <th>الحالة الحالية</th>
                  <th>عدد العقود</th>
                  <th>رحلات التفريغ الإضافية</th>
                  <th>الإيراد التقديري</th>
                </tr>
              </thead>
              <tbody>
                {fleetReport.map((f) => (
                  <tr key={f.container.id}>
                    <td className="num" style={{ fontWeight: 700 }}>{f.container.code}</td>
                    <td><span className="badge badge-brand">{f.container.sizeLabel}</span></td>
                    <td>{CONTAINER_STATUS_LABELS[f.container.status]}</td>
                    <td className="num">{f.rentalCount}</td>
                    <td className="num">{f.extraTrips}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{formatMoney(f.revenue, settings.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  )
}
