import { useRef, useState } from 'react'
import { Download, HardDrive, RotateCcw, Save, Upload, Wifi, WifiOff } from 'lucide-react'
import { db } from '../db/database'
import {
  exportFullBackup,
  resetToCleanCompanyStart,
  restoreFullBackup,
} from '../services/transactions'
import type { BackupPayload, CompanySettings } from '../types/models'
import { downloadJson, todayISO } from '../utils/format'

export function SettingsPage({
  settings,
  isOnline,
  canInstall,
  onInstall,
  notify,
}: {
  settings: CompanySettings
  isOnline: boolean
  canInstall: boolean
  onInstall: () => void
  notify: (msg: string, type?: 'success' | 'error') => void
}) {
  const [form, setForm] = useState<CompanySettings>(settings)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)

  const handleSave = async () => {
    await db.settings.put({
      ...form,
      id: 'default',
      vatRate: Number(form.vatRate),
      defaultRentalDays: Number(form.defaultRentalDays) || 7,
      defaultRentalPrice: Number(form.defaultRentalPrice) || 750,
      defaultDumpTripPrice: Number(form.defaultDumpTripPrice) || 350,
      updatedAt: new Date().toISOString(),
    })
    notify('تم حفظ إعدادات الشركة بنجاح.')
  }

  const handleBackup = async () => {
    const payload = await exportFullBackup()
    downloadJson(`gasem-backup-${todayISO()}.json`, payload)
    notify('تم تحميل النسخة الاحتياطية الكاملة بنجاح.')
  }

  const handleRestoreFile = async (file: File) => {
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as BackupPayload
      await restoreFullBackup(parsed)
      notify('تمت استعادة النسخة الاحتياطية بنجاح.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'فشل قراءة ملف النسخة الاحتياطية.', 'error')
    }
  }

  const handleCleanReset = async () => {
    await resetToCleanCompanyStart()
    setConfirmReset(false)
    notify('تم مسح البيانات التجريبية وتجهيز النظام للعمل الفعلي مع إبقاء دليل الحسابات والإعدادات.')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">بيانات المنشأة والفوترة الإلكترونية</h2>
          <button type="button" className="btn btn-primary" onClick={handleSave}>
            <Save size={15} /> حفظ الإعدادات
          </button>
        </div>
        <div className="card-body">
          <div className="form-grid">
            <div className="field">
              <label>اسم الشركة (بالعربية)</label>
              <input
                className="input"
                value={form.companyNameAr}
                onChange={(e) => setForm({ ...form, companyNameAr: e.target.value })}
              />
            </div>
            <div className="field">
              <label>اسم الشركة (بالإنجليزية - يظهر في الفاتورة)</label>
              <input
                className="input ltr-text"
                value={form.companyNameEn}
                onChange={(e) => setForm({ ...form, companyNameEn: e.target.value })}
              />
            </div>
            <div className="field">
              <label>الرقم الضريبي (15 رقم - VAT)</label>
              <input
                className="input ltr-text"
                value={form.taxNumber}
                onChange={(e) => setForm({ ...form, taxNumber: e.target.value })}
              />
            </div>
            <div className="field">
              <label>رقم السجل التجاري (CR)</label>
              <input
                className="input ltr-text"
                value={form.crNumber}
                onChange={(e) => setForm({ ...form, crNumber: e.target.value })}
              />
            </div>
            <div className="field">
              <label>رقم الهاتف</label>
              <input
                className="input ltr-text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="field">
              <label>البريد الإلكتروني</label>
              <input
                className="input ltr-text"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="field full">
              <label>العنوان</label>
              <input
                className="input"
                value={form.addressAr}
                onChange={(e) => setForm({ ...form, addressAr: e.target.value })}
              />
            </div>
            <div className="field">
              <label>نسبة ضريبة القيمة المضافة الافتراضية (%)</label>
              <input
                type="number"
                className="input"
                value={Math.round(form.vatRate * 100)}
                onChange={(e) => setForm({ ...form, vatRate: (Number(e.target.value) || 0) / 100 })}
              />
            </div>
            <div className="field">
              <label>السعر الافتراضي لحاوية 20 ياردة ({form.currency})</label>
              <input
                type="number"
                className="input"
                value={form.defaultRentalPrice}
                onChange={(e) => setForm({ ...form, defaultRentalPrice: Number(e.target.value) || 0 })}
              />
            </div>
            <div className="field">
              <label>سعر الرحلة الإضافية الافتراضي ({form.currency})</label>
              <input
                type="number"
                className="input"
                value={form.defaultDumpTripPrice}
                onChange={(e) => setForm({ ...form, defaultDumpTripPrice: Number(e.target.value) || 0 })}
              />
            </div>
            <div className="field">
              <label>مدة الإيجار الافتراضية (أيام)</label>
              <input
                type="number"
                className="input"
                value={form.defaultRentalDays}
                onChange={(e) => setForm({ ...form, defaultRentalDays: Number(e.target.value) || 7 })}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <HardDrive size={17} />
              النسخ الاحتياطي والعمل دون إنترنت
            </h2>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className={`alert ${isOnline ? 'alert-success' : 'alert-warning'}`}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {isOnline ? <Wifi size={16} /> : <WifiOff size={16} />}
                <span>
                  {isOnline
                    ? 'متصل بالإنترنت — التطبيق محفوظ محلياً ويعمل فوراً عند انقطاع الشبكة.'
                    : 'تعمل الآن دون إنترنت — جميع العمليات والقيود تُحفظ بأمان في جهازك.'}
                </span>
              </div>
            </div>

            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              يتم تخزين جميع بياناتك محلياً في قاعدة بيانات المتصفح (IndexedDB). ننصح بتحميل نسخة احتياطية JSON أسبوعياً أو نقلها لجهاز آخر بكل سهولة.
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary" onClick={handleBackup}>
                <Download size={15} /> تحميل نسخة احتياطية (JSON)
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => fileRef.current?.click()}>
                <Upload size={15} /> استعادة نسخة احتياطية
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleRestoreFile(file)
                  e.target.value = ''
                }}
              />
              {canInstall && (
                <button type="button" className="btn btn-amber" onClick={onInstall}>
                  تثبيت التطبيق على الجهاز
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <RotateCcw size={17} />
              البدء من الصفر (مسح البيانات التجريبية)
            </h2>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              بعد استعراض البرنامج، يمكنك مسح الفواتير والعقود والعملاء والحاويات التجريبية مع الإبقاء على <strong>دليل الحسابات وإعدادات شركتك ومقاسات الحاويات</strong> لتبدأ العمل الفعلي فوراً.
            </div>
            {!confirmReset ? (
              <button type="button" className="btn btn-danger" style={{ width: 'fit-content' }} onClick={() => setConfirmReset(true)}>
                مسح البيانات التجريبية والبدء الفعلي
              </button>
            ) : (
              <div className="alert alert-danger">
                <span>هل أنت متأكد؟ سيتم حذف جميع السجلات الحالية (خذ نسخة احتياطية أولاً إن أردت).</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmReset(false)}>إلغاء</button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={handleCleanReset}>نعم، امسح وابدأ نظيفاً</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
