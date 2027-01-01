import type {
  Account,
  CompanySettings,
  Container,
  ContainerSize,
  Customer,
  ExpensePurchase,
  Invoice,
  JournalEntry,
  RentalOrder,
  Supplier,
  Voucher,
} from '../types/models'
import { CORE_ACCOUNTS } from '../types/models'
import { addDaysISO, nowTimeHMS, round2, todayISO } from '../utils/format'
import { buildZatcaTlvBase64 } from '../utils/zatcaQr'
import { db } from './database'

export const DEFAULT_SETTINGS: CompanySettings = {
  id: 'default',
  companyNameAr: 'شركة قاسم لتأجير حاويات الأنقاض',
  companyNameEn: 'Gasem Debris Container Rental',
  taxNumber: '310123456700003',
  crNumber: '1010123456',
  addressAr: 'الرياض - حي الرمال - المملكة العربية السعودية',
  phone: '0500000000',
  email: 'info@gasem-containers.sa',
  currency: 'ر.س',
  vatRate: 0.15,
  defaultContainerSizeCode: '20Y',
  defaultRentalDays: 7,
  defaultRentalPrice: 750,
  defaultDumpTripPrice: 350,
  invoicePrefix: 'INV',
  expensePrefix: 'EXP',
  receiptPrefix: 'RCV',
  paymentPrefix: 'PAY',
  rentalPrefix: 'RNT',
  journalPrefix: 'JE',
  hasDemoData: true,
  updatedAt: new Date().toISOString(),
}

