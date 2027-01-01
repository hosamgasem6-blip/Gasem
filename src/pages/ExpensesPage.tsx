import { useMemo, useState } from 'react'
import { Ban, Banknote, Download, Plus, Receipt, Search, Trash2 } from 'lucide-react'
import { EmptyState, Modal, PaymentStatusBadge } from '../components/ui'
import {
  cancelExpensePurchase,
  createExpensePurchase,
  createVoucher,
} from '../services/transactions'
import type {
  Account,
  CashPaymentMethod,
  CompanySettings,
  ExpensePurchase,
  PaymentMethod,
  Supplier,
} from '../types/models'
import {
  CORE_ACCOUNTS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../types/models'
import { downloadCsv, formatDateAr, formatMoney, round2, todayISO } from '../utils/format'

interface DraftExpenseItem {
  description: string
  quantity: string
  unitPrice: string
}

export function ExpensesPage({
  settings,
  expenses,
  suppliers,
  accounts,
  notify,
}: {
  settings: CompanySettings
  expenses: ExpensePurchase[]
  suppliers: Supplier[]
  accounts: Account[]
  notify: (msg: string, type?: 'success' | 'error') => void
}) {
  const [search, setSearch] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [payExp, setPayExp] = useState<ExpensePurchase | null>(null)

  const [date, setDate] = useState(todayISO())
  const [supplierId, setSupplierId] = useState('')
  const [supplierName, setSupplierName] = useState('')
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('')
  const [categoryAccountCode, setCategoryAccountCode] = useState<string>(CORE_ACCOUNTS.FUEL_EXPENSE)
  const [vatEnabled, setVatEnabled] = useState(true)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState<DraftExpenseItem[]>([
    { description: '', quantity: '1', unitPrice: '' },
  ])

  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState<CashPaymentMethod>('bank')
  const [payDate, setPayDate] = useState(todayISO())

  const expenseAccounts = useMemo(
    () => accounts.filter((a) => (a.type === 'expense' || a.code.startsWith('12')) && a.isPostable),
    [accounts],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return [...expenses]
      .filter((e) => {
        if (!q) return true
        return (
          e.refNumber.toLowerCase().includes(q) ||
          e.supplierName.toLowerCase().includes(q) ||
          e.categoryName.toLowerCase().includes(q) ||
          e.items.some((it) => it.description.toLowerCase().includes(q))
        )
      })
      .sort((a, b) => b.date.localeCompare(a.date) || (b.id ?? 0) - (a.id ?? 0))
  }, [expenses, search])

  const subtotal = round2(
    items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0), 0),
  )
  const vatAmount = vatEnabled ? round2(subtotal * settings.vatRate) : 0
  const grandTotal = round2(subtotal + vatAmount)

  const openNew = () => {
    setDate(todayISO())
    setSupplierId('')
    setSupplierName('')
    setSupplierInvoiceNo('')
    setCategoryAccountCode(CORE_ACCOUNTS.FUEL_EXPENSE)
    setVatEnabled(true)
    setPaymentMethod('cash')
    setNotes('')
    setItems([{ description: '', quantity: '1', unitPrice: '' }])
    setShowCreate(true)
  }

  const handleSupplierPick = (val: string) => {
    setSupplierId(val)
    const found = suppliers.find((s) => String(s.id) === val)
    if (found) setSupplierName(found.name)
  }

  const handleSave = async () => {
    const cleanItems = items
      .filter((i) => i.description.trim() && Number(i.quantity) > 0 && Number(i.unitPrice) > 0)
      .map((i) => ({
        description: i.description.trim(),
        quantity: Number(i.quantity),
        unitPrice: Number(i.unitPrice),
      }))
    if (!cleanItems.length) {
      notify('أضف بنداً واحداً على الأقل مع الكمية والسعر.', 'error')
      return
    }
    if (!supplierName.trim()) {
      notify('اختر مورداً أو اكتب اسم الجهة.', 'error')
      return
    }
    try {
      await createExpensePurchase({
        date,
        supplierId: supplierId ? Number(supplierId) : undefined,
        supplierName: supplierName.trim(),
        supplierInvoiceNo,
        categoryAccountCode,
        items: cleanItems,
        vatRate: vatEnabled ? settings.vatRate : 0,
        paymentMethod,
        notes,
      })
      setShowCreate(false)
      notify('تم تسجيل المصروف وترحيل القيد المحاسبي.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر الحفظ.', 'error')
    }
  }

  const handlePay = async () => {
    if (!payExp?.id) return
    const amt = Number(payAmount)
    const remaining = Math.max(0, payExp.totalAmount - payExp.paidAmount)
    if (!amt || amt <= 0 || amt > remaining + 0.01) {
      notify(`أدخل مبلغاً صحيحاً لا يتجاوز المتبقي (${remaining.toFixed(2)}).`, 'error')
      return
    }
    try {
      await createVoucher({
        type: 'payment',
        date: payDate,
        partyType: payExp.supplierId ? 'supplier' : 'other',
        partyId: payExp.supplierId,
        partyName: payExp.supplierName,
        paymentMethod: payMethod,
        counterAccountCode: CORE_ACCOUNTS.PAYABLES,
        amount: amt,
        referenceNo: payExp.refNumber,
        linkedExpenseId: payExp.id,
        description: `سداد فاتورة مشتريات / مصروف ${payExp.refNumber}`,
      })
      setPayExp(null)
      notify('تم تسجيل سند الصرف وتحديث حالة المصروف.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'حدث خطأ.', 'error')
    }
  }

  const handleCancel = async (exp: ExpensePurchase) => {
    if (!exp.id) return
    try {
      await cancelExpensePurchase(exp.id)
      notify(`تم إلغاء المصروف ${exp.refNumber} بقيد عكسي.`)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر الإلغاء.', 'error')
    }
  }

  const exportCsv = () => {
    downloadCsv(
      `expenses-${todayISO()}`,
      ['الرقم', 'التاريخ', 'المورد', 'التصنيف', 'الأصناف', 'قبل الضريبة', 'الضريبة', 'الإجمالي', 'الحالة'],
      filtered.map((e) => [
        e.refNumber,
        e.date,
        e.supplierName,
        e.categoryName,
        e.items.map((i) => i.description).join(' | '),
        e.subtotal,
        e.vatAmount,
        e.totalAmount,
        PAYMENT_STATUS_LABELS[e.status],
      ]),
    )
  }

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div className="search-box">
            <Search size={16} />
            <input
              className="input"
              placeholder="بحث بالعربي أو الإنجليزي (مثال: ديزل، Hydraulic Oil)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={exportCsv}>
              <Download size={15} /> تصدير Excel
            </button>
            <button type="button" className="btn btn-primary" onClick={openNew}>
              <Plus size={16} /> تسجيل مصروف / مشتريات
            </button>
          </div>
        </div>
        <div className="card-body-flush">
          {filtered.length === 0 ? (
            <EmptyState
              icon={<Receipt size={24} />}
              title="لا توجد مصروفات أو مشتريات"
              description="سجل فواتير الديزل، الصيانة، رسوم المكب، أو قطع الغيار بأسماء عربية أو إنجليزية."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>المرجع</th>
                    <th>التاريخ</th>
                    <th>المورد / الجهة</th>
                    <th>البند / الأصناف</th>
                    <th>قبل الضريبة</th>
                    <th>الضريبة</th>
                    <th>الإجمالي</th>
                    <th>الحالة</th>
                    <th>إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((exp) => {
                    const rem = Math.max(0, exp.totalAmount - exp.paidAmount)
                    return (
                      <tr key={exp.id}>
                        <td className="num" style={{ fontWeight: 700 }}>{exp.refNumber}</td>
                        <td className="num">{formatDateAr(exp.date)}</td>
                        <td>
                          <div dir="auto" style={{ fontWeight: 600 }}>{exp.supplierName}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{exp.categoryName}</div>
                        </td>
                        <td dir="auto" style={{ maxWidth: 260 }}>
                          {exp.items.map((it) => it.description).join('، ')}
                        </td>
                        <td className="num">{formatMoney(exp.subtotal, settings.currency)}</td>
                        <td className="num">{formatMoney(exp.vatAmount, settings.currency)}</td>
                        <td className="num" style={{ fontWeight: 700 }}>{formatMoney(exp.totalAmount, settings.currency)}</td>
                        <td><PaymentStatusBadge status={exp.status} /></td>
                        <td>
                          <div className="row-actions">
                            {(exp.status === 'unpaid' || exp.status === 'partial') && (
                              <button
                                type="button"
                                className="btn btn-amber btn-sm"
                                onClick={() => {
                                  setPayExp(exp)
                                  setPayAmount(String(rem.toFixed(2)))
                                  setPayMethod('bank')
                                  setPayDate(todayISO())
                                }}
                              >
                                <Banknote size={13} /> سداد
                              </button>
                            )}
                            {exp.status === 'unpaid' && exp.paidAmount === 0 && (
                              <button type="button" className="icon-btn danger" onClick={() => handleCancel(exp)}>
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
          title="تسجيل مصروف أو فاتورة مشتريات"
          onClose={() => setShowCreate(false)}
          wide
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>إلغاء</button>
              <button type="button" className="btn btn-primary" onClick={handleSave}>حفظ وترحيل القيد</button>
            </>
          }
        >
          <div className="form-grid-3">
            <div className="field">
              <label>التاريخ</label>
              <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="field">
              <label>حساب المصروف / التصنيف</label>
              <select className="select" value={categoryAccountCode} onChange={(e) => setCategoryAccountCode(e.target.value)}>
                {expenseAccounts.map((acc) => (
                  <option key={acc.code} value={acc.code}>{acc.nameAr}</option>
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
            <div className="field">
              <label>اختر مورداً مسجلاً</label>
              <select className="select" value={supplierId} onChange={(e) => handleSupplierPick(e.target.value)}>
                <option value="">— جهة عامة / غير مسجلة —</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>اسم المورد / الجهة *</label>
              <input dir="auto" className="input" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} placeholder="مثال: محطة وقود أو ورشة" />
            </div>
            <div className="field">
              <label>رقم فاتورة المورد (اختياري)</label>
              <input className="input ltr-text" value={supplierInvoiceNo} onChange={(e) => setSupplierInvoiceNo(e.target.value)} />
            </div>
          </div>

          <div className="line-items-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 13.5 }}>الأصناف (يمكنك الكتابة بالعربية أو الإنجليزية مثل Oil Filter / Hydraulic Oil)</strong>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setItems((p) => [...p, { description: '', quantity: '1', unitPrice: '' }])}
              >
                <Plus size={14} /> إضافة صنف
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={idx} style={{ display: 'grid', gridTemplateColumns: '2fr 95px 120px 36px', gap: 8 }}>
                <input
                  dir="auto"
                  className="input"
                  placeholder="وصف الصنف / Item Description"
                  value={it.description}
                  onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))}
                />
                <input
                  type="number"
                  className="input"
                  placeholder="الكمية"
                  value={it.quantity}
                  onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))}
                />
                <input
                  type="number"
                  className="input"
                  placeholder="سعر الوحدة"
                  value={it.unitPrice}
                  onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, unitPrice: e.target.value } : x)))}
                />
                <button
                  type="button"
                  className="icon-btn danger"
                  disabled={items.length === 1}
                  onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 240, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 600 }}>
                <input type="checkbox" checked={vatEnabled} onChange={(e) => setVatEnabled(e.target.checked)} />
                تشمل ضريبة قيمة مضافة مدخلات ({Math.round(settings.vatRate * 100)}%)
              </label>
              <textarea dir="auto" className="textarea" placeholder="ملاحظات إضافية..." value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <div className="summary-box">
              <div className="summary-row">
                <span>المجموع قبل الضريبة</span>
                <span className="num">{formatMoney(subtotal, settings.currency)}</span>
              </div>
              <div className="summary-row">
                <span>ضريبة المدخلات</span>
                <span className="num">{formatMoney(vatAmount, settings.currency)}</span>
              </div>
              <div className="summary-row total">
                <span>الإجمالي</span>
                <span className="num">{formatMoney(grandTotal, settings.currency)}</span>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {payExp && (
        <Modal
          title={`سداد مصروف — ${payExp.refNumber}`}
          onClose={() => setPayExp(null)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setPayExp(null)}>إلغاء</button>
              <button type="button" className="btn btn-primary" onClick={handlePay}>تأكيد وإصدار سند صرف</button>
            </>
          }
        >
          <div>
            المورد: <strong dir="auto">{payExp.supplierName}</strong> — المتبقي:{' '}
            <strong className="num">{formatMoney(payExp.totalAmount - payExp.paidAmount, settings.currency)}</strong>
          </div>
          <div className="form-grid">
            <div className="field">
              <label>المبلغ المدفوع</label>
              <input type="number" className="input" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
            </div>
            <div className="field">
              <label>طريقة الدفع</label>
              <select className="select" value={payMethod} onChange={(e) => setPayMethod(e.target.value as CashPaymentMethod)}>
                <option value="bank">تحويل بنكي</option>
                <option value="cash">نقدي (الصندوق)</option>
                <option value="mada">مدى / شبكة</option>
                <option value="cheque">شيك</option>
              </select>
            </div>
            <div className="field">
              <label>التاريخ</label>
              <input type="date" className="input" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
