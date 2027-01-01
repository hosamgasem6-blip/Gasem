import { useCallback, useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Banknote,
  BarChart3,
  BookOpen,
  Container as ContainerIcon,
  Download,
  FileText,
  LayoutDashboard,
  Menu,
  Receipt,
  Settings,
  Truck,
  Users,
  X,
} from 'lucide-react'
import { db } from './db/database'
import { DEFAULT_SETTINGS, initializeDatabase } from './db/seed'
import { AccountingPage } from './pages/AccountingPage'
import { ContainersPage } from './pages/ContainersPage'
import { DashboardPage } from './pages/DashboardPage'
import { ExpensesPage } from './pages/ExpensesPage'
import { InvoicesPage } from './pages/InvoicesPage'
import { PartiesPage } from './pages/PartiesPage'
import { RentalsPage } from './pages/RentalsPage'
import { ReportsPage } from './pages/ReportsPage'
import { SettingsPage } from './pages/SettingsPage'
import { VouchersPage } from './pages/VouchersPage'
import type { PageId, RentalOrder } from './types/models'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const PAGE_TITLES: Record<PageId, { title: string; subtitle: string }> = {
  dashboard: { title: 'لوحة التحكم', subtitle: 'ملخص الأداء المالي والتشغيلي لأسطول حاويات 20 ياردة' },
  containers: { title: 'أسطول الحاويات', subtitle: 'إدارة الحاويات والمقاسات وحالة التوفر والصيانة' },
  rentals: { title: 'عقود وطلبات التأجير', subtitle: 'تنزيل ورفع الحاويات ورحلات التفريغ الإضافية' },
  invoices: { title: 'فواتير المبيعات الضريبية', subtitle: 'ضريبة القيمة المضافة 15% ورمز QR (ZATCA Phase 1)' },
  expenses: { title: 'المشتريات والمصروفات', subtitle: 'الديزل، الصيانة، رسوم المكب، وقطع الغيار' },
  vouchers: { title: 'سندات القبض والصرف', subtitle: 'تحصيل العملاء وسداد الموردين مع ترحيل تلقائي' },
  parties: { title: 'العملاء والموردون', subtitle: 'الأرصدة الحالية وكشوفات الحساب القابلة للطباعة والتصدير' },
  accounting: { title: 'المحاسبة والقيود اليومية', subtitle: 'نظام القيد المزدوج، دليل الحسابات، ودفتر الأستاذ' },
  reports: { title: 'التقارير المالية', subtitle: 'ميزان المراجعة، قائمة الدخل، الميزانية، والإقرار الضريبي' },
  settings: { title: 'الإعدادات والنسخ الاحتياطي', subtitle: 'بيانات المنشأة، العمل دون إنترنت، وتصدير/استعادة البيانات' },
}