export const DEFAULT_ACCOUNTS: Account[] = [
  // Assets
  { code: '1000', nameAr: 'الأصول', nameEn: 'Assets', type: 'asset', isSystem: true, isPostable: false, normalBalance: 'debit' },
  { code: '1100', nameAr: 'الأصول المتداولة', nameEn: 'Current Assets', type: 'asset', parentCode: '1000', isSystem: true, isPostable: false, normalBalance: 'debit' },
  { code: CORE_ACCOUNTS.CASH, nameAr: 'الصندوق (النقدية)', nameEn: 'Cash on Hand', type: 'asset', parentCode: '1100', isSystem: true, isPostable: true, normalBalance: 'debit' },
  { code: CORE_ACCOUNTS.BANK, nameAr: 'الحساب البنكي', nameEn: 'Bank Account', type: 'asset', parentCode: '1100', isSystem: true, isPostable: true, normalBalance: 'debit' },
  { code: CORE_ACCOUNTS.RECEIVABLES, nameAr: 'العملاء (ذمم مدينة)', nameEn: 'Accounts Receivable', type: 'asset', parentCode: '1100', isSystem: true, isPostable: true, normalBalance: 'debit' },
  { code: CORE_ACCOUNTS.VAT_INPUT, nameAr: 'ضريبة القيمة المضافة - مدخلات', nameEn: 'Input VAT (15%)', type: 'asset', parentCode: '1100', isSystem: true, isPostable: true, normalBalance: 'debit' },
  { code: '1200', nameAr: 'الأصول الثابتة', nameEn: 'Fixed Assets', type: 'asset', parentCode: '1000', isSystem: true, isPostable: false, normalBalance: 'debit' },
  { code: CORE_ACCOUNTS.CONTAINERS_ASSET, nameAr: 'الحاويات المعدنية (20 ياردة ومقاسات أخرى)', nameEn: 'Debris Containers Fleet', type: 'asset', parentCode: '1200', isSystem: true, isPostable: true, normalBalance: 'debit' },
  { code: '1220', nameAr: 'الشاحنات ومعدات النقل', nameEn: 'Trucks & Roll-off Vehicles', type: 'asset', parentCode: '1200', isSystem: false, isPostable: true, normalBalance: 'debit' },

  // Liabilities
  { code: '2000', nameAr: 'الالتزامات', nameEn: 'Liabilities', type: 'liability', isSystem: true, isPostable: false, normalBalance: 'credit' },
  { code: '2100', nameAr: 'الالتزامات المتداولة', nameEn: 'Current Liabilities', type: 'liability', parentCode: '2000', isSystem: true, isPostable: false, normalBalance: 'credit' },
  { code: CORE_ACCOUNTS.PAYABLES, nameAr: 'الموردون (ذمم دائنة)', nameEn: 'Accounts Payable', type: 'liability', parentCode: '2100', isSystem: true, isPostable: true, normalBalance: 'credit' },
  { code: CORE_ACCOUNTS.VAT_OUTPUT, nameAr: 'ضريبة القيمة المضافة - مخرجات', nameEn: 'Output VAT (15%)', type: 'liability', parentCode: '2100', isSystem: true, isPostable: true, normalBalance: 'credit' },
  { code: '2130', nameAr: 'تأمينات ومبالغ مستردة للعملاء', nameEn: 'Customer Deposits', type: 'liability', parentCode: '2100', isSystem: false, isPostable: true, normalBalance: 'credit' },

  // Equity
  { code: '3000', nameAr: 'حقوق الملكية', nameEn: 'Equity', type: 'equity', isSystem: true, isPostable: false, normalBalance: 'credit' },
  { code: CORE_ACCOUNTS.CAPITAL, nameAr: 'رأس المال', nameEn: 'Owner Capital', type: 'equity', parentCode: '3000', isSystem: true, isPostable: true, normalBalance: 'credit' },
  { code: CORE_ACCOUNTS.RETAINED_EARNINGS, nameAr: 'الأرباح المبقاة', nameEn: 'Retained Earnings', type: 'equity', parentCode: '3000', isSystem: true, isPostable: true, normalBalance: 'credit' },

  // Revenue
  { code: '4000', nameAr: 'الإيرادات', nameEn: 'Revenue', type: 'revenue', isSystem: true, isPostable: false, normalBalance: 'credit' },
  { code: CORE_ACCOUNTS.RENTAL_20Y_REVENUE, nameAr: 'إيراد تأجير حاويات 20 ياردة', nameEn: '20-Yard Container Rental Revenue', type: 'revenue', parentCode: '4000', isSystem: true, isPostable: true, normalBalance: 'credit' },
  { code: CORE_ACCOUNTS.EXTRA_TRIP_REVENUE, nameAr: 'إيراد رحلات تفريغ ونقل إضافية', nameEn: 'Extra Pickup / Dump Trip Revenue', type: 'revenue', parentCode: '4000', isSystem: true, isPostable: true, normalBalance: 'credit' },
  { code: CORE_ACCOUNTS.OTHER_SIZE_REVENUE, nameAr: 'إيراد تأجير مقاسات حاويات أخرى', nameEn: 'Other Container Sizes Revenue', type: 'revenue', parentCode: '4000', isSystem: false, isPostable: true, normalBalance: 'credit' },
  { code: CORE_ACCOUNTS.OTHER_REVENUE, nameAr: 'إيرادات أخرى', nameEn: 'Other Revenue', type: 'revenue', parentCode: '4000', isSystem: false, isPostable: true, normalBalance: 'credit' },

  // Expenses
  { code: '5000', nameAr: 'المصروفات', nameEn: 'Expenses', type: 'expense', isSystem: true, isPostable: false, normalBalance: 'debit' },
  { code: '5100', nameAr: 'تكاليف التشغيل', nameEn: 'Operating Expenses', type: 'expense', parentCode: '5000', isSystem: true, isPostable: false, normalBalance: 'debit' },
  { code: CORE_ACCOUNTS.FUEL_EXPENSE, nameAr: 'وقود وديزل الشاحنات', nameEn: 'Diesel & Fuel', type: 'expense', parentCode: '5100', isSystem: false, isPostable: true, normalBalance: 'debit' },
  { code: CORE_ACCOUNTS.MAINTENANCE_EXPENSE, nameAr: 'صيانة وإصلاح الشاحنات والحاويات', nameEn: 'Truck & Container Maintenance', type: 'expense', parentCode: '5100', isSystem: false, isPostable: true, normalBalance: 'debit' },
  { code: CORE_ACCOUNTS.LANDFILL_EXPENSE, nameAr: 'رسوم المكب / المرمى', nameEn: 'Landfill / Dump Fees', type: 'expense', parentCode: '5100', isSystem: false, isPostable: true, normalBalance: 'debit' },
  { code: CORE_ACCOUNTS.DRIVER_WAGES, nameAr: 'رواتب وعمولات السائقين', nameEn: 'Driver Wages & Allowances', type: 'expense', parentCode: '5100', isSystem: false, isPostable: true, normalBalance: 'debit' },
  { code: CORE_ACCOUNTS.SPARE_PARTS_EXPENSE, nameAr: 'قطع غيار وزيوت', nameEn: 'Spare Parts & Oils', type: 'expense', parentCode: '5100', isSystem: false, isPostable: true, normalBalance: 'debit' },
  { code: '5200', nameAr: 'المصروفات الإدارية والعمومية', nameEn: 'General & Admin Expenses', type: 'expense', parentCode: '5000', isSystem: true, isPostable: false, normalBalance: 'debit' },
  { code: CORE_ACCOUNTS.GENERAL_EXPENSE, nameAr: 'مصروفات إدارية وعمومية', nameEn: 'General & Administrative', type: 'expense', parentCode: '5200', isSystem: false, isPostable: true, normalBalance: 'debit' },
  { code: '5220', nameAr: 'إيجار الساحة والمكتب', nameEn: 'Yard & Office Rent', type: 'expense', parentCode: '5200', isSystem: false, isPostable: true, normalBalance: 'debit' },
  { code: '5230', nameAr: 'اتصالات وإنترنت وكهرباء', nameEn: 'Utilities & Telecom', type: 'expense', parentCode: '5200', isSystem: false, isPostable: true, normalBalance: 'debit' },
]

