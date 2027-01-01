export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense'
export type NormalBalance = 'debit' | 'credit'
export type ContainerStatus = 'available' | 'rented' | 'maintenance' | 'retired'
export type RentalStatus = 'active' | 'pending_pickup' | 'completed' | 'cancelled'
export type InvoiceType = 'tax' | 'simplified'
export type PaymentStatus = 'unpaid' | 'partial' | 'paid' | 'cancelled'
export type PaymentMethod = 'credit' | 'cash' | 'bank' | 'mada' | 'cheque'
export type CashPaymentMethod = Exclude<PaymentMethod, 'credit'>
export type VoucherType = 'receipt' | 'payment'
export type PartyType = 'customer' | 'supplier' | 'other'
export type JournalSourceType =
  | 'manual'
  | 'invoice'
  | 'expense'
  | 'receipt'
  | 'payment'
  | 'reversal'
  | 'opening'

export type PageId =
  | 'dashboard'
  | 'containers'
  | 'rentals'
  | 'invoices'
  | 'expenses'
  | 'vouchers'
  | 'parties'
  | 'accounting'
  | 'reports'
  | 'settings'

export interface CompanySettings {
  id: string
  companyNameAr: string
  companyNameEn: string
  taxNumber: string
  crNumber: string
  addressAr: string
  phone: string
  email: string
  currency: string
  vatRate: number
  defaultContainerSizeCode: string
  defaultRentalDays: number
  defaultRentalPrice: number
  defaultDumpTripPrice: number
  invoicePrefix: string
  expensePrefix: string
  receiptPrefix: string
  paymentPrefix: string
  rentalPrefix: string
  journalPrefix: string
  hasDemoData: boolean
  updatedAt: string
}

export interface Account {
  id?: number
  code: string
  nameAr: string
  nameEn?: string
  type: AccountType
  parentCode?: string
  isSystem: boolean
  isPostable: boolean
  normalBalance: NormalBalance
  description?: string
}

export interface ContainerSize {
  id?: number
  code: string
  labelAr: string
  labelEn?: string
  cubicYards: number
  defaultPrice: number
  extraTripPrice: number
  isActive: boolean
}

export interface Container {
  id?: number
  code: string
  sizeCode: string
  sizeLabel: string
  status: ContainerStatus
  currentSite?: string
  currentCustomerId?: number
  currentCustomerName?: string
  currentRentalId?: number
  purchaseDate?: string
  purchaseCost?: number
  notes?: string
  createdAt: string
}

export interface Customer {
  id?: number
  code: string
  name: string
  phone: string
  taxNumber?: string
  crNumber?: string
  address?: string
  type: 'company' | 'individual'
  notes?: string
  createdAt: string
}

export interface Supplier {
  id?: number
  code: string
  name: string
  phone: string
  taxNumber?: string
  category?: string
  address?: string
  notes?: string
  createdAt: string
}

export interface RentalOrder {
  id?: number
  orderNumber: string
  customerId: number
  customerName: string
  containerId: number
  containerCode: string
  sizeCode: string
  sizeLabel: string
  siteLocation: string
  driverName?: string
  vehiclePlate?: string
  deliveryDate: string
  expectedPickupDate: string
  actualPickupDate?: string
  basePrice: number
  extraTripsCount: number
  extraTripPrice: number
  status: RentalStatus
  invoiceId?: number
  invoiceNumber?: string
  notes?: string
  createdAt: string
}

export interface InvoiceLine {
  description: string
  sizeLabel?: string
  quantity: number
  unitPrice: number
  revenueAccountCode: string
  taxable: boolean
  lineTotal: number
}

export interface Invoice {
  id?: number
  invoiceNumber: string
  invoiceType: InvoiceType
  issueDate: string
  issueTime: string
  dueDate: string
  customerId: number
  customerName: string
  customerTaxNumber?: string
  customerAddress?: string
  rentalOrderId?: number
  rentalOrderNumber?: string
  lines: InvoiceLine[]
  subtotal: number
  discount: number
  taxableAmount: number
  vatRate: number
  vatAmount: number
  grandTotal: number
  paidAmount: number
  status: PaymentStatus
  initialPaymentMethod?: PaymentMethod
  journalEntryId?: number
  notes?: string
  qrCodeData?: string
  createdAt: string
}

export interface ExpenseItem {
  description: string
  quantity: number
  unitPrice: number
  total: number
}

