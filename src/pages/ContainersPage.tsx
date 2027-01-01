import { useMemo, useState } from 'react'
import {
  Container as ContainerIcon,
  Edit3,
  LayoutGrid,
  List,
  Plus,
  Ruler,
  Search,
  Trash2,
} from 'lucide-react'
import { ContainerStatusBadge, EmptyState, Modal } from '../components/ui'
import { db } from '../db/database'
import type { CompanySettings, Container, ContainerSize, ContainerStatus } from '../types/models'
import { CONTAINER_STATUS_LABELS } from '../types/models'
import { formatDateAr, formatMoney, todayISO } from '../utils/format'

export function ContainersPage({
  settings,
  containers,
  sizes,
  notify,
}: {
  settings: CompanySettings
  containers: Container[]
  sizes: ContainerSize[]
  notify: (msg: string, type?: 'success' | 'error') => void
}) {
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [sizeFilter, setSizeFilter] = useState<string>('all')
  const [editing, setEditing] = useState<Container | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [showSizes, setShowSizes] = useState(false)

  const [code, setCode] = useState('')
  const [sizeCode, setSizeCode] = useState(settings.defaultContainerSizeCode || '20Y')
  const [status, setStatus] = useState<ContainerStatus>('available')
  const [purchaseDate, setPurchaseDate] = useState(todayISO())
  const [purchaseCost, setPurchaseCost] = useState('7500')
  const [notes, setNotes] = useState('')

  // New size form
  const [newSizeCode, setNewSizeCode] = useState('')
  const [newSizeLabel, setNewSizeLabel] = useState('')
  const [newSizeYards, setNewSizeYards] = useState('')
  const [newSizePrice, setNewSizePrice] = useState('')
  const [newSizeExtra, setNewSizeExtra] = useState('')

  const activeSizes = useMemo(() => sizes.filter((s) => s.isActive), [sizes])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return containers
      .filter((c) => (statusFilter === 'all' ? true : c.status === statusFilter))
      .filter((c) => (sizeFilter === 'all' ? true : c.sizeCode === sizeFilter))
      .filter((c) => {
        if (!q) return true
        return (
          c.code.toLowerCase().includes(q) ||
          (c.currentSite ?? '').toLowerCase().includes(q) ||
          (c.currentCustomerName ?? '').toLowerCase().includes(q) ||
          (c.notes ?? '').toLowerCase().includes(q)
        )
      })
      .sort((a, b) => a.code.localeCompare(b.code))
  }, [containers, search, statusFilter, sizeFilter])

  const stats = useMemo(
    () => ({
      total: containers.length,
      available: containers.filter((c) => c.status === 'available').length,
      rented: containers.filter((c) => c.status === 'rented').length,
      maintenance: containers.filter((c) => c.status === 'maintenance').length,
    }),
    [containers],
  )

  const openAddModal = () => {
    const nextNum = String(containers.length + 1).padStart(3, '0')
    setCode(`C20-${nextNum}`)
    setSizeCode(activeSizes[0]?.code ?? '20Y')
    setStatus('available')
    setPurchaseDate(todayISO())
    setPurchaseCost('7500')
    setNotes('')
    setEditing(null)
    setShowAdd(true)
  }

  const openEditModal = (c: Container) => {
    setCode(c.code)
    setSizeCode(c.sizeCode)
    setStatus(c.status)
    setPurchaseDate(c.purchaseDate ?? todayISO())
    setPurchaseCost(String(c.purchaseCost ?? ''))
    setNotes(c.notes ?? '')
    setEditing(c)
    setShowAdd(true)
  }

  const handleSaveContainer = async () => {
    const trimmed = code.trim().toUpperCase()
    if (!trimmed) {
      notify('أدخل رقم / كود الحاوية.', 'error')
      return
    }
    const sizeObj = sizes.find((s) => s.code === sizeCode)
    try {
      if (editing?.id) {
        await db.containers.update(editing.id, {
          code: trimmed,
          sizeCode,
          sizeLabel: sizeObj?.labelAr ?? sizeCode,
          status: editing.status === 'rented' && status !== 'rented' ? editing.status : status,
          purchaseDate: purchaseDate || undefined,
          purchaseCost: purchaseCost ? Number(purchaseCost) : undefined,
          notes: notes.trim() || undefined,
        })
        notify('تم تحديث بيانات الحاوية بنجاح.')
      } else {
        await db.containers.add({
          code: trimmed,
          sizeCode,
          sizeLabel: sizeObj?.labelAr ?? sizeCode,
          status,
          purchaseDate: purchaseDate || undefined,
          purchaseCost: purchaseCost ? Number(purchaseCost) : undefined,
          notes: notes.trim() || undefined,
          createdAt: new Date().toISOString(),
        })
        notify(`تمت إضافة الحاوية ${trimmed} إلى الأسطول.`)
      }
      setShowAdd(false)
    } catch {
      notify('كود الحاوية مستخدم بالفعل أو حدث خطأ أثناء الحفظ.', 'error')
    }
  }

  const handleDeleteContainer = async (c: Container) => {
    if (c.status === 'rented') {
      notify('لا يمكن حذف حاوية مؤجرة حالياً. قم بإغلاق عقد التأجير أولاً.', 'error')
      return
    }
    if (!c.id) return
    await db.containers.delete(c.id)
    notify(`تم حذف الحاوية ${c.code}.`)
  }

  const toggleSizeActive = async (s: ContainerSize) => {
    if (!s.id) return
    await db.containerSizes.update(s.id, { isActive: !s.isActive })
    notify(s.isActive ? `تم إيقاف المقاس ${s.labelAr}` : `تم تفعيل المقاس ${s.labelAr}`)
  }

  const handleAddSize = async () => {
    const sc = newSizeCode.trim().toUpperCase()
    const sl = newSizeLabel.trim()
    if (!sc || !sl) {
      notify('أدخل كود المقاس واسمه.', 'error')
      return
    }
    try {
      await db.containerSizes.add({
        code: sc,
        labelAr: sl,
        cubicYards: Number(newSizeYards) || 0,
        defaultPrice: Number(newSizePrice) || 750,
        extraTripPrice: Number(newSizeExtra) || 350,
        isActive: true,
      })
      setNewSizeCode('')
      setNewSizeLabel('')
      setNewSizeYards('')
      setNewSizePrice('')
      setNewSizeExtra('')
      notify(`تمت إضافة مقاس ${sl}.`)
    } catch {
      notify('كود المقاس موجود بالفعل.', 'error')
    }
  }

  return (
    <>
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">إجمالي الحاويات</span>
          <div className="kpi-value num">{stats.total}</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">متاحة في الساحة</span>
          <div className="kpi-value num" style={{ color: 'var(--success)' }}>{stats.available}</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">مؤجرة بالمواقع</span>
          <div className="kpi-value num" style={{ color: 'var(--amber-text)' }}>{stats.rented}</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">في الصيانة</span>
          <div className="kpi-value num" style={{ color: 'var(--danger)' }}>{stats.maintenance}</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="filters-group">
            <div className="search-box">
              <Search size={16} />
              <input
                className="input"
                placeholder="بحث برقم الحاوية، الموقع، أو العميل..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="select"
              style={{ width: 'auto', minWidth: 140 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">كل الحالات</option>
              {Object.entries(CONTAINER_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <select
              className="select"
              style={{ width: 'auto', minWidth: 130 }}
              value={sizeFilter}
              onChange={(e) => setSizeFilter(e.target.value)}
            >
              <option value="all">كل المقاسات</option>
              {sizes.map((s) => (
                <option key={s.code} value={s.code}>{s.labelAr}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowSizes(true)}>
              <Ruler size={16} />
              إدارة المقاسات
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setViewMode(viewMode === 'grid' ? 'table' : 'grid')}>
              {viewMode === 'grid' ? <List size={16} /> : <LayoutGrid size={16} />}
              {viewMode === 'grid' ? 'جدول' : 'بطاقات'}
            </button>
            <button type="button" className="btn btn-primary" onClick={openAddModal}>
              <Plus size={16} />
              إضافة حاوية
            </button>
          </div>
        </div>

        <div className={viewMode === 'grid' ? 'card-body' : 'card-body-flush'}>
          {filtered.length === 0 ? (
            <EmptyState
              icon={<ContainerIcon size={24} />}
              title="لا توجد حاويات مطابقة"
              description="أضف حاويات 20 ياردة أو غيّر خيارات البحث لعرض الأسطول."
              action={
                <button type="button" className="btn btn-primary" onClick={openAddModal}>
                  <Plus size={15} /> إضافة أول حاوية
                </button>
              }
            />
          ) : viewMode === 'grid' ? (
            <div className="container-grid">
              {filtered.map((c) => (
                <div key={c.id} className="container-tile">
                  <div className="container-tile-header">
                    <span className="container-code num">{c.code}</span>
                    <ContainerStatusBadge status={c.status} />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="badge badge-brand">{c.sizeLabel}</span>
                    {c.purchaseCost ? (
                      <span className="num" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {formatMoney(c.purchaseCost, settings.currency)}
                      </span>
                    ) : null}
                  </div>
                  {c.status === 'rented' && (
                    <div style={{ fontSize: 12.5, background: 'var(--amber-soft)', padding: '8px 10px', borderRadius: 7 }}>
                      <div dir="auto" style={{ fontWeight: 600, color: 'var(--amber-text)' }}>
                        {c.currentCustomerName}
                      </div>
                      <div dir="auto" style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
                        {c.currentSite}
                      </div>
                    </div>
                  )}
                  {c.notes && (
                    <div dir="auto" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {c.notes}
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 'auto', paddingTop: 4 }}>
                    <button type="button" className="icon-btn" onClick={() => openEditModal(c)} title="تعديل">
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={() => handleDeleteContainer(c)}
                      title="حذف"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>رقم الحاوية</th>
                    <th>المقاس</th>
                    <th>الحالة</th>
                    <th>العميل الحالي</th>
                    <th>الموقع</th>
                    <th>تاريخ الشراء</th>
                    <th>ملاحظات</th>
                    <th>إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((c) => (
                    <tr key={c.id}>
                      <td className="num" style={{ fontWeight: 700 }}>{c.code}</td>
                      <td><span className="badge badge-brand">{c.sizeLabel}</span></td>
                      <td><ContainerStatusBadge status={c.status} /></td>
                      <td dir="auto">{c.currentCustomerName || '—'}</td>
                      <td dir="auto">{c.currentSite || 'الساحة'}</td>
                      <td className="num">{formatDateAr(c.purchaseDate)}</td>
                      <td dir="auto" style={{ maxWidth: 220, color: 'var(--text-muted)' }}>{c.notes || '—'}</td>
                      <td>
                        <div className="row-actions">
                          <button type="button" className="icon-btn" onClick={() => openEditModal(c)}>
                            <Edit3 size={15} />
                          </button>
                          <button type="button" className="icon-btn danger" onClick={() => handleDeleteContainer(c)}>
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {showAdd && (
        <Modal
          title={editing ? `تعديل الحاوية ${editing.code}` : 'إضافة حاوية جديدة للأسطول'}
          onClose={() => setShowAdd(false)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setShowAdd(false)}>
                إلغاء
              </button>
              <button type="button" className="btn btn-primary" onClick={handleSaveContainer}>
                حفظ الحاوية
              </button>
            </>
          }
        >
          <div className="form-grid">
            <div className="field">
              <label>رقم / كود الحاوية *</label>
              <input
                className="input ltr-text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="C20-011"
              />
            </div>
            <div className="field">
              <label>مقاس الحاوية *</label>
              <select className="select" value={sizeCode} onChange={(e) => setSizeCode(e.target.value)}>
                {sizes.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.labelAr} ({s.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>الحالة التشغيلية</label>
              <select
                className="select"
                value={status}
                onChange={(e) => setStatus(e.target.value as ContainerStatus)}
                disabled={editing?.status === 'rented'}
              >
                <option value="available">متاحة</option>
                {editing?.status === 'rented' && <option value="rented">مؤجرة (عبر عقد نشط)</option>}
                <option value="maintenance">صيانة</option>
                <option value="retired">خارج الخدمة</option>
              </select>
            </div>
            <div className="field">
              <label>تاريخ الشراء</label>
              <input type="date" className="input" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
            </div>
            <div className="field">
              <label>تكلفة الشراء ({settings.currency})</label>
              <input type="number" className="input" value={purchaseCost} onChange={(e) => setPurchaseCost(e.target.value)} />
            </div>
            <div className="field full">
              <label>ملاحظات (عربي / English)</label>
              <textarea
                dir="auto"
                className="textarea"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثال: باب خلفي مزدوج، دهان جديد..."
              />
            </div>
          </div>
        </Modal>
      )}

      {showSizes && (
        <Modal
          title="إدارة مقاسات الحاويات والأسعار الافتراضية"
          onClose={() => setShowSizes(false)}
          wide
          footer={
            <button type="button" className="btn btn-primary" onClick={() => setShowSizes(false)}>
              تم
            </button>
          }
        >
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            النظام مهيأ حالياً للعمل على مقاس <strong>20 ياردة</strong>، ويمكنك تفعيل المقاسات الأخرى (12 / 14 / 30 ياردة) أو إضافة مقاسات جديدة متى احتجت ذلك.
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>الكود</th>
                  <th>المقاس</th>
                  <th>السعر الافتراضي</th>
                  <th>سعر الرحلة الإضافية</th>
                  <th>الحالة</th>
                  <th>إجراء</th>
                </tr>
              </thead>
              <tbody>
                {sizes.map((s) => (
                  <tr key={s.id}>
                    <td className="num" style={{ fontWeight: 700 }}>{s.code}</td>
                    <td>{s.labelAr}</td>
                    <td className="num">{formatMoney(s.defaultPrice, settings.currency)}</td>
                    <td className="num">{formatMoney(s.extraTripPrice, settings.currency)}</td>
                    <td>
                      <span className={`badge ${s.isActive ? 'badge-success' : 'badge-neutral'}`}>
                        {s.isActive ? 'مفعّل' : 'متوقف'}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => toggleSizeActive(s)}
                      >
                        {s.isActive ? 'إيقاف' : 'تفعيل'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="line-items-box">
            <div style={{ fontWeight: 700, fontSize: 13.5 }}>إضافة مقاس جديد</div>
            <div className="form-grid-3">
              <input className="input ltr-text" placeholder="Code e.g. 40Y" value={newSizeCode} onChange={(e) => setNewSizeCode(e.target.value)} />
              <input className="input" placeholder="الاسم بالعربية (مثال: 40 ياردة)" value={newSizeLabel} onChange={(e) => setNewSizeLabel(e.target.value)} />
              <input type="number" className="input" placeholder="الحجم بالياردة" value={newSizeYards} onChange={(e) => setNewSizeYards(e.target.value)} />
              <input type="number" className="input" placeholder="سعر التأجير الافتراضي" value={newSizePrice} onChange={(e) => setNewSizePrice(e.target.value)} />
              <input type="number" className="input" placeholder="سعر الرحلة الإضافية" value={newSizeExtra} onChange={(e) => setNewSizeExtra(e.target.value)} />
              <button type="button" className="btn btn-primary" onClick={handleAddSize}>
                <Plus size={15} /> إضافة مقاس
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
