import { useMemo, useState } from 'react'
import { Banknote, Plus, Printer, Search } from 'lucide-react'
import { PrintVoucherModal } from '../components/PrintVoucherModal'
import { EmptyState, Modal } from '../components/ui'
import { createVoucher } from '../services/transactions'
import type {
  Account,
  CashPaymentMethod,
  CompanySettings,
  Customer,
  PartyType,
  Supplier,
  Voucher,
  VoucherType,
} from '../types/models'
import { CORE_ACCOUNTS, PAYMENT_METHOD_LABELS } from '../types/models'
import { formatDateAr, formatMoney, todayISO } from '../utils/format'

export function VouchersPage({
  settings,
  vouchers,
  customers,
  suppliers,
  accounts,
  notify,
}: {
  settings: CompanySettings
  vouchers: Voucher[]
  customers: Customer[]
  suppliers: Supplier[]
  accounts: Account[]
  notify: (msg: string, type?: 'success' | 'error') => void
}) {
  const [typeFilter, setTypeFilter] = useState<'all' | VoucherType>('all')
  const [search, setSearch] = useState('')
  const [showCreate, setShowCreate] = useState<VoucherType | null>(null)
  const [preview, setPreview] = useState<Voucher | null>(null)

  const [date, setDate] = useState(todayISO())
  const [partyType, setPartyType] = useState<PartyType>('customer')
  const [partyId, setPartyId] = useState('')
  const [partyName, setPartyName] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<CashPaymentMethod>('bank')
  const [counterAccountCode, setCounterAccountCode] = useState<string>(CORE_ACCOUNTS.RECEIVABLES)
  const [amount, setAmount] = useState('')
  const [referenceNo, setReferenceNo] = useState('')
  const [description, setDescription] = useState('')

  const postableAccounts = useMemo(() => accounts.filter((a) => a.isPostable), [accounts])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return [...vouchers]
      .filter((v) => (typeFilter === 'all' ? true : v.type === typeFilter))
      .filter((v) => !q || v.voucherNumber.toLowerCase().includes(q) || v.partyName.toLowerCase().includes(q) || v.description.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date) || (b.id ?? 0) - (a.id ?? 0))
  }, [vouchers, typeFilter, search])

  const openModal = (type: VoucherType) => {
    setDate(todayISO())
    setPartyType(type === 'receipt' ? 'customer' : 'supplier')
    setPartyId('')
    setPartyName('')
    setPaymentMethod('bank')
    setCounterAccountCode(type === 'receipt' ? CORE_ACCOUNTS.RECEIVABLES : CORE_ACCOUNTS.PAYABLES)
    setAmount('')
    setReferenceNo('')
    setDescription('')
    setShowCreate(type)
  }

  const handleSelectParty = (idStr: string) => {
    setPartyId(idStr)
    if (partyType === 'customer') {
      const c = customers.find((x) => String(x.id) === idStr)
      if (c) setPartyName(c.name)
    } else if (partyType === 'supplier') {
      const s = suppliers.find((x) => String(x.id) === idStr)
      if (s) setPartyName(s.name)
    }
  }

  const handleSave = async () => {
    if (!showCreate) return
    if (!partyName.trim()) {
      notify('أدخل اسم الطرف.', 'error')
      return
    }
    if (!Number(amount) || Number(amount) <= 0) {
      notify('أدخل مبلغاً أكبر من صفر.', 'error')
      return
    }
    try {
      await createVoucher({
        type: showCreate,
        date,
        partyType,
        partyId: partyId ? Number(partyId) : undefined,
        partyName: partyName.trim(),
        paymentMethod,
        counterAccountCode,
        amount: Number(amount),
        referenceNo,
        description: description.trim() || (showCreate === 'receipt' ? 'سند قبض' : 'سند صرف'),
      })
      notify(showCreate === 'receipt' ? 'تم إصدار سند القبض وترحيل القيد.' : 'تم إصدار سند الصرف وترحيل القيد.')
      setShowCreate(null)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر إصدار السند.', 'error')
    }
  }

  return (
    <>
      <div className="toolbar">
        <div className="tabs">
          <button type="button" className={`tab-btn ${typeFilter === 'all' ? 'active' : ''}`} onClick={() => setTypeFilter('all')}>
            الكل ({vouchers.length})
          </button>
          <button type="button" className={`tab-btn ${typeFilter === 'receipt' ? 'active' : ''}`} onClick={() => setTypeFilter('receipt')}>
            سندات القبض
          </button>
          <button type="button" className={`tab-btn ${typeFilter === 'payment' ? 'active' : ''}`} onClick={() => setTypeFilter('payment')}>
            سندات الصرف
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-primary" onClick={() => openModal('receipt')}>
            <Plus size={15} /> سند قبض
          </button>
          <button type="button" className="btn btn-amber" onClick={() => openModal('payment')}>
            <Plus size={15} /> سند صرف
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="search-box">
            <Search size={16} />
            <input
              className="input"
              placeholder="بحث برقم السند، الطرف، أو البيان..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="card-body-flush">
          {filtered.length === 0 ? (
            <EmptyState icon={<Banknote size={24} />} title="لا توجد سندات مسجلة" description="أصدر سند قبض من عميل أو سند صرف لمورد لترحيله تلقائياً في دفتر اليومية." />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>رقم السند</th>
                    <th>النوع</th>
                    <th>التاريخ</th>
                    <th>الطرف</th>
                    <th>الطريقة</th>
                    <th>المبلغ</th>
                    <th>البيان</th>
                    <th>طباعة</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((v) => (
                    <tr key={v.id}>
                      <td className="num" style={{ fontWeight: 700 }}>{v.voucherNumber}</td>
                      <td>
                        <span className={`badge ${v.type === 'receipt' ? 'badge-success' : 'badge-warning'}`}>
                          {v.type === 'receipt' ? 'سند قبض' : 'سند صرف'}
                        </span>
                      </td>
                      <td className="num">{formatDateAr(v.date)}</td>
                      <td dir="auto" style={{ fontWeight: 600 }}>{v.partyName}</td>
                      <td>{PAYMENT_METHOD_LABELS[v.paymentMethod]}</td>
                      <td className="num" style={{ fontWeight: 700, color: v.type === 'receipt' ? 'var(--success)' : 'var(--danger)' }}>
                        {formatMoney(v.amount, settings.currency)}
                      </td>
                      <td dir="auto">{v.description}</td>
                      <td>
                        <button type="button" className="icon-btn" onClick={() => setPreview(v)} title="طباعة السند">
                          <Printer size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {showCreate && (
        <Modal
          title={showCreate === 'receipt' ? 'إصدار سند قبض جديد' : 'إصدار سند صرف جديد'}
          onClose={() => setShowCreate(null)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(null)}>إلغاء</button>
              <button type="button" className="btn btn-primary" onClick={handleSave}>اعتماد وترحيل</button>
            </>
          }
        >
          <div className="form-grid">
            <div className="field">
              <label>التاريخ</label>
              <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="field">
              <label>طريقة الدفع</label>
              <select className="select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as CashPaymentMethod)}>
                <option value="bank">تحويل بنكي</option>
                <option value="cash">نقدي (الصندوق)</option>
                <option value="mada">مدى / شبكة</option>
                <option value="cheque">شيك</option>
              </select>
            </div>
            <div className="field">
              <label>نوع الطرف</label>
              <select
                className="select"
                value={partyType}
                onChange={(e) => {
                  const pt = e.target.value as PartyType
                  setPartyType(pt)
                  setPartyId('')
                }}
              >
                <option value="customer">عميل</option>
                <option value="supplier">مورد</option>
                <option value="other">جهة أخرى</option>
              </select>
            </div>
            {partyType !== 'other' && (
              <div className="field">
                <label>اختر من القائمة</label>
                <select className="select" value={partyId} onChange={(e) => handleSelectParty(e.target.value)}>
                  <option value="">— اختر —</option>
                  {(partyType === 'customer' ? customers : suppliers).map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="field">
              <label>اسم الطرف *</label>
              <input dir="auto" className="input" value={partyName} onChange={(e) => setPartyName(e.target.value)} />
            </div>
            <div className="field">
              <label>الحساب المقابل</label>
              <select className="select" value={counterAccountCode} onChange={(e) => setCounterAccountCode(e.target.value)}>
                {postableAccounts.map((a) => (
                  <option key={a.code} value={a.code}>{a.code} — {a.nameAr}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>المبلغ ({settings.currency}) *</label>
              <input type="number" className="input" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="field">
              <label>رقم مرجعي (اختياري)</label>
              <input className="input ltr-text" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} />
            </div>
            <div className="field full">
              <label>البيان *</label>
              <textarea dir="auto" className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
          </div>
        </Modal>
      )}

      {preview && (
        <PrintVoucherModal voucher={preview} settings={settings} onClose={() => setPreview(null)} />
      )}
    </>
  )
}
