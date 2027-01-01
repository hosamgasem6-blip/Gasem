import { useMemo, useState } from 'react'
import { Download, Edit3, FileSpreadsheet, Plus, Printer, Search, Users } from 'lucide-react'
import { EmptyState, Modal } from '../components/ui'
import { db } from '../db/database'
import { computeCustomerBalance, computeSupplierBalance } from '../services/accountingEngine'
import type {
  CompanySettings,
  Customer,
  ExpensePurchase,
  Invoice,
  Supplier,
  Voucher,
} from '../types/models'
import { SUPPLIER_CATEGORIES } from '../types/models'
import { downloadCsv, formatDateAr, formatMoney, round2 } from '../utils/format'

export function PartiesPage({
  settings,
  customers,
  suppliers,
  invoices,
  expenses,
  vouchers,
  notify,
}: {
  settings: CompanySettings
  customers: Customer[]
  suppliers: Supplier[]
  invoices: Invoice[]
  expenses: ExpensePurchase[]
  vouchers: Voucher[]
  notify: (msg: string, type?: 'success' | 'error') => void
}) {
  const [tab, setTab] = useState<'customers' | 'suppliers'>('customers')
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null)
  const [statementParty, setStatementParty] = useState<{ type: 'customer' | 'supplier'; id: number; name: string } | null>(null)

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [taxNumber, setTaxNumber] = useState('')
  const [crNumber, setCrNumber] = useState('')
  const [address, setAddress] = useState('')
  const [custType, setCustType] = useState<'company' | 'individual'>('company')
  const [supCategory, setSupCategory] = useState(SUPPLIER_CATEGORIES[0])
  const [notes, setNotes] = useState('')

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return customers.filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q) || c.code.toLowerCase().includes(q))
  }, [customers, search])

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return suppliers.filter((s) => !q || s.name.toLowerCase().includes(q) || s.phone.includes(q) || s.code.toLowerCase().includes(q))
  }, [suppliers, search])

  const openAdd = () => {
    setEditingCustomer(null)
    setEditingSupplier(null)
    setName('')
    setPhone('')
    setTaxNumber('')
    setCrNumber('')
    setAddress('')
    setCustType('company')
    setSupCategory(SUPPLIER_CATEGORIES[0])
    setNotes('')
    setShowForm(true)
  }

  const openEditCustomer = (c: Customer) => {
    setEditingCustomer(c)
    setEditingSupplier(null)
    setName(c.name)
    setPhone(c.phone)
    setTaxNumber(c.taxNumber ?? '')
    setCrNumber(c.crNumber ?? '')
    setAddress(c.address ?? '')
    setCustType(c.type)
    setNotes(c.notes ?? '')
    setShowForm(true)
  }

  const openEditSupplier = (s: Supplier) => {
    setEditingSupplier(s)
    setEditingCustomer(null)
    setName(s.name)
    setPhone(s.phone)
    setTaxNumber(s.taxNumber ?? '')
    setAddress(s.address ?? '')
    setSupCategory(s.category ?? SUPPLIER_CATEGORIES[0])
    setNotes(s.notes ?? '')
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!name.trim()) {
      notify('أدخل الاسم.', 'error')
      return
    }
    if (tab === 'customers') {
      if (editingCustomer?.id) {
        await db.customers.update(editingCustomer.id, {
          name: name.trim(),
          phone: phone.trim(),
          taxNumber: taxNumber.trim() || undefined,
          crNumber: crNumber.trim() || undefined,
          address: address.trim() || undefined,
          type: custType,
          notes: notes.trim() || undefined,
        })
        notify('تم تحديث بيانات العميل.')
      } else {
        const code = `CUS-${String(customers.length + 1).padStart(3, '0')}`
        await db.customers.add({
          code,
          name: name.trim(),
          phone: phone.trim(),
          taxNumber: taxNumber.trim() || undefined,
          crNumber: crNumber.trim() || undefined,
          address: address.trim() || undefined,
          type: custType,
          notes: notes.trim() || undefined,
          createdAt: new Date().toISOString(),
        })
        notify('تمت إضافة العميل الجديد.')
      }
    } else {
      if (editingSupplier?.id) {
        await db.suppliers.update(editingSupplier.id, {
          name: name.trim(),
          phone: phone.trim(),
          taxNumber: taxNumber.trim() || undefined,
          category: supCategory,
          address: address.trim() || undefined,
          notes: notes.trim() || undefined,
        })
        notify('تم تحديث بيانات المورد.')
      } else {
        const code = `SUP-${String(suppliers.length + 1).padStart(3, '0')}`
        await db.suppliers.add({
          code,
          name: name.trim(),
          phone: phone.trim(),
          taxNumber: taxNumber.trim() || undefined,
          category: supCategory,
          address: address.trim() || undefined,
          notes: notes.trim() || undefined,
          createdAt: new Date().toISOString(),
        })
        notify('تمت إضافة المورد الجديد.')
      }
    }
    setShowForm(false)
  }

  const statementRows = useMemo(() => {
    if (!statementParty) return []
    const rows: Array<{ date: string; ref: string; desc: string; debit: number; credit: number }> = []
    if (statementParty.type === 'customer') {
      invoices
        .filter((i) => i.customerId === statementParty.id && i.status !== 'cancelled')
        .forEach((i) =>
          rows.push({
            date: i.issueDate,
            ref: i.invoiceNumber,
            desc: `فاتورة مبيعات (${i.invoiceType === 'tax' ? 'ضريبية' : 'مبسطة'})`,
            debit: i.grandTotal,
            credit: 0,
          }),
        )
      vouchers
        .filter((v) => v.type === 'receipt' && v.partyType === 'customer' && v.partyId === statementParty.id)
        .forEach((v) =>
          rows.push({
            date: v.date,
            ref: v.voucherNumber,
            desc: v.description || 'سند قبض',
            debit: 0,
            credit: v.amount,
          }),
        )
    } else {
      expenses
        .filter((e) => e.supplierId === statementParty.id && e.status !== 'cancelled')
        .forEach((e) =>
          rows.push({
            date: e.date,
            ref: e.refNumber,
            desc: `${e.categoryName}${e.supplierInvoiceNo ? ` (#${e.supplierInvoiceNo})` : ''}`,
            debit: 0,
            credit: e.totalAmount,
          }),
        )
      vouchers
        .filter((v) => v.type === 'payment' && v.partyType === 'supplier' && v.partyId === statementParty.id)
        .forEach((v) =>
          rows.push({
            date: v.date,
            ref: v.voucherNumber,
            desc: v.description || 'سند صرف',
            debit: v.amount,
            credit: 0,
          }),
        )
    }
    rows.sort((a, b) => a.date.localeCompare(b.date))
    let bal = 0
    return rows.map((r) => {
      bal =
        statementParty.type === 'customer'
          ? round2(bal + r.debit - r.credit)
          : round2(bal + r.credit - r.debit)
      return { ...r, balance: bal }
    })
  }, [statementParty, invoices, expenses, vouchers])

  const exportStatement = () => {
    if (!statementParty) return
    downloadCsv(
      `statement-${statementParty.name}`,
      ['التاريخ', 'المرجع', 'البيان', 'مدين', 'دائن', 'الرصيد'],
      statementRows.map((r) => [r.date, r.ref, r.desc, r.debit, r.credit, r.balance]),
    )
  }

  return (
    <>
      <div className="toolbar">
        <div className="tabs">
          <button
            type="button"
            className={`tab-btn ${tab === 'customers' ? 'active' : ''}`}
            onClick={() => setTab('customers')}
          >
            العملاء ({customers.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'suppliers' ? 'active' : ''}`}
            onClick={() => setTab('suppliers')}
          >
            الموردون ({suppliers.length})
          </button>
        </div>
        <button type="button" className="btn btn-primary" onClick={openAdd}>
          <Plus size={16} />
          {tab === 'customers' ? 'إضافة عميل' : 'إضافة مورد'}
        </button>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="search-box">
            <Search size={16} />
            <input
              className="input"
              placeholder={tab === 'customers' ? 'بحث باسم العميل أو الهاتف...' : 'بحث باسم المورد أو الهاتف...'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="card-body-flush">
          {tab === 'customers' ? (
            filteredCustomers.length === 0 ? (
              <EmptyState icon={<Users size={24} />} title="لا يوجد عملاء" description="أضف عملاءك من شركات المقاولات والأفراد." />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>الكود</th>
                      <th>الاسم</th>
                      <th>النوع</th>
                      <th>الهاتف</th>
                      <th>الرقم الضريبي</th>
                      <th>الرصيد المستحق</th>
                      <th>إجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCustomers.map((c) => {
                      const bal = c.id ? computeCustomerBalance(c.id, invoices, vouchers) : 0
                      return (
                        <tr key={c.id}>
                          <td className="num">{c.code}</td>
                          <td dir="auto" style={{ fontWeight: 600 }}>{c.name}</td>
                          <td><span className="badge badge-neutral">{c.type === 'company' ? 'شركة / مؤسسة' : 'فرد'}</span></td>
                          <td className="num">{c.phone || '—'}</td>
                          <td className="num">{c.taxNumber || '—'}</td>
                          <td className={`num ${bal > 0 ? 'balance-row-negative' : 'balance-row-positive'}`}>
                            {formatMoney(bal, settings.currency)}
                          </td>
                          <td>
                            <div className="row-actions">
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => c.id && setStatementParty({ type: 'customer', id: c.id, name: c.name })}
                              >
                                <FileSpreadsheet size={14} /> كشف حساب
                              </button>
                              <button type="button" className="icon-btn" onClick={() => openEditCustomer(c)}>
                                <Edit3 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : filteredSuppliers.length === 0 ? (
            <EmptyState icon={<Users size={24} />} title="لا يوجد موردون" description="أضف محطات الوقود وورش الصيانة وموردي قطع الغيار." />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>الكود</th>
                    <th>الاسم</th>
                    <th>التصنيف</th>
                    <th>الهاتف</th>
                    <th>الرقم الضريبي</th>
                    <th>المستحق لهم</th>
                    <th>إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSuppliers.map((s) => {
                    const bal = s.id ? computeSupplierBalance(s.id, expenses, vouchers) : 0
                    return (
                      <tr key={s.id}>
                        <td className="num">{s.code}</td>
                        <td dir="auto" style={{ fontWeight: 600 }}>{s.name}</td>
                        <td><span className="badge badge-neutral">{s.category || 'عام'}</span></td>
                        <td className="num">{s.phone || '—'}</td>
                        <td className="num">{s.taxNumber || '—'}</td>
                        <td className={`num ${bal > 0 ? 'balance-row-negative' : ''}`}>
                          {formatMoney(bal, settings.currency)}
                        </td>
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => s.id && setStatementParty({ type: 'supplier', id: s.id, name: s.name })}
                            >
                              <FileSpreadsheet size={14} /> كشف حساب
                            </button>
                            <button type="button" className="icon-btn" onClick={() => openEditSupplier(s)}>
                              <Edit3 size={15} />
                            </button>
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

      {showForm && (
        <Modal
          title={
            tab === 'customers'
              ? editingCustomer ? 'تعديل بيانات العميل' : 'إضافة عميل جديد'
              : editingSupplier ? 'تعديل بيانات المورد' : 'إضافة مورد جديد'
          }
          onClose={() => setShowForm(false)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>إلغاء</button>
              <button type="button" className="btn btn-primary" onClick={handleSave}>حفظ</button>
            </>
          }
        >
          <div className="form-grid">
            <div className="field full">
              <label>الاسم (عربي / English) *</label>
              <input dir="auto" className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <label>رقم الهاتف</label>
              <input className="input ltr-text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="05XXXXXXXX" />
            </div>
            {tab === 'customers' ? (
              <div className="field">
                <label>نوع العميل</label>
                <select className="select" value={custType} onChange={(e) => setCustType(e.target.value as 'company' | 'individual')}>
                  <option value="company">شركة / مؤسسة</option>
                  <option value="individual">فرد</option>
                </select>
              </div>
            ) : (
              <div className="field">
                <label>تصنيف المورد</label>
                <select className="select" value={supCategory} onChange={(e) => setSupCategory(e.target.value)}>
                  {SUPPLIER_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="field">
              <label>الرقم الضريبي (15 رقم)</label>
              <input className="input ltr-text" value={taxNumber} onChange={(e) => setTaxNumber(e.target.value)} />
            </div>
            {tab === 'customers' && (
              <div className="field">
                <label>السجل التجاري (اختياري)</label>
                <input className="input ltr-text" value={crNumber} onChange={(e) => setCrNumber(e.target.value)} />
              </div>
            )}
            <div className="field full">
              <label>العنوان</label>
              <input dir="auto" className="input" value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
            <div className="field full">
              <label>ملاحظات</label>
              <textarea dir="auto" className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>
        </Modal>
      )}

      {statementParty && (
        <Modal
          title={`كشف حساب — ${statementParty.name}`}
          onClose={() => setStatementParty(null)}
          wide
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={exportStatement}>
                <Download size={15} /> تصدير Excel / CSV
              </button>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                <Printer size={15} /> طباعة
              </button>
            </>
          }
        >
          <div className="print-doc">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <div>
                <h3 style={{ color: '#0F6E5C' }}>{settings.companyNameAr}</h3>
                <div style={{ fontSize: 13 }}>كشف حساب {statementParty.type === 'customer' ? 'عميل' : 'مورد'}: <strong dir="auto">{statementParty.name}</strong></div>
              </div>
              <div className="num" style={{ fontWeight: 700, fontSize: 16 }}>
                الرصيد الحالي: {formatMoney(statementRows[statementRows.length - 1]?.balance ?? 0, settings.currency)}
              </div>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>التاريخ</th>
                  <th>المرجع</th>
                  <th>البيان</th>
                  <th>مدين</th>
                  <th>دائن</th>
                  <th>الرصيد</th>
                </tr>
              </thead>
              <tbody>
                {statementRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
                      لا توجد حركات مسجلة لهذا الطرف.
                    </td>
                  </tr>
                ) : (
                  statementRows.map((r, i) => (
                    <tr key={i}>
                      <td className="num">{formatDateAr(r.date)}</td>
                      <td className="num" style={{ fontWeight: 600 }}>{r.ref}</td>
                      <td dir="auto">{r.desc}</td>
                      <td className="num">{r.debit > 0 ? formatMoney(r.debit, settings.currency) : '—'}</td>
                      <td className="num">{r.credit > 0 ? formatMoney(r.credit, settings.currency) : '—'}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{formatMoney(r.balance, settings.currency)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Modal>
      )}
    </>
  )
}
