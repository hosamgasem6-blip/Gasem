import { useMemo, useState } from 'react'
import { BookOpen, Plus, Printer, Trash2 } from 'lucide-react'
import { Modal } from '../components/ui'
import { db } from '../db/database'
import {
  computeAccountBalanceMap,
  computeAccountLedger,
  validateJournalLines,
} from '../services/accountingEngine'
import { createManualJournalEntry } from '../services/transactions'
import type {
  Account,
  AccountType,
  CompanySettings,
  JournalEntry,
} from '../types/models'
import { ACCOUNT_TYPE_LABELS, JOURNAL_SOURCE_LABELS } from '../types/models'
import { formatDateAr, formatMoney, todayISO } from '../utils/format'

interface DraftJeLine {
  accountCode: string
  debit: string
  credit: string
  memo: string
}

export function AccountingPage({
  settings,
  accounts,
  journalEntries,
  notify,
}: {
  settings: CompanySettings
  accounts: Account[]
  journalEntries: JournalEntry[]
  notify: (msg: string, type?: 'success' | 'error') => void
}) {
  const [tab, setTab] = useState<'journal' | 'coa' | 'ledger'>('journal')
  const [showNewJe, setShowNewJe] = useState(false)
  const [showNewAcc, setShowNewAcc] = useState(false)

  // Ledger selection
  const postableAccounts = useMemo(() => accounts.filter((a) => a.isPostable), [accounts])
  const [selectedAccCode, setSelectedAccCode] = useState(postableAccounts[0]?.code ?? '1110')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  // Manual JE form
  const [jeDate, setJeDate] = useState(todayISO())
  const [jeDesc, setJeDesc] = useState('')
  const [jeRef, setJeRef] = useState('')
  const [jeLines, setJeLines] = useState<DraftJeLine[]>([
    { accountCode: '1110', debit: '', credit: '', memo: '' },
    { accountCode: '3110', debit: '', credit: '', memo: '' },
  ])

  // New Account form
  const [accCode, setAccCode] = useState('')
  const [accNameAr, setAccNameAr] = useState('')
  const [accNameEn, setAccNameEn] = useState('')
  const [accType, setAccType] = useState<AccountType>('expense')

  const balanceMap = useMemo(
    () => computeAccountBalanceMap(accounts, journalEntries),
    [accounts, journalEntries],
  )

  const sortedEntries = useMemo(
    () => [...journalEntries].sort((a, b) => b.date.localeCompare(a.date) || (b.id ?? 0) - (a.id ?? 0)),
    [journalEntries],
  )

  const jeCheck = useMemo(
    () =>
      validateJournalLines(
        jeLines.map((l) => ({
          accountCode: l.accountCode,
          accountName: '',
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
        })),
      ),
    [jeLines],
  )

  const selectedAccount = accounts.find((a) => a.code === selectedAccCode)
  const ledger = useMemo(() => {
    if (!selectedAccount) return null
    return computeAccountLedger(selectedAccount, journalEntries, fromDate || undefined, toDate || undefined)
  }, [selectedAccount, journalEntries, fromDate, toDate])

  const handleSaveJe = async () => {
    if (!jeCheck.valid) {
      notify(jeCheck.error ?? 'القيد غير متوازن.', 'error')
      return
    }
    try {
      await createManualJournalEntry({
        date: jeDate,
        description: jeDesc,
        sourceRef: jeRef,
        lines: jeLines.map((l) => ({
          accountCode: l.accountCode,
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
          memo: l.memo.trim() || undefined,
        })),
      })
      setShowNewJe(false)
      setJeDesc('')
      setJeRef('')
      setJeLines([
        { accountCode: '1110', debit: '', credit: '', memo: '' },
        { accountCode: '3110', debit: '', credit: '', memo: '' },
      ])
      notify('تم حفظ وترحيل القيد اليومي المتوازن.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر حفظ القيد.', 'error')
    }
  }

  const handleSaveAccount = async () => {
    if (!accCode.trim() || !accNameAr.trim()) {
      notify('أدخل رقم الحساب واسمه بالعربية.', 'error')
      return
    }
    try {
      const normalBalance = accType === 'asset' || accType === 'expense' ? 'debit' : 'credit'
      await db.accounts.add({
        code: accCode.trim(),
        nameAr: accNameAr.trim(),
        nameEn: accNameEn.trim() || undefined,
        type: accType,
        isSystem: false,
        isPostable: true,
        normalBalance,
      })
      setShowNewAcc(false)
      setAccCode('')
      setAccNameAr('')
      setAccNameEn('')
      notify('تمت إضافة الحساب إلى دليل الحسابات.')
    } catch {
      notify('رقم الحساب مستخدم بالفعل.', 'error')
    }
  }

  return (
    <>
      <div className="toolbar no-print">
        <div className="tabs">
          <button type="button" className={`tab-btn ${tab === 'journal' ? 'active' : ''}`} onClick={() => setTab('journal')}>
            دفتر اليومية ({journalEntries.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'coa' ? 'active' : ''}`} onClick={() => setTab('coa')}>
            دليل الحسابات ({accounts.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'ledger' ? 'active' : ''}`} onClick={() => setTab('ledger')}>
            دفتر الأستاذ
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {tab === 'journal' && (
            <button type="button" className="btn btn-primary" onClick={() => setShowNewJe(true)}>
              <Plus size={15} /> قيد يومي يدوي
            </button>
          )}
          {tab === 'coa' && (
            <button type="button" className="btn btn-primary" onClick={() => setShowNewAcc(true)}>
              <Plus size={15} /> إضافة حساب
            </button>
          )}
          {tab === 'ledger' && (
            <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
              <Printer size={15} /> طباعة
            </button>
          )}
        </div>
      </div>

      {tab === 'journal' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {sortedEntries.map((entry) => (
            <div key={entry.id} className="card">
              <div className="card-header" style={{ background: 'var(--bg-surface-muted)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <strong className="num" style={{ color: 'var(--brand-text)' }}>{entry.entryNumber}</strong>
                  <span className="badge badge-neutral">{JOURNAL_SOURCE_LABELS[entry.sourceType]}</span>
                  <span className="num" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    {formatDateAr(entry.date)}
                  </span>
                  <span dir="auto" style={{ fontWeight: 600 }}>{entry.description}</span>
                </div>
                <span className="badge badge-success num">
                  متوازن: {formatMoney(entry.totalDebit, settings.currency)}
                </span>
              </div>
              <div className="card-body-flush">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: 110 }}>رمز الحساب</th>
                      <th>اسم الحساب</th>
                      <th style={{ width: 150 }}>مدين</th>
                      <th style={{ width: 150 }}>دائن</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entry.lines.map((l, idx) => (
                      <tr key={idx}>
                        <td className="num">{l.accountCode}</td>
                        <td>
                          {l.accountName}
                          {l.memo && (
                            <span dir="auto" style={{ color: 'var(--text-muted)', marginRight: 8, fontSize: 12 }}>
                              ({l.memo})
                            </span>
                          )}
                        </td>
                        <td className="num">{l.debit > 0 ? formatMoney(l.debit, settings.currency) : '—'}</td>
                        <td className="num">{l.credit > 0 ? formatMoney(l.credit, settings.currency) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'coa' && (
        <div className="card">
          <div className="card-body-flush">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>الرمز</th>
                    <th>اسم الحساب</th>
                    <th>الاسم الإنجليزي</th>
                    <th>النوع</th>
                    <th>الطبيعة</th>
                    <th>الرصيد الحالي</th>
                  </tr>
                </thead>
                <tbody>
                  {[...accounts]
                    .sort((a, b) => a.code.localeCompare(b.code))
                    .map((acc) => {
                      const bal = balanceMap.get(acc.code) ?? 0
                      return (
                        <tr key={acc.code} style={{ background: acc.isPostable ? undefined : 'var(--bg-surface-muted)' }}>
                          <td className="num" style={{ fontWeight: acc.isPostable ? 500 : 700 }}>{acc.code}</td>
                          <td style={{ fontWeight: acc.isPostable ? 500 : 700, paddingRight: acc.isPostable ? 28 : 14 }}>
                            {acc.nameAr}
                          </td>
                          <td className="ltr-text" style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>
                            {acc.nameEn || '—'}
                          </td>
                          <td><span className="badge badge-neutral">{ACCOUNT_TYPE_LABELS[acc.type]}</span></td>
                          <td>{acc.normalBalance === 'debit' ? 'مدين' : 'دائن'}</td>
                          <td className="num" style={{ fontWeight: acc.isPostable ? 700 : 400 }}>
                            {acc.isPostable ? formatMoney(bal, settings.currency) : '—'}
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'ledger' && (
        <div className="card">
          <div className="card-header no-print">
            <div className="filters-group">
              <select
                className="select"
                style={{ minWidth: 260, width: 'auto' }}
                value={selectedAccCode}
                onChange={(e) => setSelectedAccCode(e.target.value)}
              >
                {postableAccounts.map((a) => (
                  <option key={a.code} value={a.code}>{a.code} — {a.nameAr}</option>
                ))}
              </select>
              <input type="date" className="input" style={{ width: 'auto' }} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
              <span style={{ color: 'var(--text-muted)' }}>إلى</span>
              <input type="date" className="input" style={{ width: 'auto' }} value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </div>
          </div>
          {ledger && selectedAccount && (
            <div className="card-body-flush">
              <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <BookOpen size={17} color="#0F6E5C" />
                  <strong>{selectedAccount.code} — {selectedAccount.nameAr}</strong>
                </div>
                <div style={{ display: 'flex', gap: 16 }}>
                  <span>رصيد أول المدة: <strong className="num">{formatMoney(ledger.openingBalance, settings.currency)}</strong></span>
                  <span>الرصيد الختامي: <strong className="num" style={{ color: 'var(--brand-text)' }}>{formatMoney(ledger.closingBalance, settings.currency)}</strong></span>
                </div>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>التاريخ</th>
                      <th>رقم القيد</th>
                      <th>البيان</th>
                      <th>مدين</th>
                      <th>دائن</th>
                      <th>الرصيد</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.transactions.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
                          لا توجد حركات خلال الفترة المحددة.
                        </td>
                      </tr>
                    ) : (
                      ledger.transactions.map((t, i) => (
                        <tr key={i}>
                          <td className="num">{formatDateAr(t.date)}</td>
                          <td className="num" style={{ fontWeight: 600 }}>{t.entryNumber}</td>
                          <td dir="auto">{t.description}</td>
                          <td className="num">{t.debit > 0 ? formatMoney(t.debit, settings.currency) : '—'}</td>
                          <td className="num">{t.credit > 0 ? formatMoney(t.credit, settings.currency) : '—'}</td>
                          <td className="num" style={{ fontWeight: 700 }}>{formatMoney(t.runningBalance, settings.currency)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {showNewJe && (
        <Modal
          title="إنشاء قيد يومي يدوي (القيد المزدوج)"
          onClose={() => setShowNewJe(false)}
          wide
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setShowNewJe(false)}>إلغاء</button>
              <button type="button" className="btn btn-primary" disabled={!jeCheck.valid} onClick={handleSaveJe}>
                ترحيل القيد
              </button>
            </>
          }
        >
          <div className="form-grid-3">
            <div className="field">
              <label>التاريخ</label>
              <input type="date" className="input" value={jeDate} onChange={(e) => setJeDate(e.target.value)} />
            </div>
            <div className="field">
              <label>رقم مرجعي (اختياري)</label>
              <input className="input ltr-text" value={jeRef} onChange={(e) => setJeRef(e.target.value)} />
            </div>
            <div className="field">
              <label>حالة التوازن</label>
              <div className={`badge ${jeCheck.valid ? 'badge-success' : 'badge-danger'}`} style={{ width: 'fit-content', marginTop: 6 }}>
                {jeCheck.valid ? `متوازن (${jeCheck.totalDebit.toFixed(2)})` : `الفرق: ${Math.abs(jeCheck.totalDebit - jeCheck.totalCredit).toFixed(2)}`}
              </div>
            </div>
            <div className="field full">
              <label>البيان *</label>
              <input dir="auto" className="input" value={jeDesc} onChange={(e) => setJeDesc(e.target.value)} placeholder="مثال: إثبات زيادة رأس المال أو قيد تسوية..." />
            </div>
          </div>

          <div className="line-items-box">
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <strong>أطراف القيد</strong>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setJeLines((p) => [...p, { accountCode: '1110', debit: '', credit: '', memo: '' }])}
              >
                <Plus size={14} /> سطر جديد
              </button>
            </div>
            {jeLines.map((l, idx) => (
              <div key={idx} style={{ display: 'grid', gridTemplateColumns: '2fr 120px 120px 1.2fr 36px', gap: 8 }}>
                <select
                  className="select"
                  value={l.accountCode}
                  onChange={(e) => setJeLines((p) => p.map((x, i) => (i === idx ? { ...x, accountCode: e.target.value } : x)))}
                >
                  {postableAccounts.map((a) => (
                    <option key={a.code} value={a.code}>{a.code} — {a.nameAr}</option>
                  ))}
                </select>
                <input
                  type="number"
                  className="input"
                  placeholder="مدين"
                  value={l.debit}
                  onChange={(e) => setJeLines((p) => p.map((x, i) => (i === idx ? { ...x, debit: e.target.value, credit: e.target.value ? '0' : x.credit } : x)))}
                />
                <input
                  type="number"
                  className="input"
                  placeholder="دائن"
                  value={l.credit}
                  onChange={(e) => setJeLines((p) => p.map((x, i) => (i === idx ? { ...x, credit: e.target.value, debit: e.target.value ? '0' : x.debit } : x)))}
                />
                <input
                  dir="auto"
                  className="input"
                  placeholder="ملاحظة"
                  value={l.memo}
                  onChange={(e) => setJeLines((p) => p.map((x, i) => (i === idx ? { ...x, memo: e.target.value } : x)))}
                />
                <button
                  type="button"
                  className="icon-btn danger"
                  disabled={jeLines.length <= 2}
                  onClick={() => setJeLines((p) => p.filter((_, i) => i !== idx))}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {showNewAcc && (
        <Modal
          title="إضافة حساب جديد لدليل الحسابات"
          onClose={() => setShowNewAcc(false)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setShowNewAcc(false)}>إلغاء</button>
              <button type="button" className="btn btn-primary" onClick={handleSaveAccount}>حفظ الحساب</button>
            </>
          }
        >
          <div className="form-grid">
            <div className="field">
              <label>رمز الحساب *</label>
              <input className="input ltr-text" value={accCode} onChange={(e) => setAccCode(e.target.value)} placeholder="5160" />
            </div>
            <div className="field">
              <label>نوع الحساب</label>
              <select className="select" value={accType} onChange={(e) => setAccType(e.target.value as AccountType)}>
                {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div className="field full">
              <label>اسم الحساب بالعربية *</label>
              <input className="input" value={accNameAr} onChange={(e) => setAccNameAr(e.target.value)} placeholder="مثال: مصروفات تأمين الشاحنات" />
            </div>
            <div className="field full">
              <label>الاسم بالإنجليزية (اختياري)</label>
              <input className="input ltr-text" value={accNameEn} onChange={(e) => setAccNameEn(e.target.value)} placeholder="Truck Insurance Expense" />
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