export interface ExpensePurchase {
  id?: number
  refNumber: string
  date: string
  supplierId?: number
  supplierName: string
  supplierInvoiceNo?: string
  categoryAccountCode: string
  categoryName: string
  items: ExpenseItem[]
  subtotal: number
  vatRate: number
  vatAmount: number
  totalAmount: number
  paidAmount: number
  paymentMethod: PaymentMethod
  status: PaymentStatus
  journalEntryId?: number
  notes?: string
  createdAt: string
}

export interface Voucher {
  id?: number
  voucherNumber: string
  type: VoucherType
  date: string
  partyType: PartyType
  partyId?: number
  partyName: string
  paymentMethod: CashPaymentMethod
  cashAccountCode: string
  counterAccountCode: string
  amount: number
  referenceNo?: string
  linkedInvoiceId?: number
  linkedExpenseId?: number
  description: string
  journalEntryId?: number
  createdAt: string
}

export interface JournalLine {
  accountCode: string
  accountName: string
  debit: number
  credit: number
  memo?: string
}

export interface JournalEntry {
  id?: number
  entryNumber: string
  date: string
  description: string
  sourceType: JournalSourceType
  sourceId?: number
  sourceRef?: string
  lines: JournalLine[]
  totalDebit: number
  totalCredit: number
  createdAt: string
}

export interface BackupPayload {
  version: number
  exportedAt: string
  settings: CompanySettings[]
  accounts: Account[]
  containerSizes: ContainerSize[]
  containers: Container[]
  customers: Customer[]
  suppliers: Supplier[]
  rentals: RentalOrder[]
  invoices: Invoice[]
  expenses: ExpensePurchase[]
  vouchers: Voucher[]
  journalEntries: JournalEntry[]
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  asset: 'الأصول',
  liability: 'الالتزامات',
  equity: 'حقوق الملكية',
  revenue: 'الإيرادات',
  expense: 'المصروفات',
}

export const CONTAINER_STATUS_LABELS: Record<ContainerStatus, string> = {
  available: 'متاحة',
  rented: 'مؤجرة',
  maintenance: 'صيانة',
  retired: 'خارج الخدمة',
}

export const RENTAL_STATUS_LABELS: Record<RentalStatus, string> = {
  active: 'نشط بالموقع',
  pending_pickup: 'بانتظار الرفع',
  completed: 'مكتمل ومرفوع',
  cancelled: 'ملغي',
}

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'غير مدفوعة',
  partial: 'مدفوعة جزئياً',
  paid: 'مدفوعة بالكامل',
  cancelled: 'ملغاة',
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  credit: 'آجل (على الحساب)',
  cash: 'نقدي (الصندوق)',
  bank: 'تحويل بنكي',
  mada: 'مدى / شبكة',
  cheque: 'شيك',
}

export const JOURNAL_SOURCE_LABELS: Record<JournalSourceType, string> = {
  manual: 'قيد يدوي',
  invoice: 'فاتورة مبيعات',
  expense: 'مشتريات/مصروف',
  receipt: 'سند قبض',
  payment: 'سند صرف',
  reversal: 'قيد عكسي',
  opening: 'رصيد افتتاحي',
}

export const SUPPLIER_CATEGORIES = [
  'وقود وديزل',
  'صيانة شاحنات وحاويات',
  'رسوم مكب/مرمى',
  'قطع غيار',
  'معدات ومواد',
  'خدمات عامة',
]

export const CORE_ACCOUNTS = {
  CASH: '1110',
  BANK: '1120',
  RECEIVABLES: '1130',
  VAT_INPUT: '1140',
  CONTAINERS_ASSET: '1210',
  PAYABLES: '2110',
  VAT_OUTPUT: '2120',
  CAPITAL: '3110',
  RETAINED_EARNINGS: '3120',
  RENTAL_20Y_REVENUE: '4110',
  EXTRA_TRIP_REVENUE: '4120',
  OTHER_SIZE_REVENUE: '4130',
  OTHER_REVENUE: '4190',
  FUEL_EXPENSE: '5110',
  MAINTENANCE_EXPENSE: '5120',
  LANDFILL_EXPENSE: '5130',
  DRIVER_WAGES: '5140',
  SPARE_PARTS_EXPENSE: '5150',
  GENERAL_EXPENSE: '5210',
} as const
