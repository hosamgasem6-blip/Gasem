import { useEffect, useMemo, useState } from 'react'
import {
  Ban,
  Banknote,
  Download,
  FileText,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react'
import { PrintInvoiceModal } from '../components/PrintInvoiceModal'
import { EmptyState, Modal, PaymentStatusBadge } from '../components/ui'
import { db } from '../db/database'
import { computeInvoiceTotals } from '../services/accountingEngine'
import {
  cancelSalesInvoice,
  createSalesInvoice,
  createVoucher,
} from '../services/transactions'
import type {
  Account,
  CashPaymentMethod,
  CompanySettings,
  Customer,
  Invoice,
  InvoiceType,
  PaymentMethod,
  RentalOrder,
} from '../types/models'
import {
  CORE_ACCOUNTS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../types/models'
import { addDaysISO, downloadCsv, formatDateAr, formatMoney, todayISO } from '../utils/format'

interface DraftLine {
  description: string
  sizeLabel: string
  quantity: string
  unitPrice: string
  revenueAccountCode: string
  taxable: boolean
}

export function InvoicesPage({
  settings,
  invoices,
  customers,
  accounts,
  prefillRental,
  onClearPrefill,
  notify,
}: {
  settings: CompanySettings
  invoices: Invoice[]
  customers: Customer[]
  accounts: Account[]
  prefillRental: RentalOrder | null
  onClearPrefill: () => void
  notify: (msg: string, type?: 'success' | 'error') => void
}) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showCreate, setShowCreate] = useState(false)
  const [previewInv, setPreviewInv] = useState<Invoice | null>(null)
  const [collectInv, setCollectInv] = useState<Invoice | null>(null)

  // Invoice draft state
  const [invoiceType, setInvoiceType] = useState<InvoiceType>('tax')
  const [customerId, setCustomerId] = useState('')
  const [rentalOrderId, setRentalOrderId] = useState<number | undefined>()
  const [issueDate, setIssueDate] = useState(todayISO())
  const [dueDate, setDueDate] = useState(addDaysISO(todayISO(), 15))
  const [discount, setDiscount] = useState('0')
  const [vatEnabled, setVatEnabled] = useState(true)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('credit')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<DraftLine[]>([
    {
      description: 'تأجير حاوية أنقاض 20 ياردة',
      sizeLabel: '20 ياردة',
      quantity: '1',
      unitPrice: String(settings.defaultRentalPrice || 750),
      revenueAccountCode: CORE_ACCOUNTS.RENTAL_20Y_REVENUE,
      taxable: true,
    },
  ])

  // Quick collect state
  const [collectAmount, setCollectAmount] = useState('')
  const [collectMethod, setCollectMethod] = useState<CashPaymentMethod>('bank')
  const [collectDate, setCollectDate] = useState(todayISO())

  const revenueAccounts = useMemo(
    () => accounts.filter((a) => a.type === 'revenue' && a.isPostable),
    [accounts],
  )

  useEffect(() => {
    if (!prefillRental) return
    setInvoiceType('tax')
    setCustomerId(String(prefillRental.customerId))
    setRentalOrderId(prefillRental.id)
    const t = todayISO()
    setIssueDate(t)
    setDueDate(addDaysISO(t, 15))
    setDiscount('0')
    setVatEnabled(true)
    setPaymentMethod('credit')
    setNotes(prefillRental.notes ?? '')
    const nextLines: DraftLine[] = [
      {
        description: `تأجير حاوية أنقاض ${prefillRental.sizeLabel} — ${prefillRental.containerCode} (${prefillRental.siteLocation})`,
        sizeLabel: prefillRental.sizeLabel,
        quantity: '1',
        unitPrice: String(prefillRental.basePrice),
        revenueAccountCode:
          prefillRental.sizeCode === '20Y'
            ? CORE_ACCOUNTS.RENTAL_20Y_REVENUE
            : CORE_ACCOUNTS.OTHER_SIZE_REVENUE,
        taxable: true,
      },
    ]
    if (prefillRental.extraTripsCount > 0) {
      nextLines.push({
        description: `رحلات تفريغ ونقل أنقاض إضافية (Extra Dump Trips) — ${prefillRental.containerCode}`,
        sizeLabel: prefillRental.sizeLabel,
        quantity: String(prefillRental.extraTripsCount),
        unitPrice: String(prefillRental.extraTripPrice),
        revenueAccountCode: CORE_ACCOUNTS.EXTRA_TRIP_REVENUE,
        taxable: true,
      })
    }
    setLines(nextLines)
    setShowCreate(true)
    onClearPrefill()
  }, [prefillRental, onClearPrefill])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return [...invoices]
      .filter((i) => (statusFilter === 'all' ? true : i.status === statusFilter))
      .filter((i) => {
        if (!q) return true
        return (
          i.invoiceNumber.toLowerCase().includes(q) ||
          i.customerName.toLowerCase().includes(q) ||
          (i.rentalOrderNumber ?? '').toLowerCase().includes(q)
        )
      })
      .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || (b.id ?? 0) - (a.id ?? 0))
  }, [invoices, search, statusFilter])

  const draftTotals = useMemo(
    () =>
      computeInvoiceTotals(
        lines.map((l) => ({
          quantity: Number(l.quantity) || 0,
          unitPrice: Number(l.unitPrice) || 0,
          taxable: l.taxable,
        })),
        Number(discount) || 0,
        vatEnabled ? settings.vatRate : 0,
      ),
    [lines, discount, vatEnabled, settings.vatRate],
  )

  const openNew = () => {
    setInvoiceType('tax')
    setCustomerId(customers[0]?.id ? String(customers[0].id) : '')
    setRentalOrderId(undefined)
    const t = todayISO()
    setIssueDate(t)
    setDueDate(addDaysISO(t, 15))
    setDiscount('0')
    setVatEnabled(true)
    setPaymentMethod('credit')
    setNotes('')
    setLines([
      {
        description: 'تأجير حاوية أنقاض 20 ياردة (20-Yard Container Rental)',
        sizeLabel: '20 ياردة',
        quantity: '1',
        unitPrice: String(settings.defaultRentalPrice || 750),
        revenueAccountCode: CORE_ACCOUNTS.RENTAL_20Y_REVENUE,
        taxable: true,
      },
    ])
    setShowCreate(true)
  }

  const updateLine = (idx: number, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)))
  }

  const handleSave = async () => {
    if (!customerId) {
      notify('اختر العميل أولاً.', 'error')
      return
    }
    const cleanLines = lines
      .filter((l) => l.description.trim() && Number(l.quantity) > 0 && Number(l.unitPrice) > 0)
      .map((l) => ({
        description: l.description.trim(),
        sizeLabel: l.sizeLabel.trim() || undefined,
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
        revenueAccountCode: l.revenueAccountCode,
        taxable: l.taxable,
      }))
    if (!cleanLines.length) {
      notify('أضف بنداً واحداً صحيحاً على الأقل.', 'error')
      return
    }
    try {
      const id = await createSalesInvoice({
        invoiceType,
        issueDate,
        dueDate,
        customerId: Number(customerId),
        rentalOrderId,
        lines: cleanLines,
        discount: Number(discount) || 0,
        vatRate: vatEnabled ? settings.vatRate : 0,
        paymentMethod,
        notes,
      })
      setShowCreate(false)
      notify('تم إصدار الفاتورة وترحيل القيد المحاسبي تلقائياً.')
      const created = await db.invoices.get(id)
      if (created) setPreviewInv(created)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر إصدار الفاتورة.', 'error')
    }
  }

  const handleCollect = async () => {
    if (!collectInv?.id) return
    const amt = Number(collectAmount)
    const remaining = Math.max(0, collectInv.grandTotal - collectInv.paidAmount)
    if (!amt || amt <= 0 || amt > remaining + 0.01) {
      notify(`أدخل مبلغاً صحيحاً لا يتجاوز المتبقي (${remaining.toFixed(2)}).`, 'error')
      return
    }
    try {
      await createVoucher({
        type: 'receipt',
        date: collectDate,
        partyType: 'customer',
        partyId: collectInv.customerId,
        partyName: collectInv.customerName,
        paymentMethod: collectMethod,
        counterAccountCode: CORE_ACCOUNTS.RECEIVABLES,
        amount: amt,
        referenceNo: collectInv.invoiceNumber,
        linkedInvoiceId: collectInv.id,
        description: `تحصيل فاتورة مبيعات رقم ${collectInv.invoiceNumber}`,
      })
      setCollectInv(null)
      notify('تم تسجيل سند القبض وتحديث حالة الفاتورة والقيد المحاسبي.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر تسجيل التحصيل.', 'error')
    }
  }

  const handleCancel = async (inv: Invoice) => {
    if (!inv.id) return
    try {
      await cancelSalesInvoice(inv.id)
      notify(`تم إلغاء الفاتورة ${inv.invoiceNumber} وإنشاء قيد عكسي.`)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'لا يمكن إلغاء الفاتورة.', 'error')
    }
  }

  const exportCsv = () => {
    downloadCsv(
      `invoices-${todayISO()}`,
      ['رقم الفاتورة', 'النوع', 'التاريخ', 'العميل', 'قبل الضريبة', 'الضريبة', 'الإجمالي', 'المدفوع', 'الحالة'],
      filtered.map((i) => [
        i.invoiceNumber,
        i.invoiceType === 'tax' ? 'ضريبية' : 'مبسطة',
        i.issueDate,
        i.customerName,
        i.taxableAmount,
        i.vatAmount,
        i.grandTotal,
        i.paidAmount,
        PAYMENT_STATUS_LABELS[i.status],
      ]),
    )
  }

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div className="filters-group">
            <div className="search-box">
              <Search size={16} />
              <input
                className="input"
                placeholder="بحث برقم الفاتورة، العميل، أو رقم العقد..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="select"
              style={{ width: 'auto', minWidth: 150 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">كل الحالات</option>
              {Object.entries(PAYMENT_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={exportCsv}>
              <Download size={15} /> تصدير Excel
            </button>
            <button type="button" className="btn btn-primary" onClick={openNew}>
              <Plus size={16} /> فاتورة مبيعات جديدة
            </button>
          </div>
        </div>

        <div className="card-body-flush">
          {filtered.length === 0 ? (
            <EmptyState
              icon={<FileText size={24} />}
              title="لا توجد فواتير"
              description="أصدر فاتورة ضريبية أو مبسطة مع رمز QR وحساب تلقائي لضريبة القيمة المضافة."
              action={
                <button type="button" className="btn btn-primary" onClick={openNew}>
                  <Plus size={15} /> إصدار فاتورة
                </button>
              }
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>رقم الفاتورة</th>
                    <th>النوع</th>
                    <th>التاريخ</th>
                    <th>العميل</th>
                    <th>قبل الضريبة</th>
                    <th>الضريبة</th>
                    <th>الإجمالي</th>
                    <th>المتبقي</th>
                    <th>الحالة</th>
                    <th>إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((inv) => {
                    const remaining = Math.max(0, inv.grandTotal - inv.paidAmount)
                    return (
                      <tr key={inv.id}>
                        <td className="num" style={{ fontWeight: 700 }}>{inv.invoiceNumber}</td>
                        <td>
                          <span className="badge badge-neutral">
                            {inv.invoiceType === 'tax' ? 'ضريبية' : 'مبسطة'}
                          </span>
                        </td>
                        <td className="num">{formatDateAr(inv.issueDate)}</td>
                        <td dir="auto" style={{ fontWeight: 600 }}>{inv.customerName}</td>
                        <td className="num">{formatMoney(inv.taxableAmount, settings.currency)}</td>
                        <td className="num">{formatMoney(inv.vatAmount, settings.currency)}</td>
                        <td className="num" style={{ fontWeight: 700 }}>{formatMoney(inv.grandTotal, settings.currency)}</td>
                        <td className="num" style={{ color: remaining > 0 && inv.status !== 'cancelled' ? 'var(--danger)' : 'var(--text-muted)' }}>
                          {inv.status === 'cancelled' ? '—' : formatMoney(remaining, settings.currency)}
                        </td>
                        <td><PaymentStatusBadge status={inv.status} /></td>
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => setPreviewInv(inv)}
                              title="معاينة وطباعة مع رمز QR"
                            >
                              <Printer size={15} />
                            </button>
                            {(inv.status === 'unpaid' || inv.status === 'partial') && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => {
                                  setCollectInv(inv)
                                  setCollectAmount(String(remaining.toFixed(2)))
                                  setCollectMethod('bank')
                                  setCollectDate(todayISO())
                                }}
                              >
                                <Banknote size={13} /> تحصيل
                              </button>
                            )}
                            {inv.status === 'unpaid' && inv.paidAmount === 0 && (
                              <button
                                type="button"
                                className="icon-btn danger"
                                onClick={() => handleCancel(inv)}
                                title="إلغاء بقيد عكسي"
                              >
                                <Ban size={15} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {showCreate && (
        <Modal
          title="إصدار فاتورة مبيعات ضريبية"
          onClose={() => setShowCreate(false)}
          wide
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>
                إلغاء
              </button>
              <button type="button" className="btn btn-primary" onClick={handleSave}>
                إصدار الفاتورة وترحيل القيد
              </button>
            </>
          }
        >
          <div className="form-grid-3">
            <div className="field">
              <label>نوع الفاتورة</label>
              <select className="select" value={invoiceType} onChange={(e) => setInvoiceType(e.target.value as InvoiceType)}>
                <option value="tax">فاتورة ضريبية (B2B)</option>
                <option value="simplified">فاتورة ضريبية مبسطة (B2C)</option>
              </select>
            </div>
            <div className="field">
              <label>تاريخ الإصدار</label>
              <input type="date" className="input" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            </div>
            <div className="field">
              <label>تاريخ الاستحقاق</label>
              <input type="date" className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label>العميل *</label>
              <select className="select" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">— اختر العميل —</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>طريقة الدفع</label>
              <select className="select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="line-items-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 13.5 }}>بنود الفاتورة (يدعم العربية والإنجليزية في البيان)</strong>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    {
                      description: '',
                      sizeLabel: '20 ياردة',
                      quantity: '1',
                      unitPrice: String(settings.defaultDumpTripPrice || 350),
                      revenueAccountCode: CORE_ACCOUNTS.EXTRA_TRIP_REVENUE,
                      taxable: true,
                    },
                  ])
                }
              >
                <Plus size={14} /> إضافة بند
              </button>
            </div>

            {lines.map((line, idx) => (
              <div
                key={idx}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(180px, 2fr) 90px 105px minmax(140px, 1.2fr) 36px',
                  gap: 8,
                  alignItems: 'center',
                }}
              >
                <input
                  dir="auto"
                  className="input"
                  placeholder="البيان (مثال: تأجير حاوية 20 ياردة / Extra Trip)"
                  value={line.description}
                  onChange={(e) => updateLine(idx, { description: e.target.value })}
                />
                <input
                  type="number"
                  className="input"
                  placeholder="الكمية"
                  value={line.quantity}
                  onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                />
                <input
                  type="number"
                  className="input"
                  placeholder="السعر"
                  value={line.unitPrice}
                  onChange={(e) => updateLine(idx, { unitPrice: e.target.value })}
                />
                <select
                  className="select"
                  value={line.revenueAccountCode}
                  onChange={(e) => updateLine(idx, { revenueAccountCode: e.target.value })}
                >
                  {revenueAccounts.map((acc) => (
                    <option key={acc.code} value={acc.code}>
                      {acc.nameAr}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="icon-btn danger"
                  disabled={lines.length === 1}
                  onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div style={{ flex: 1, minWidth: 240, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="form-grid">
                <div className="field">
                  <label>خصم ({settings.currency})</label>
                  <input type="number" className="input" value={discount} onChange={(e) => setDiscount(e.target.value)} />
                </div>
                <div className="field" style={{ justifyContent: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', marginTop: 22 }}>
                    <input
                      type="checkbox"
                      checked={vatEnabled}
                      onChange={(e) => setVatEnabled(e.target.checked)}
                    />
                    تطبيق ضريبة القيمة المضافة ({Math.round(settings.vatRate * 100)}%)
                  </label>
                </div>
              </div>
              <div className="field">
                <label>ملاحظات الفاتورة</label>
                <textarea dir="auto" className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>

            <div className="summary-box">
              <div className="summary-row">
                <span>المجموع قبل الخصم</span>
                <span className="num">{formatMoney(draftTotals.subtotal, settings.currency)}</span>
              </div>
              {draftTotals.discount > 0 && (
                <div className="summary-row">
                  <span>الخصم</span>
                  <span className="num">-{formatMoney(draftTotals.discount, settings.currency)}</span>
                </div>
              )}
              <div className="summary-row">
                <span>ضريبة القيمة المضافة</span>
                <span className="num">{formatMoney(draftTotals.vatAmount, settings.currency)}</span>
              </div>
              <div className="summary-row total">
                <span>الإجمالي النهائي</span>
                <span className="num">{formatMoney(draftTotals.grandTotal, settings.currency)}</span>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {previewInv && (
        <PrintInvoiceModal
          invoice={previewInv}
          settings={settings}
          onClose={() => setPreviewInv(null)}
        />
      )}

      {collectInv && (
        <Modal
          title={`تحصيل فاتورة — ${collectInv.invoiceNumber}`}
          onClose={() => setCollectInv(null)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setCollectInv(null)}>إلغاء</button>
              <button type="button" className="btn btn-primary" onClick={handleCollect}>تأكيد وإصدار سند قبض</button>
            </>
          }
        >
          <div style={{ fontSize: 13.5 }}>
            العميل: <strong dir="auto">{collectInv.customerName}</strong> — المتبقي:{' '}
            <strong className="num">{formatMoney(collectInv.grandTotal - collectInv.paidAmount, settings.currency)}</strong>
          </div>
          <div className="form-grid">
            <div className="field">
              <label>المبلغ المحصل ({settings.currency})</label>
              <input type="number" className="input" value={collectAmount} onChange={(e) => setCollectAmount(e.target.value)} />
            </div>
            <div className="field">
              <label>طريقة الاستلام</label>
              <select className="select" value={collectMethod} onChange={(e) => setCollectMethod(e.target.value as CashPaymentMethod)}>
                <option value="bank">تحويل بنكي</option>
                <option value="cash">نقدي (الصندوق)</option>
                <option value="mada">مدى / شبكة</option>
                <option value="cheque">شيك</option>
              </select>
            </div>
            <div className="field">
              <label>تاريخ التحصيل</label>
              <input type="date" className="input" value={collectDate} onChange={(e) => setCollectDate(e.target.value)} />
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