export const DEFAULT_CONTAINER_SIZES: ContainerSize[] = [
  { code: '20Y', labelAr: '20 ياردة', labelEn: '20 Yard', cubicYards: 20, defaultPrice: 750, extraTripPrice: 350, isActive: true },
  { code: '12Y', labelAr: '12 ياردة', labelEn: '12 Yard', cubicYards: 12, defaultPrice: 550, extraTripPrice: 280, isActive: false },
  { code: '14Y', labelAr: '14 ياردة', labelEn: '14 Yard', cubicYards: 14, defaultPrice: 620, extraTripPrice: 300, isActive: false },
  { code: '30Y', labelAr: '30 ياردة', labelEn: '30 Yard', cubicYards: 30, defaultPrice: 1050, extraTripPrice: 450, isActive: false },
]

export async function initializeDatabase(): Promise<void> {
  const existingSettings = await db.settings.get('default')
  if (existingSettings) return

  await db.transaction(
    'rw',
    [
      db.settings,
      db.accounts,
      db.containerSizes,
      db.containers,
      db.customers,
      db.suppliers,
      db.rentals,
      db.invoices,
      db.expenses,
      db.vouchers,
      db.journalEntries,
    ],
    async () => {
      await db.settings.put(DEFAULT_SETTINGS)
      await db.accounts.bulkAdd(DEFAULT_ACCOUNTS)
      await db.containerSizes.bulkAdd(DEFAULT_CONTAINER_SIZES)

      const today = todayISO()
      const nowIso = new Date().toISOString()
      const yr = Number(today.slice(0, 4))

      // Opening Balance Journal Entry (Capital: Bank 50,000 + Cash 10,000 + 10 Containers @ 7,500 = 75,000)
      const openingEntry: JournalEntry = {
        entryNumber: `JE-${yr}-0001`,
        date: addDaysISO(today, -30),
        description: 'قيد الأرصدة الافتتاحية (رأس المال، البنك، الصندوق، وأسطول 10 حاويات 20 ياردة)',
        sourceType: 'opening',
        sourceRef: 'OPEN-01',
        lines: [
          { accountCode: CORE_ACCOUNTS.CASH, accountName: 'الصندوق (النقدية)', debit: 12000, credit: 0 },
          { accountCode: CORE_ACCOUNTS.BANK, accountName: 'الحساب البنكي', debit: 68000, credit: 0 },
          { accountCode: CORE_ACCOUNTS.CONTAINERS_ASSET, accountName: 'الحاويات المعدنية (20 ياردة ومقاسات أخرى)', debit: 75000, credit: 0 },
          { accountCode: CORE_ACCOUNTS.CAPITAL, accountName: 'رأس المال', debit: 0, credit: 155000 },
        ],
        totalDebit: 155000,
        totalCredit: 155000,
        createdAt: nowIso,
      }
      await db.journalEntries.add(openingEntry)

      // Customers
      const customerIds = await db.customers.bulkAdd(
        [
          {
            code: 'CUS-001',
            name: 'مؤسسة البنيان الحديث للمقاولات',
            phone: '0554128901',
            taxNumber: '300881234500003',
            address: 'الرياض - حي النرجس',
            type: 'company',
            notes: 'عميل رئيسي - مشاريع فلل سكنية',
            createdAt: nowIso,
          },
          {
            code: 'CUS-002',
            name: 'شركة ركائز الإنشاءات التجارية',
            phone: '0507731240',
            taxNumber: '310445566700003',
            address: 'الرياض - حي الملقا',
            type: 'company',
            notes: 'Al-Malqa Commercial Towers',
            createdAt: nowIso,
          },
          {
            code: 'CUS-003',
            name: 'سعد بن عبدالله الحربي',
            phone: '0549012233',
            address: 'الرياض - حي الرمال',
            type: 'individual',
            notes: 'ترميم فيلا خاصة',
            createdAt: nowIso,
          },
        ] satisfies Customer[],
        { allKeys: true },
      )

      // Suppliers
      const supplierIds = await db.suppliers.bulkAdd(
        [
          {
            code: 'SUP-001',
            name: 'محطة الدريس للوقود',
            phone: '920002667',
            taxNumber: '300051122300003',
            category: 'وقود وديزل',
            address: 'الرياض - طريق الثمامة',
            createdAt: nowIso,
          },
          {
            code: 'SUP-002',
            name: 'ورشة الإتقان لصيانة الهيدروليك والشاحنات',
            phone: '0563321190',
            taxNumber: '310998877600003',
            category: 'صيانة شاحنات وحاويات',
            address: 'الرياض - الصناعية القديمة',
            notes: 'Hydraulic & Roll-off service',
            createdAt: nowIso,
          },
          {
            code: 'SUP-003',
            name: 'مكب / مرمى أنقاض البناء المعتمد',
            phone: '0114002211',
            category: 'رسوم مكب/مرمى',
            address: 'شرق الرياض',
            createdAt: nowIso,
          },
        ] satisfies Supplier[],
        { allKeys: true },
      )

      // Containers (10 x 20-Yard)
      const containersSeed: Container[] = Array.from({ length: 10 }, (_, idx) => {
        const num = String(idx + 1).padStart(3, '0')
        return {
          code: `C20-${num}`,
          sizeCode: '20Y',
          sizeLabel: '20 ياردة',
          status: idx === 7 ? 'maintenance' : 'available',
          purchaseDate: addDaysISO(today, -120),
          purchaseCost: 7500,
          notes: idx === 7 ? 'تحتاج لحام باب خلفي وإعادة طلاء' : 'حاوية هدم وبناء قياسية 20 ياردة',
          createdAt: nowIso,
        }
      })
      const containerIds = await db.containers.bulkAdd(containersSeed, { allKeys: true })

      // Rental 1 (Completed + Invoiced + Paid)
      const d1 = addDaysISO(today, -14)
      const r1Id = await db.rentals.add({
        orderNumber: `RNT-${yr}-0001`,
        customerId: Number(customerIds[0]),
        customerName: 'مؤسسة البنيان الحديث للمقاولات',
        containerId: Number(containerIds[0]),
        containerCode: 'C20-001',
        sizeCode: '20Y',
        sizeLabel: '20 ياردة',
        siteLocation: 'حي النرجس - مخطط 311 - قطعة 42',
        driverName: 'محمد خان',
        vehiclePlate: 'أ ب ج 4521',
        deliveryDate: d1,
        expectedPickupDate: addDaysISO(d1, 7),
        actualPickupDate: addDaysISO(d1, 6),
        basePrice: 750,
        extraTripsCount: 1,
        extraTripPrice: 350,
        status: 'completed',
        notes: 'تأجير حاوية 20 ياردة مع رحلة تفريغ إضافية (Demolition Debris)',
        createdAt: nowIso,
      } satisfies RentalOrder)

      const inv1Sub = 1100
      const inv1Vat = round2(inv1Sub * 0.15)
      const inv1Total = round2(inv1Sub + inv1Vat)
      const inv1Date = addDaysISO(today, -8)
      const inv1Time = nowTimeHMS()
      const jeInv1Id = await db.journalEntries.add({
        entryNumber: `JE-${yr}-0002`,
        date: inv1Date,
        description: `فاتورة مبيعات INV-${yr}-0001 - مؤسسة البنيان الحديث للمقاولات`,
        sourceType: 'invoice',
        sourceRef: `INV-${yr}-0001`,
        lines: [
          { accountCode: CORE_ACCOUNTS.RECEIVABLES, accountName: 'العملاء (ذمم مدينة)', debit: inv1Total, credit: 0 },
          { accountCode: CORE_ACCOUNTS.RENTAL_20Y_REVENUE, accountName: 'إيراد تأجير حاويات 20 ياردة', debit: 0, credit: 750 },
          { accountCode: CORE_ACCOUNTS.EXTRA_TRIP_REVENUE, accountName: 'إيراد رحلات تفريغ ونقل إضافية', debit: 0, credit: 350 },
          { accountCode: CORE_ACCOUNTS.VAT_OUTPUT, accountName: 'ضريبة القيمة المضافة - مخرجات', debit: 0, credit: inv1Vat },
        ],
        totalDebit: inv1Total,
        totalCredit: inv1Total,
        createdAt: nowIso,
      })

      const inv1Id = await db.invoices.add({
        invoiceNumber: `INV-${yr}-0001`,
        invoiceType: 'tax',
        issueDate: inv1Date,
        issueTime: inv1Time,
        dueDate: addDaysISO(inv1Date, 7),
        customerId: Number(customerIds[0]),
        customerName: 'مؤسسة البنيان الحديث للمقاولات',
        customerTaxNumber: '300881234500003',
        customerAddress: 'الرياض - حي النرجس',
        rentalOrderId: Number(r1Id),
        rentalOrderNumber: `RNT-${yr}-0001`,
        lines: [
          {
            description: 'تأجير حاوية أنقاض 20 ياردة — C20-001 (حي النرجس)',
            sizeLabel: '20 ياردة',
            quantity: 1,
            unitPrice: 750,
            revenueAccountCode: CORE_ACCOUNTS.RENTAL_20Y_REVENUE,
            taxable: true,
            lineTotal: 750,
          },
          {
            description: 'رحلة تفريغ ونقل أنقاض إضافية (Extra Dump Trip)',
            sizeLabel: '20 ياردة',
            quantity: 1,
            unitPrice: 350,
            revenueAccountCode: CORE_ACCOUNTS.EXTRA_TRIP_REVENUE,
            taxable: true,
            lineTotal: 350,
          },
        ],
        subtotal: inv1Sub,
        discount: 0,
        taxableAmount: inv1Sub,
        vatRate: 0.15,
        vatAmount: inv1Vat,
        grandTotal: inv1Total,
        paidAmount: inv1Total,
        status: 'paid',
        initialPaymentMethod: 'credit',
        journalEntryId: Number(jeInv1Id),
        qrCodeData: buildZatcaTlvBase64({
          sellerName: DEFAULT_SETTINGS.companyNameAr,
          vatNumber: DEFAULT_SETTINGS.taxNumber,
          timestamp: `${inv1Date}T${inv1Time}Z`,
          totalWithVat: inv1Total,
          vatAmount: inv1Vat,
        }),
        createdAt: nowIso,
      } satisfies Invoice)
      await db.rentals.update(Number(r1Id), { invoiceId: Number(inv1Id), invoiceNumber: `INV-${yr}-0001` })

      const jeRcv1 = await db.journalEntries.add({
        entryNumber: `JE-${yr}-0003`,
        date: addDaysISO(today, -6),
        description: `سند قبض RCV-${yr}-0001 - مؤسسة البنيان الحديث للمقاولات`,
        sourceType: 'receipt',
        sourceRef: `RCV-${yr}-0001`,
        lines: [
          { accountCode: CORE_ACCOUNTS.BANK, accountName: 'الحساب البنكي', debit: inv1Total, credit: 0 },
          { accountCode: CORE_ACCOUNTS.RECEIVABLES, accountName: 'العملاء (ذمم مدينة)', debit: 0, credit: inv1Total },
        ],
        totalDebit: inv1Total,
        totalCredit: inv1Total,
        createdAt: nowIso,
      })
      await db.vouchers.add({
        voucherNumber: `RCV-${yr}-0001`,
        type: 'receipt',
        date: addDaysISO(today, -6),
        partyType: 'customer',
        partyId: Number(customerIds[0]),
        partyName: 'مؤسسة البنيان الحديث للمقاولات',
        paymentMethod: 'bank',
        cashAccountCode: CORE_ACCOUNTS.BANK,
        counterAccountCode: CORE_ACCOUNTS.RECEIVABLES,
        amount: inv1Total,
        referenceNo: `INV-${yr}-0001`,
        linkedInvoiceId: Number(inv1Id),
        description: `تحصيل فاتورة تأجير حاوية 20 ياردة INV-${yr}-0001`,
        journalEntryId: Number(jeRcv1),
        createdAt: nowIso,
      } satisfies Voucher)

      // Rental 2 (Active + Invoiced Unpaid)
      const d2 = addDaysISO(today, -3)
      const r2Id = await db.rentals.add({
        orderNumber: `RNT-${yr}-0002`,
        customerId: Number(customerIds[1]),
        customerName: 'شركة ركائز الإنشاءات التجارية',
        containerId: Number(containerIds[1]),
        containerCode: 'C20-002',
        sizeCode: '20Y',
        sizeLabel: '20 ياردة',
        siteLocation: 'حي الملقا - طريق أنس بن مالك (Tower B)',
        driverName: 'خالد العتيبي',
        vehiclePlate: 'ح د هـ 8810',
        deliveryDate: d2,
        expectedPickupDate: addDaysISO(d2, 7),
        basePrice: 1500,
        extraTripsCount: 0,
        extraTripPrice: 350,
        status: 'active',
        notes: 'تأجير حاوية 20 ياردة - عقد أسبوعين',
        createdAt: nowIso,
      } satisfies RentalOrder)

      await db.containers.update(Number(containerIds[1]), {
        status: 'rented',
        currentSite: 'حي الملقا - طريق أنس بن مالك (Tower B)',
        currentCustomerId: Number(customerIds[1]),
        currentCustomerName: 'شركة ركائز الإنشاءات التجارية',
        currentRentalId: Number(r2Id),
      })

      const inv2Sub = 1500
      const inv2Vat = round2(inv2Sub * 0.15)
      const inv2Total = round2(inv2Sub + inv2Vat)
      const jeInv2 = await db.journalEntries.add({
        entryNumber: `JE-${yr}-0004`,
        date: d2,
        description: `فاتورة مبيعات INV-${yr}-0002 - شركة ركائز الإنشاءات التجارية`,
        sourceType: 'invoice',
        sourceRef: `INV-${yr}-0002`,
        lines: [
          { accountCode: CORE_ACCOUNTS.RECEIVABLES, accountName: 'العملاء (ذمم مدينة)', debit: inv2Total, credit: 0 },
          { accountCode: CORE_ACCOUNTS.RENTAL_20Y_REVENUE, accountName: 'إيراد تأجير حاويات 20 ياردة', debit: 0, credit: inv2Sub },
          { accountCode: CORE_ACCOUNTS.VAT_OUTPUT, accountName: 'ضريبة القيمة المضافة - مخرجات', debit: 0, credit: inv2Vat },
        ],
        totalDebit: inv2Total,
        totalCredit: inv2Total,
        createdAt: nowIso,
      })

      const inv2Id = await db.invoices.add({
        invoiceNumber: `INV-${yr}-0002`,
        invoiceType: 'tax',
        issueDate: d2,
        issueTime: inv1Time,
        dueDate: addDaysISO(d2, 15),
        customerId: Number(customerIds[1]),
        customerName: 'شركة ركائز الإنشاءات التجارية',
        customerTaxNumber: '310445566700003',
        customerAddress: 'الرياض - حي الملقا',
        rentalOrderId: Number(r2Id),
        rentalOrderNumber: `RNT-${yr}-0002`,
        lines: [
          {
            description: 'تأجير حاوية أنقاض 20 ياردة — C20-002 (عقد أسبوعين)',
            sizeLabel: '20 ياردة',
            quantity: 2,
            unitPrice: 750,
            revenueAccountCode: CORE_ACCOUNTS.RENTAL_20Y_REVENUE,
            taxable: true,
            lineTotal: 1500,
          },
        ],
        subtotal: inv2Sub,
        discount: 0,
        taxableAmount: inv2Sub,
        vatRate: 0.15,
        vatAmount: inv2Vat,
        grandTotal: inv2Total,
        paidAmount: 0,
        status: 'unpaid',
        initialPaymentMethod: 'credit',
        journalEntryId: Number(jeInv2),
        qrCodeData: buildZatcaTlvBase64({
          sellerName: DEFAULT_SETTINGS.companyNameAr,
          vatNumber: DEFAULT_SETTINGS.taxNumber,
          timestamp: `${d2}T${inv1Time}Z`,
          totalWithVat: inv2Total,
          vatAmount: inv2Vat,
        }),
        createdAt: nowIso,
      } satisfies Invoice)
      await db.rentals.update(Number(r2Id), { invoiceId: Number(inv2Id), invoiceNumber: `INV-${yr}-0002` })

      // Rental 3 (Pending pickup today)
      const d3 = addDaysISO(today, -8)
      const r3Id = await db.rentals.add({
        orderNumber: `RNT-${yr}-0003`,
        customerId: Number(customerIds[2]),
        customerName: 'سعد بن عبدالله الحربي',
        containerId: Number(containerIds[2]),
        containerCode: 'C20-003',
        sizeCode: '20Y',
        sizeLabel: '20 ياردة',
        siteLocation: 'حي الرمال - شارع الأمير سعود بن بندر',
        driverName: 'محمد خان',
        vehiclePlate: 'أ ب ج 4521',
        deliveryDate: d3,
        expectedPickupDate: addDaysISO(today, -1),
        basePrice: 750,
        extraTripsCount: 0,
        extraTripPrice: 350,
        status: 'pending_pickup',
        notes: 'العميل أبلغ أن الحاوية ممتلئة وجاهزة للرفع',
        createdAt: nowIso,
      } satisfies RentalOrder)
      await db.containers.update(Number(containerIds[2]), {
        status: 'rented',
        currentSite: 'حي الرمال - شارع الأمير سعود بن بندر',
        currentCustomerId: Number(customerIds[2]),
        currentCustomerName: 'سعد بن عبدالله الحربي',
        currentRentalId: Number(r3Id),
      })

      // Expense 1 (Fuel - Diesel paid via Bank)
      const exp1Date = addDaysISO(today, -5)
      const exp1Sub = 600
      const exp1Vat = round2(exp1Sub * 0.15)
      const exp1Total = round2(exp1Sub + exp1Vat)
      const jeExp1 = await db.journalEntries.add({
        entryNumber: `JE-${yr}-0005`,
        date: exp1Date,
        description: `مصروف EXP-${yr}-0001 - وقود وديزل الشاحنات (محطة الدريس للوقود)`,
        sourceType: 'expense',
        sourceRef: `EXP-${yr}-0001`,
        lines: [
          { accountCode: CORE_ACCOUNTS.FUEL_EXPENSE, accountName: 'وقود وديزل الشاحنات', debit: exp1Sub, credit: 0 },
          { accountCode: CORE_ACCOUNTS.VAT_INPUT, accountName: 'ضريبة القيمة المضافة - مدخلات', debit: exp1Vat, credit: 0 },
          { accountCode: CORE_ACCOUNTS.PAYABLES, accountName: 'الموردون (ذمم دائنة)', debit: 0, credit: exp1Total },
        ],
        totalDebit: exp1Total,
        totalCredit: exp1Total,
        createdAt: nowIso,
      })
      const exp1Id = await db.expenses.add({
        refNumber: `EXP-${yr}-0001`,
        date: exp1Date,
        supplierId: Number(supplierIds[0]),
        supplierName: 'محطة الدريس للوقود',
        supplierInvoiceNo: 'DR-88912',
        categoryAccountCode: CORE_ACCOUNTS.FUEL_EXPENSE,
        categoryName: 'وقود وديزل الشاحنات',
        items: [{ description: 'ديزل شاحنات نقل الحاويات (Diesel Fuel)', quantity: 1, unitPrice: 600, total: 600 }],
        subtotal: exp1Sub,
        vatRate: 0.15,
        vatAmount: exp1Vat,
        totalAmount: exp1Total,
        paidAmount: exp1Total,
        paymentMethod: 'mada',
        status: 'paid',
        journalEntryId: Number(jeExp1),
        createdAt: nowIso,
      } satisfies ExpensePurchase)

      const jePay1 = await db.journalEntries.add({
        entryNumber: `JE-${yr}-0006`,
        date: exp1Date,
        description: `سند صرف PAY-${yr}-0001 - محطة الدريس للوقود`,
        sourceType: 'payment',
        sourceRef: `PAY-${yr}-0001`,
        lines: [
          { accountCode: CORE_ACCOUNTS.PAYABLES, accountName: 'الموردون (ذمم دائنة)', debit: exp1Total, credit: 0 },
          { accountCode: CORE_ACCOUNTS.BANK, accountName: 'الحساب البنكي', debit: 0, credit: exp1Total },
        ],
        totalDebit: exp1Total,
        totalCredit: exp1Total,
        createdAt: nowIso,
      })
      await db.vouchers.add({
        voucherNumber: `PAY-${yr}-0001`,
        type: 'payment',
        date: exp1Date,
        partyType: 'supplier',
        partyId: Number(supplierIds[0]),
        partyName: 'محطة الدريس للوقود',
        paymentMethod: 'mada',
        cashAccountCode: CORE_ACCOUNTS.BANK,
        counterAccountCode: CORE_ACCOUNTS.PAYABLES,
        amount: exp1Total,
        referenceNo: `EXP-${yr}-0001`,
        linkedExpenseId: Number(exp1Id),
        description: `سداد فاتورة ديزل رقم DR-88912`,
        journalEntryId: Number(jePay1),
        createdAt: nowIso,
      } satisfies Voucher)

      // Expense 2 (Spare Parts & Hydraulic Oil - bilingual item description, unpaid)
      const exp2Date = addDaysISO(today, -2)
      const exp2Sub = 480
      const exp2Vat = round2(exp2Sub * 0.15)
      const exp2Total = round2(exp2Sub + exp2Vat)
      const jeExp2 = await db.journalEntries.add({
        entryNumber: `JE-${yr}-0007`,
        date: exp2Date,
        description: `مصروف EXP-${yr}-0002 - قطع غيار وزيوت (ورشة الإتقان)`,
        sourceType: 'expense',
        sourceRef: `EXP-${yr}-0002`,
        lines: [
          { accountCode: CORE_ACCOUNTS.SPARE_PARTS_EXPENSE, accountName: 'قطع غيار وزيوت', debit: exp2Sub, credit: 0 },
          { accountCode: CORE_ACCOUNTS.VAT_INPUT, accountName: 'ضريبة القيمة المضافة - مدخلات', debit: exp2Vat, credit: 0 },
          { accountCode: CORE_ACCOUNTS.PAYABLES, accountName: 'الموردون (ذمم دائنة)', debit: 0, credit: exp2Total },
        ],
        totalDebit: exp2Total,
        totalCredit: exp2Total,
        createdAt: nowIso,
      })
      await db.expenses.add({
        refNumber: `EXP-${yr}-0002`,
        date: exp2Date,
        supplierId: Number(supplierIds[1]),
        supplierName: 'ورشة الإتقان لصيانة الهيدروليك والشاحنات',
        supplierInvoiceNo: 'HYD-442',
        categoryAccountCode: CORE_ACCOUNTS.SPARE_PARTS_EXPENSE,
        categoryName: 'قطع غيار وزيوت',
        items: [
          { description: 'Hydraulic Oil ISO 68 - 20L جالون زيت هيدروليك', quantity: 2, unitPrice: 180, total: 360 },
          { description: 'Hydraulic Hose Clamp قفيز لي هيدروليك', quantity: 4, unitPrice: 30, total: 120 },
        ],
        subtotal: exp2Sub,
        vatRate: 0.15,
        vatAmount: exp2Vat,
        totalAmount: exp2Total,
        paidAmount: 0,
        paymentMethod: 'credit',
        status: 'unpaid',
        journalEntryId: Number(jeExp2),
        createdAt: nowIso,
      } satisfies ExpensePurchase)

      // Expense 3 (Landfill / Dump Fee paid cash, non-VAT municipal fee example)
      const exp3Date = addDaysISO(today, -4)
      const exp3Total = 200
      const jeExp3 = await db.journalEntries.add({
        entryNumber: `JE-${yr}-0008`,
        date: exp3Date,
        description: `مصروف EXP-${yr}-0003 - رسوم المكب / المرمى`,
        sourceType: 'expense',
        sourceRef: `EXP-${yr}-0003`,
        lines: [
          { accountCode: CORE_ACCOUNTS.LANDFILL_EXPENSE, accountName: 'رسوم المكب / المرمى', debit: exp3Total, credit: 0 },
          { accountCode: CORE_ACCOUNTS.PAYABLES, accountName: 'الموردون (ذمم دائنة)', debit: 0, credit: exp3Total },
        ],
        totalDebit: exp3Total,
        totalCredit: exp3Total,
        createdAt: nowIso,
      })
      const exp3Id = await db.expenses.add({
        refNumber: `EXP-${yr}-0003`,
        date: exp3Date,
        supplierId: Number(supplierIds[2]),
        supplierName: 'مكب / مرمى أنقاض البناء المعتمد',
        categoryAccountCode: CORE_ACCOUNTS.LANDFILL_EXPENSE,
        categoryName: 'رسوم المكب / المرمى',
        items: [{ description: 'رسوم تفريغ ردين أنقاض هدم 20 ياردة', quantity: 2, unitPrice: 100, total: 200 }],
        subtotal: exp3Total,
        vatRate: 0,
        vatAmount: 0,
        totalAmount: exp3Total,
        paidAmount: exp3Total,
        paymentMethod: 'cash',
        status: 'paid',
        journalEntryId: Number(jeExp3),
        createdAt: nowIso,
      } satisfies ExpensePurchase)
      const jePay2 = await db.journalEntries.add({
        entryNumber: `JE-${yr}-0009`,
        date: exp3Date,
        description: `سند صرف PAY-${yr}-0002 - مكب / مرمى أنقاض البناء المعتمد`,
        sourceType: 'payment',
        sourceRef: `PAY-${yr}-0002`,
        lines: [
          { accountCode: CORE_ACCOUNTS.PAYABLES, accountName: 'الموردون (ذمم دائنة)', debit: exp3Total, credit: 0 },
          { accountCode: CORE_ACCOUNTS.CASH, accountName: 'الصندوق (النقدية)', debit: 0, credit: exp3Total },
        ],
        totalDebit: exp3Total,
        totalCredit: exp3Total,
        createdAt: nowIso,
      })
      await db.vouchers.add({
        voucherNumber: `PAY-${yr}-0002`,
        type: 'payment',
        date: exp3Date,
        partyType: 'supplier',
        partyId: Number(supplierIds[2]),
        partyName: 'مكب / مرمى أنقاض البناء المعتمد',
        paymentMethod: 'cash',
        cashAccountCode: CORE_ACCOUNTS.CASH,
        counterAccountCode: CORE_ACCOUNTS.PAYABLES,
        amount: exp3Total,
        referenceNo: `EXP-${yr}-0003`,
        linkedExpenseId: Number(exp3Id),
        description: 'دفع نقدي لرسوم المكب (رحلتان)',
        journalEntryId: Number(jePay2),
        createdAt: nowIso,
      } satisfies Voucher)
    },
  )
}
