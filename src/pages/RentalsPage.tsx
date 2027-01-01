import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  Search,
  Truck,
  XCircle,
} from 'lucide-react'
import { EmptyState, Modal, RentalStatusBadge } from '../components/ui'
import { db } from '../db/database'
import {
  cancelRentalOrder,
  completeRentalOrder,
  createRentalOrder,
} from '../services/transactions'
import type {
  CompanySettings,
  Container,
  ContainerSize,
  Customer,
  RentalOrder,
} from '../types/models'
import { RENTAL_STATUS_LABELS } from '../types/models'
import { addDaysISO, formatDateAr, formatMoney, todayISO } from '../utils/format'

export function RentalsPage({
  settings,
  rentals,
  containers,
  sizes,
  customers,
  onCreateInvoiceFromRental,
  notify,
}: {
  settings: CompanySettings
  rentals: RentalOrder[]
  containers: Container[]
  sizes: ContainerSize[]
  customers: Customer[]
  onCreateInvoiceFromRental: (rental: RentalOrder) => void
  notify: (msg: string, type?: 'success' | 'error') => void
}) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showNew, setShowNew] = useState(false)

  const [customerId, setCustomerId] = useState('')
  const [containerId, setContainerId] = useState('')
  const [siteLocation, setSiteLocation] = useState('')
  const [driverName, setDriverName] = useState('')
  const [vehiclePlate, setVehiclePlate] = useState('')
  const [deliveryDate, setDeliveryDate] = useState(todayISO())
  const [expectedPickupDate, setExpectedPickupDate] = useState(
    addDaysISO(todayISO(), settings.defaultRentalDays || 7),
  )
  const [basePrice, setBasePrice] = useState(String(settings.defaultRentalPrice || 750))
  const [extraTripPrice, setExtraTripPrice] = useState(String(settings.defaultDumpTripPrice || 350))
  const [notes, setNotes] = useState('')

  const availableContainers = useMemo(
    () => containers.filter((c) => c.status === 'available').sort((a, b) => a.code.localeCompare(b.code)),
    [containers],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return [...rentals]
      .filter((r) => (statusFilter === 'all' ? true : r.status === statusFilter))
      .filter((r) => {
        if (!q) return true
        return (
          r.orderNumber.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          r.containerCode.toLowerCase().includes(q) ||
          r.siteLocation.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => b.deliveryDate.localeCompare(a.deliveryDate) || (b.id ?? 0) - (a.id ?? 0))
  }, [rentals, search, statusFilter])

  const openNewModal = () => {
    setCustomerId(customers[0]?.id ? String(customers[0].id) : '')
    const first = availableContainers[0]
    setContainerId(first?.id ? String(first.id) : '')
    const sizeObj = sizes.find((s) => s.code === first?.sizeCode)
    setBasePrice(String(sizeObj?.defaultPrice ?? settings.defaultRentalPrice ?? 750))
    setExtraTripPrice(String(sizeObj?.extraTripPrice ?? settings.defaultDumpTripPrice ?? 350))
    setSiteLocation('')
    setDriverName('')
    setVehiclePlate('')
    const t = todayISO()
    setDeliveryDate(t)
    setExpectedPickupDate(addDaysISO(t, settings.defaultRentalDays || 7))
    setNotes('')
    setShowNew(true)
  }

  const handleContainerChange = (cid: string) => {
    setContainerId(cid)
    const c = containers.find((x) => String(x.id) === cid)
    const sz = sizes.find((s) => s.code === c?.sizeCode)
    if (sz) {
      setBasePrice(String(sz.defaultPrice))
      setExtraTripPrice(String(sz.extraTripPrice))
    }
  }

  const handleCreate = async () => {
    if (!customerId) {
      notify('اختر عميلاً أولاً (أو أضفه من صفحة العملاء والموردين).', 'error')
      return
    }
    if (!containerId) {
      notify('لا توجد حاوية متاحة للاختيار.', 'error')
      return
    }
    if (!siteLocation.trim()) {
      notify('أدخل موقع تنزيل الحاوية (الحي / المشروع).', 'error')
      return
    }
    try {
      await createRentalOrder({
        customerId: Number(customerId),
        containerId: Number(containerId),
        siteLocation,
        driverName,
        vehiclePlate,
        deliveryDate,
        expectedPickupDate,
        basePrice: Number(basePrice) || 0,
        extraTripPrice: Number(extraTripPrice) || 0,
        notes,
      })
      setShowNew(false)
      notify('تم إنشاء عقد التأجير وتحديث حالة الحاوية إلى "مؤجرة".')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر إنشاء العقد.', 'error')
    }
  }

  const handleAddExtraTrip = async (r: RentalOrder) => {
    if (!r.id) return
    await db.rentals.update(r.id, { extraTripsCount: r.extraTripsCount + 1 })
    notify(`تم تسجيل رحلة تفريغ إضافية على العقد ${r.orderNumber}.`)
  }

  const handleMarkPendingPickup = async (r: RentalOrder) => {
    if (!r.id) return
    await db.rentals.update(r.id, { status: 'pending_pickup' })
    notify(`تم تحويل العقد ${r.orderNumber} إلى "بانتظار الرفع".`)
  }

  const handleComplete = async (r: RentalOrder) => {
    if (!r.id) return
    try {
      await completeRentalOrder(r.id)
      notify(`تم إغلاق العقد ${r.orderNumber} وتحرير الحاوية ${r.containerCode}.`)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'حدث خطأ.', 'error')
    }
  }

  const handleCancel = async (r: RentalOrder) => {
    if (!r.id) return
    if (r.invoiceId) {
      notify('لا يمكن إلغاء عقد مرتبط بفاتورة مصدرة.', 'error')
      return
    }
    await cancelRentalOrder(r.id)
    notify(`تم إلغاء العقد ${r.orderNumber} وإرجاع الحاوية متاحة.`)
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
                placeholder="بحث برقم العقد، العميل، الحاوية، أو الموقع..."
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
              {Object.entries(RENTAL_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <button type="button" className="btn btn-primary" onClick={openNewModal}>
            <Plus size={16} />
            عقد تأجير جديد
          </button>
        </div>

        <div className="card-body-flush">
          {filtered.length === 0 ? (
            <EmptyState
              icon={<Truck size={24} />}
              title="لا توجد عقود تأجير"
              description="ابدأ بتسجيل عقد تأجير حاوية 20 ياردة لربطه بالموقع والعميل والفاتورة الضريبية."
              action={
                <button type="button" className="btn btn-primary" onClick={openNewModal}>
                  <Plus size={15} /> عقد تأجير جديد
                </button>
              }
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>رقم العقد</th>
                    <th>العميل والموقع</th>
                    <th>الحاوية</th>
                    <th>التنزيل / الرفع</th>
                    <th>القيمة (قبل الضريبة)</th>
                    <th>رحلات إضافية</th>
                    <th>الفاتورة</th>
                    <th>الحالة</th>
                    <th>إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => {
                    const estTotal = r.basePrice + r.extraTripsCount * r.extraTripPrice
                    return (
                      <tr key={r.id}>
                        <td className="num" style={{ fontWeight: 700 }}>{r.orderNumber}</td>
                        <td>
                          <div dir="auto" style={{ fontWeight: 600 }}>{r.customerName}</div>
                          <div dir="auto" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            {r.siteLocation}
                          </div>
                        </td>
                        <td>
                          <strong className="num">{r.containerCode}</strong>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{r.sizeLabel}</div>
                        </td>
                        <td>
                          <div className="num" style={{ fontSize: 12.5 }}>{formatDateAr(r.deliveryDate)}</div>
                          <div className="num" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            ← {formatDateAr(r.actualPickupDate ?? r.expectedPickupDate)}
                          </div>
                        </td>
                        <td className="num" style={{ fontWeight: 600 }}>
                          {formatMoney(estTotal, settings.currency)}
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span className="badge badge-neutral num">{r.extraTripsCount}</span>
                            {(r.status === 'active' || r.status === 'pending_pickup') && !r.invoiceId && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleAddExtraTrip(r)}
                                title="إضافة رحلة تفريغ إضافية"
                              >
                                + رحلة
                              </button>
                            )}
                          </div>
                        </td>
                        <td>
                          {r.invoiceNumber ? (
                            <span className="badge badge-success num">{r.invoiceNumber}</span>
                          ) : r.status !== 'cancelled' ? (
                            <button
                              type="button"
                              className="btn btn-amber btn-sm"
                              onClick={() => onCreateInvoiceFromRental(r)}
                            >
                              <FileText size={13} />
                              إصدار فاتورة
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td><RentalStatusBadge status={r.status} /></td>
                        <td>
                          <div className="row-actions">
                            {r.status === 'active' && (
                              <button
                                type="button"
                                className="icon-btn"
                                onClick={() => handleMarkPendingPickup(r)}
                                title="تحديد كبانتظار الرفع"
                              >
                                <Clock size={15} />
                              </button>
                            )}
                            {(r.status === 'active' || r.status === 'pending_pickup') && (
                              <button
                                type="button"
                                className="icon-btn"
                                onClick={() => handleComplete(r)}
                                title="تم رفع الحاوية وإغلاق العقد"
                              >
                                <CheckCircle2 size={15} color="#18794E" />
                              </button>
                            )}
                            {r.status === 'active' && !r.invoiceId && (
                              <button
                                type="button"
                                className="icon-btn danger"
                                onClick={() => handleCancel(r)}
                                title="إلغاء العقد"
                              >
                                <XCircle size={15} />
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

      {showNew && (
        <Modal
          title="إنشاء عقد تأجير حاوية"
          onClose={() => setShowNew(false)}
          wide
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setShowNew(false)}>
                إلغاء
              </button>
              <button type="button" className="btn btn-primary" onClick={handleCreate}>
                تأكيد وتنزيل الحاوية
              </button>
            </>
          }
        >
          {availableContainers.length === 0 && (
            <div className="alert alert-warning">
              لا توجد حاويات متاحة حالياً في الساحة. أضف حاوية جديدة أو أغلق أحد العقود النشطة.
            </div>
          )}
          <div className="form-grid">
            <div className="field">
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
              <label>الحاوية المتاحة *</label>
              <select
                className="select"
                value={containerId}
                onChange={(e) => handleContainerChange(e.target.value)}
              >
                <option value="">— اختر حاوية متاحة —</option>
                {availableContainers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.sizeLabel}
                  </option>
                ))}
              </select>
            </div>
            <div className="field full">
              <label>موقع التنزيل (الحي / الشارع / رقم القطعة) *</label>
              <input
                dir="auto"
                className="input"
                value={siteLocation}
                onChange={(e) => setSiteLocation(e.target.value)}
                placeholder="مثال: حي النرجس - مخطط 311 - Villa 14"
              />
            </div>
            <div className="field">
              <label>تاريخ التنزيل</label>
              <input type="date" className="input" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
            </div>
            <div className="field">
              <label>تاريخ الرفع المتوقع</label>
              <input
                type="date"
                className="input"
                value={expectedPickupDate}
                onChange={(e) => setExpectedPickupDate(e.target.value)}
              />
            </div>
            <div className="field">
              <label>سعر التأجير الأساسي قبل الضريبة ({settings.currency})</label>
              <input type="number" className="input" value={basePrice} onChange={(e) => setBasePrice(e.target.value)} />
            </div>
            <div className="field">
              <label>سعر رحلة التفريغ الإضافية ({settings.currency})</label>
              <input
                type="number"
                className="input"
                value={extraTripPrice}
                onChange={(e) => setExtraTripPrice(e.target.value)}
              />
            </div>
            <div className="field">
              <label>اسم السائق (اختياري)</label>
              <input dir="auto" className="input" value={driverName} onChange={(e) => setDriverName(e.target.value)} />
            </div>
            <div className="field">
              <label>لوحة الشاحنة (اختياري)</label>
              <input dir="auto" className="input" value={vehiclePlate} onChange={(e) => setVehiclePlate(e.target.value)} />
            </div>
            <div className="field full">
              <label>ملاحظات (عربي / English)</label>
              <textarea
                dir="auto"
                className="textarea"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثال: أنقاض خرسانة وهدم / Concrete & Demolition Debris"
              />
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