export default function App() {
  const [ready, setReady] = useState(false)
  const [page, setPage] = useState<PageId>('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [prefillRental, setPrefillRental] = useState<RentalOrder | null>(null)
  const [toasts, setToasts] = useState<Array<{ id: number; msg: string; type: 'success' | 'error' }>>([])

  const notify = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, msg, type }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3600)
  }, [])

  useEffect(() => {
    initializeDatabase()
      .then(() => setReady(true))
      .catch((err) => {
        console.error(err)
        notify('تعذر تهيئة قاعدة البيانات المحلية.', 'error')
      })
  }, [notify])

  useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      setInstallPrompt(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
    }
  }, [])

  const settings = useLiveQuery(() => db.settings.get('default'), [], DEFAULT_SETTINGS) ?? DEFAULT_SETTINGS
  const accounts = useLiveQuery(() => db.accounts.toArray(), [], []) ?? []
  const sizes = useLiveQuery(() => db.containerSizes.toArray(), [], []) ?? []
  const containers = useLiveQuery(() => db.containers.toArray(), [], []) ?? []
  const customers = useLiveQuery(() => db.customers.toArray(), [], []) ?? []
  const suppliers = useLiveQuery(() => db.suppliers.toArray(), [], []) ?? []
  const rentals = useLiveQuery(() => db.rentals.toArray(), [], []) ?? []
  const invoices = useLiveQuery(() => db.invoices.toArray(), [], []) ?? []
  const expenses = useLiveQuery(() => db.expenses.toArray(), [], []) ?? []
  const vouchers = useLiveQuery(() => db.vouchers.toArray(), [], []) ?? []
  const journalEntries = useLiveQuery(() => db.journalEntries.toArray(), [], []) ?? []

  const pendingPickupsCount = rentals.filter((r) => r.status === 'pending_pickup').length

  const go = (target: PageId) => {
    setPage(target)
    setSidebarOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleInstall = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    const choice = await installPrompt.userChoice
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null)
      notify('تم تثبيت التطبيق على جهازك بنجاح.')
    }
  }

  if (!ready) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--brand-text)', fontWeight: 700 }}>
        جاري تهيئة نظام قاسم المحاسبي المحلي...
      </div>
    )
  }

  const meta = PAGE_TITLES[page]

  const navGroups: Array<{
    label?: string
    items: Array<{ id: PageId; label: string; icon: typeof LayoutDashboard; badge?: number }>
  }> = [
    {
      items: [{ id: 'dashboard', label: 'لوحة التحكم', icon: LayoutDashboard }],
    },
    {
      label: 'التشغيل والحاويات',
      items: [
        { id: 'containers', label: 'أسطول الحاويات', icon: ContainerIcon },
        { id: 'rentals', label: 'عقود التأجير', icon: Truck, badge: pendingPickupsCount || undefined },
        { id: 'parties', label: 'العملاء والموردون', icon: Users },
      ],
    },
    {
      label: 'المالية والمحاسبة',
      items: [
        { id: 'invoices', label: 'فواتير المبيعات', icon: FileText },
        { id: 'expenses', label: 'المشتريات والمصروفات', icon: Receipt },
        { id: 'vouchers', label: 'سندات القبض والصرف', icon: Banknote },
        { id: 'accounting', label: 'المحاسبة والقيود', icon: BookOpen },
        { id: 'reports', label: 'التقارير المالية', icon: BarChart3 },
      ],
    },
    {
      label: 'النظام',
      items: [{ id: 'settings', label: 'الإعدادات والنسخ', icon: Settings }],
    },
  ]

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="sidebar-logo">
            <img src="./favicon.svg" alt="" width={28} height={28} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="sidebar-brand-title">قاسم للحاويات</div>
            <div className="sidebar-brand-sub">نظام محاسبي متكامل</div>
          </div>
          <button
            type="button"
            className="menu-btn"
            style={{ marginRight: 'auto', display: sidebarOpen ? 'inline-flex' : 'none', background: 'transparent', borderColor: 'rgba(255,255,255,0.2)', color: '#fff' }}
            onClick={() => setSidebarOpen(false)}
            aria-label="إغلاق القائمة"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navGroups.map((group, gi) => (
            <div key={gi}>
              {group.label && <div className="nav-group-label">{group.label}</div>}
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`nav-item ${page === item.id ? 'active' : ''}`}
                    onClick={() => go(item.id)}
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                    {item.badge ? <span className="nav-badge num">{item.badge}</span> : null}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="offline-pill">
            <span className={`status-dot ${isOnline ? '' : 'offline'}`} />
            <span>{isOnline ? 'متصل — يعمل أوفلاين أيضاً' : 'وضع عدم الاتصال (أوفلاين)'}</span>
          </div>
          {installPrompt && (
            <button type="button" className="btn btn-primary btn-sm" onClick={handleInstall}>
              <Download size={14} /> تثبيت التطبيق
            </button>
          )}
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-right">
            <button
              type="button"
              className="menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="فتح القائمة"
            >
              <Menu size={20} />
            </button>
            <div style={{ minWidth: 0 }}>
              <h1 className="topbar-title">{meta.title}</h1>
              <div className="topbar-subtitle hide-mobile">{meta.subtitle}</div>
            </div>
          </div>
          <div className="topbar-actions">
            <span className="badge badge-brand hide-mobile">المقاس الرئيسي: 20 ياردة</span>
            <span className="badge badge-neutral hide-mobile">{settings.companyNameAr}</span>
          </div>
        </header>

        <main className="page-content">
          {page === 'dashboard' && (
            <DashboardPage
              settings={settings}
              accounts={accounts}
              containers={containers}
              rentals={rentals}
              invoices={invoices}
              expenses={expenses}
              journalEntries={journalEntries}
              onNavigate={go}
            />
          )}
          {page === 'containers' && (
            <ContainersPage
              settings={settings}
              containers={containers}
              sizes={sizes}
              notify={notify}
            />
          )}
          {page === 'rentals' && (
            <RentalsPage
              settings={settings}
              rentals={rentals}
              containers={containers}
              sizes={sizes}
              customers={customers}
              onCreateInvoiceFromRental={(r) => {
                setPrefillRental(r)
                go('invoices')
              }}
              notify={notify}
            />
          )}
          {page === 'invoices' && (
            <InvoicesPage
              settings={settings}
              invoices={invoices}
              customers={customers}
              accounts={accounts}
              prefillRental={prefillRental}
              onClearPrefill={() => setPrefillRental(null)}
              notify={notify}
            />
          )}
          {page === 'expenses' && (
            <ExpensesPage
              settings={settings}
              expenses={expenses}
              suppliers={suppliers}
              accounts={accounts}
              notify={notify}
            />
          )}
          {page === 'vouchers' && (
            <VouchersPage
              settings={settings}
              vouchers={vouchers}
              customers={customers}
              suppliers={suppliers}
              accounts={accounts}
              notify={notify}
            />
          )}
          {page === 'parties' && (
            <PartiesPage
              settings={settings}
              customers={customers}
              suppliers={suppliers}
              invoices={invoices}
              expenses={expenses}
              vouchers={vouchers}
              notify={notify}
            />
          )}
          {page === 'accounting' && (
            <AccountingPage
              settings={settings}
              accounts={accounts}
              journalEntries={journalEntries}
              notify={notify}
            />
          )}
          {page === 'reports' && (
            <ReportsPage
              settings={settings}
              accounts={accounts}
              journalEntries={journalEntries}
              invoices={invoices}
              expenses={expenses}
              containers={containers}
              rentals={rentals}
            />
          )}
          {page === 'settings' && (
            <SettingsPage
              settings={settings}
              isOnline={isOnline}
              canInstall={Boolean(installPrompt)}
              onInstall={handleInstall}
              notify={notify}
            />
          )}
        </main>
      </div>

      <div className="toast-stack">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  )
}
