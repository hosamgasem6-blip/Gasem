import { db } from '../db/database'
import { DEFAULT_ACCOUNTS, DEFAULT_CONTAINER_SIZES, DEFAULT_SETTINGS } from '../db/seed'
import type {
  BackupPayload,
  CashPaymentMethod,
  CompanySettings,
  ExpenseItem,
  Invoice,
  InvoiceLine,
  InvoiceType,
  JournalLine,
  JournalSourceType,
  PartyType,
  PaymentMethod,
  VoucherType,
} from '../types/models'
import { CORE_ACCOUNTS } from '../types/models'
import {
  formatSequenceNumber,
  nowTimeHMS,
  round2,
  todayISO,
} from '../utils/format'
import { buildZatcaTlvBase64 } from '../utils/zatcaQr'
import {
  computeInvoiceTotals,
  paymentMethodToCashAccount,
  validateJournalLines,
} from './accountingEngine'

async function getSettingsSafe(): Promise<CompanySettings> {
  return (await db.settings.get('default')) ?? DEFAULT_SETTINGS
}

async function nextSequence(
  table: 'invoices' | 'expenses' | 'vouchers' | 'rentals' | 'journalEntries',
  prefix: string,
  year: number,
  voucherType?: VoucherType,
): Promise<string> {
  const yrStr = String(year)
  let maxSeq = 0
  const extract = (code?: string) => {
    if (!code) return
    const match = code.match(new RegExp(`^${prefix}-${yrStr}-(\\d+)$`))
    if (match) {
      const n = Number(match[1])
      if (n > maxSeq) maxSeq = n
    }
  }

  if (table === 'invoices') {
    const items = await db.invoices.toArray()
    items.forEach((i) => extract(i.invoiceNumber))
  } else if (table === 'expenses') {
    const items = await db.expenses.toArray()
    items.forEach((e) => extract(e.refNumber))
  } else if (table === 'vouchers') {
    const items = await db.vouchers.toArray()
    items.filter((v) => !voucherType || v.type === voucherType).forEach((v) => extract(v.voucherNumber))
  } else if (table === 'rentals') {
    const items = await db.rentals.toArray()
    items.forEach((r) => extract(r.orderNumber))
  } else {
    const items = await db.journalEntries.toArray()
    items.forEach((j) => extract(j.entryNumber))
  }
  return formatSequenceNumber(prefix, year, maxSeq + 1)
}

async function postJournalEntryInternal(params: {
  date: string
  description: string
  sourceType: JournalSourceType
  sourceId?: number
  sourceRef?: string
  lines: JournalLine[]
  settings: CompanySettings
}): Promise<number> {
  const validation = validateJournalLines(params.lines)
  if (!validation.valid) {
    throw new Error(validation.error ?? 'القيد المحاسبي غير صحيح.')
  }
  const year = Number(params.date.slice(0, 4)) || new Date().getFullYear()
  const entryNumber = await nextSequence('journalEntries', params.settings.journalPrefix, year)
  const id = await db.journalEntries.add({
    entryNumber,
    date: params.date,
    description: params.description,
    sourceType: params.sourceType,
    sourceId: params.sourceId,
    sourceRef: params.sourceRef,
    lines: params.lines.map((l) => ({
      ...l,
      debit: round2(l.debit),
      credit: round2(l.credit),
    })),
    totalDebit: validation.totalDebit,
    totalCredit: validation.totalCredit,
    createdAt: new Date().toISOString(),
  })
  return Number(id)
}

export async function createManualJournalEntry(input: {
  date: string
  description: string
  sourceRef?: string
  lines: Array<{ accountCode: string; debit: number; credit: number; memo?: string }>
}): Promise<number> {
  return db.transaction('rw', [db.settings, db.accounts, db.journalEntries], async () => {
    const settings = await getSettingsSafe()
    const accounts = await db.accounts.toArray()
    const accMap = new Map(accounts.map((a) => [a.code, a.nameAr]))
    const prepared: JournalLine[] = input.lines
      .filter((l) => l.debit > 0 || l.credit > 0)
      .map((l) => {
        const name = accMap.get(l.accountCode)
        if (!name) throw new Error(`رقم الحساب غير موجود: ${l.accountCode}`)
        return {
          accountCode: l.accountCode,
          accountName: name,
          debit: round2(l.debit),
          credit: round2(l.credit),
          memo: l.memo,
        }
      })

    return postJournalEntryInternal({
      date: input.date,
      description: input.description.trim() || 'قيد يومية يدوي',
      sourceType: 'manual',
      sourceRef: input.sourceRef?.trim() || undefined,
      lines: prepared,
      settings,
    })
  })
}

export interface CreateRentalInput {
  customerId: number
  containerId: number
  siteLocation: string
  driverName?: string
  vehiclePlate?: string
  deliveryDate: string
  expectedPickupDate: string
  basePrice: number
  extraTripsCount?: number
  extraTripPrice?: number
  notes?: string
}

export async function createRentalOrder(input: CreateRentalInput): Promise<number> {
  return db.transaction('rw', [db.settings, db.customers, db.containers, db.rentals], async () => {
    const settings = await getSettingsSafe()
    const customer = await db.customers.get(input.customerId)
    if (!customer) throw new Error('العميل غير موجود.')
    const container = await db.containers.get(input.containerId)
    if (!container) throw new Error('الحاوية غير موجودة.')
    if (container.status !== 'available') {
      throw new Error(`الحاوية ${container.code} غير متاحة حالياً.`)
    }

    const year = Number(input.deliveryDate.slice(0, 4)) || new Date().getFullYear()
    const orderNumber = await nextSequence('rentals', settings.rentalPrefix, year)

    const rentalId = await db.rentals.add({
      orderNumber,
      customerId: Number(customer.id),
      customerName: customer.name,
      containerId: Number(container.id),
      containerCode: container.code,
      sizeCode: container.sizeCode,
      sizeLabel: container.sizeLabel,
      siteLocation: input.siteLocation.trim(),
      driverName: input.driverName?.trim() || undefined,
      vehiclePlate: input.vehiclePlate?.trim() || undefined,
      deliveryDate: input.deliveryDate,
      expectedPickupDate: input.expectedPickupDate,
      basePrice: round2(input.basePrice),
      extraTripsCount: Math.max(0, Math.floor(input.extraTripsCount ?? 0)),
      extraTripPrice: round2(input.extraTripPrice ?? settings.defaultDumpTripPrice),
      status: 'active',
      notes: input.notes?.trim() || undefined,
      createdAt: new Date().toISOString(),
    })

    await db.containers.update(Number(container.id), {
      status: 'rented',
      currentSite: input.siteLocation.trim(),
      currentCustomerId: Number(customer.id),
      currentCustomerName: customer.name,
      currentRentalId: Number(rentalId),
    })

    return Number(rentalId)
  })
}

export async function completeRentalOrder(rentalId: number, pickupDate = todayISO()): Promise<void> {
  await db.transaction('rw', [db.rentals, db.containers], async () => {
    const rental = await db.rentals.get(rentalId)
    if (!rental) throw new Error('عقد التأجير غير موجود.')
    await db.rentals.update(rentalId, {
      status: 'completed',
      actualPickupDate: pickupDate,
    })
    const container = await db.containers.get(rental.containerId)
    if (container && container.currentRentalId === rentalId) {
      await db.containers.update(rental.containerId, {
        status: 'available',
        currentSite: undefined,
        currentCustomerId: undefined,
        currentCustomerName: undefined,
        currentRentalId: undefined,
      })
    }
  })
}

export async function cancelRentalOrder(rentalId: number): Promise<void> {
  await db.transaction('rw', [db.rentals, db.containers], async () => {
    const rental = await db.rentals.get(rentalId)
    if (!rental) throw new Error('عقد التأجير غير موجود.')
    await db.rentals.update(rentalId, { status: 'cancelled' })
    const container = await db.containers.get(rental.containerId)
    if (container && container.currentRentalId === rentalId) {
      await db.containers.update(rental.containerId, {
        status: 'available',
        currentSite: undefined,
        currentCustomerId: undefined,
        currentCustomerName: undefined,
        currentRentalId: undefined,
      })
    }
  })
}

export interface CreateInvoiceInput {
  invoiceType: InvoiceType
  issueDate: string
  dueDate: string
  customerId: number
  rentalOrderId?: number
  lines: Array<{
    description: string
    sizeLabel?: string
    quantity: number
    unitPrice: number
    revenueAccountCode: string
    taxable: boolean
  }>
  discount: number
  vatRate: number
  paymentMethod: PaymentMethod
  notes?: string
}

export async function createSalesInvoice(input: CreateInvoiceInput): Promise<number> {
  return db.transaction(
    'rw',
    [db.settings, db.accounts, db.customers, db.rentals, db.invoices, db.vouchers, db.journalEntries],
    async () => {
      const settings = await getSettingsSafe()
      const customer = await db.customers.get(input.customerId)
      if (!customer) throw new Error('العميل غير موجود.')
      if (!input.lines.length) throw new Error('أضف بنداً واحداً على الأقل للفاتورة.')

      const accounts = await db.accounts.toArray()
      const accMap = new Map(accounts.map((a) => [a.code, a.nameAr]))

      const computedLines: InvoiceLine[] = input.lines.map((l) => ({
        ...l,
        quantity: round2(l.quantity),
        unitPrice: round2(l.unitPrice),
        lineTotal: round2(l.quantity * l.unitPrice),
      }))
      const totals = computeInvoiceTotals(computedLines, input.discount, input.vatRate)
      if (totals.grandTotal <= 0) throw new Error('إجمالي الفاتورة يجب أن يكون أكبر من صفر.')

      const year = Number(input.issueDate.slice(0, 4)) || new Date().getFullYear()
      const invoiceNumber = await nextSequence('invoices', settings.invoicePrefix, year)
      const issueTime = nowTimeHMS()

      let rentalOrderNumber: string | undefined
      if (input.rentalOrderId) {
        const rental = await db.rentals.get(input.rentalOrderId)
        rentalOrderNumber = rental?.orderNumber
      }

      // Build balanced revenue lines (apply discount proportionally so Dr AR = Cr Revenue + Cr VAT)
      const discountRatio = totals.subtotal > 0 ? totals.discount / totals.subtotal : 0
      const revenueByAccount = new Map<string, number>()
      for (const l of computedLines) {
        const net = round2(l.lineTotal * (1 - discountRatio))
        revenueByAccount.set(
          l.revenueAccountCode,
          round2((revenueByAccount.get(l.revenueAccountCode) ?? 0) + net),
        )
      }
      // Reconcile any 0.01 rounding residual into the first revenue line
      const netRevenueTarget = round2(totals.grandTotal - totals.vatAmount)
      const currentRevSum = round2(Array.from(revenueByAccount.values()).reduce((s, v) => s + v, 0))
      const residual = round2(netRevenueTarget - currentRevSum)
      if (Math.abs(residual) > 0 && revenueByAccount.size > 0) {
        const firstKey = revenueByAccount.keys().next().value as string
        revenueByAccount.set(firstKey, round2((revenueByAccount.get(firstKey) ?? 0) + residual))
      }

      const jeLines: JournalLine[] = [
        {
          accountCode: CORE_ACCOUNTS.RECEIVABLES,
          accountName: accMap.get(CORE_ACCOUNTS.RECEIVABLES) ?? 'العملاء (ذمم مدينة)',
          debit: totals.grandTotal,
          credit: 0,
        },
      ]
      for (const [accCode, amount] of revenueByAccount.entries()) {
        if (amount <= 0) continue
        jeLines.push({
          accountCode: accCode,
          accountName: accMap.get(accCode) ?? 'إيرادات التأجير',
          debit: 0,
          credit: amount,
        })
      }
      if (totals.vatAmount > 0) {
        jeLines.push({
          accountCode: CORE_ACCOUNTS.VAT_OUTPUT,
          accountName: accMap.get(CORE_ACCOUNTS.VAT_OUTPUT) ?? 'ضريبة القيمة المضافة - مخرجات',
          debit: 0,
          credit: totals.vatAmount,
        })
      }

      const journalEntryId = await postJournalEntryInternal({
        date: input.issueDate,
        description: `فاتورة مبيعات ${invoiceNumber} - ${customer.name}`,
        sourceType: 'invoice',
        sourceRef: invoiceNumber,
        lines: jeLines,
        settings,
      })

      const isPaidImmediately = input.paymentMethod !== 'credit'
      const qrCodeData = buildZatcaTlvBase64({
        sellerName: settings.companyNameAr,
        vatNumber: settings.taxNumber,
        timestamp: `${input.issueDate}T${issueTime}Z`,
        totalWithVat: totals.grandTotal,
        vatAmount: totals.vatAmount,
      })

      const invoiceId = Number(
        await db.invoices.add({
          invoiceNumber,
          invoiceType: input.invoiceType,
          issueDate: input.issueDate,
          issueTime,
          dueDate: input.dueDate,
          customerId: Number(customer.id),
          customerName: customer.name,
          customerTaxNumber: customer.taxNumber,
          customerAddress: customer.address,
          rentalOrderId: input.rentalOrderId,
          rentalOrderNumber,
          lines: computedLines,
          subtotal: totals.subtotal,
          discount: totals.discount,
          taxableAmount: totals.taxableAmount,
          vatRate: input.vatRate,
          vatAmount: totals.vatAmount,
          grandTotal: totals.grandTotal,
          paidAmount: isPaidImmediately ? totals.grandTotal : 0,
          status: isPaidImmediately ? 'paid' : 'unpaid',
          initialPaymentMethod: input.paymentMethod,
          journalEntryId,
          notes: input.notes?.trim() || undefined,
          qrCodeData,
          createdAt: new Date().toISOString(),
        } satisfies Invoice),
      )

      if (input.rentalOrderId) {
        await db.rentals.update(input.rentalOrderId, { invoiceId, invoiceNumber })
      }

      if (isPaidImmediately) {
        const cashMethod = input.paymentMethod as CashPaymentMethod
        const cashAcc = paymentMethodToCashAccount(cashMethod)
        const vchNum = await nextSequence('vouchers', settings.receiptPrefix, year, 'receipt')
        const rcvJeId = await postJournalEntryInternal({
          date: input.issueDate,
          description: `سند قبض ${vchNum} - ${customer.name} (${invoiceNumber})`,
          sourceType: 'receipt',
          sourceRef: vchNum,
          lines: [
            {
              accountCode: cashAcc,
              accountName: accMap.get(cashAcc) ?? 'النقدية / البنك',
              debit: totals.grandTotal,
              credit: 0,
            },
            {
              accountCode: CORE_ACCOUNTS.RECEIVABLES,
              accountName: accMap.get(CORE_ACCOUNTS.RECEIVABLES) ?? 'العملاء (ذمم مدينة)',
              debit: 0,
              credit: totals.grandTotal,
            },
          ],
          settings,
        })
        await db.vouchers.add({
          voucherNumber: vchNum,
          type: 'receipt',
          date: input.issueDate,
          partyType: 'customer',
          partyId: Number(customer.id),
          partyName: customer.name,
          paymentMethod: cashMethod,
          cashAccountCode: cashAcc,
          counterAccountCode: CORE_ACCOUNTS.RECEIVABLES,
          amount: totals.grandTotal,
          referenceNo: invoiceNumber,
          linkedInvoiceId: invoiceId,
          description: `سداد فوري للفاتورة ${invoiceNumber}`,
          journalEntryId: rcvJeId,
          createdAt: new Date().toISOString(),
        })
      }

      return invoiceId
    },
  )
}

export async function cancelSalesInvoice(invoiceId: number): Promise<void> {
  await db.transaction('rw', [db.settings, db.invoices, db.journalEntries], async () => {
    const settings = await getSettingsSafe()
    const inv = await db.invoices.get(invoiceId)
    if (!inv) throw new Error('الفاتورة غير موجودة.')
    if (inv.status === 'cancelled') return
    if (inv.paidAmount > 0) {
      throw new Error('لا يمكن إلغاء فاتورة تم تحصيل مبالغ عليها قبل معالجة السندات المرتبطة.')
    }
    if (inv.journalEntryId) {
      const orig = await db.journalEntries.get(inv.journalEntryId)
      if (orig) {
        await postJournalEntryInternal({
          date: todayISO(),
          description: `قيد عكسي لإلغاء فاتورة ${inv.invoiceNumber}`,
          sourceType: 'reversal',
          sourceId: orig.id,
          sourceRef: inv.invoiceNumber,
          lines: orig.lines.map((l) => ({
            accountCode: l.accountCode,
            accountName: l.accountName,
            debit: l.credit,
            credit: l.debit,
          })),
          settings,
        })
      }
    }
    await db.invoices.update(invoiceId, { status: 'cancelled' })
  })
}

export interface CreateExpenseInput {
  date: string
  supplierId?: number
  supplierName: string
  supplierInvoiceNo?: string
  categoryAccountCode: string
  items: Array<{ description: string; quantity: number; unitPrice: number }>
  vatRate: number
  paymentMethod: PaymentMethod
  notes?: string
}

export async function createExpensePurchase(input: CreateExpenseInput): Promise<number> {
  return db.transaction(
    'rw',
    [db.settings, db.accounts, db.suppliers, db.expenses, db.vouchers, db.journalEntries],
    async () => {
      const settings = await getSettingsSafe()
      const accounts = await db.accounts.toArray()
      const accMap = new Map(accounts.map((a) => [a.code, a.nameAr]))
      const categoryName = accMap.get(input.categoryAccountCode)
      if (!categoryName) throw new Error('حساب المصروف غير موجود.')

      const preparedItems: ExpenseItem[] = input.items.map((it) => ({
        description: it.description.trim(),
        quantity: round2(it.quantity),
        unitPrice: round2(it.unitPrice),
        total: round2(it.quantity * it.unitPrice),
      }))
      const subtotal = round2(preparedItems.reduce((s, i) => s + i.total, 0))
      if (subtotal <= 0) throw new Error('قيمة المصروف يجب أن تكون أكبر من صفر.')

      const vatAmount = round2(subtotal * input.vatRate)
      const totalAmount = round2(subtotal + vatAmount)

      const year = Number(input.date.slice(0, 4)) || new Date().getFullYear()
      const refNumber = await nextSequence('expenses', settings.expensePrefix, year)

      const jeLines: JournalLine[] = [
        {
          accountCode: input.categoryAccountCode,
          accountName: categoryName,
          debit: subtotal,
          credit: 0,
        },
      ]
      if (vatAmount > 0) {
        jeLines.push({
          accountCode: CORE_ACCOUNTS.VAT_INPUT,
          accountName: accMap.get(CORE_ACCOUNTS.VAT_INPUT) ?? 'ضريبة القيمة المضافة - مدخلات',
          debit: vatAmount,
          credit: 0,
        })
      }
      jeLines.push({
        accountCode: CORE_ACCOUNTS.PAYABLES,
        accountName: accMap.get(CORE_ACCOUNTS.PAYABLES) ?? 'الموردون (ذمم دائنة)',
        debit: 0,
        credit: totalAmount,
      })

      const journalEntryId = await postJournalEntryInternal({
        date: input.date,
        description: `مصروف/مشتريات ${refNumber} - ${categoryName} (${input.supplierName})`,
        sourceType: 'expense',
        sourceRef: refNumber,
        lines: jeLines,
        settings,
      })

      const isPaidNow = input.paymentMethod !== 'credit'
      const expenseId = Number(
        await db.expenses.add({
          refNumber,
          date: input.date,
          supplierId: input.supplierId,
          supplierName: input.supplierName.trim(),
          supplierInvoiceNo: input.supplierInvoiceNo?.trim() || undefined,
          categoryAccountCode: input.categoryAccountCode,
          categoryName,
          items: preparedItems,
          subtotal,
          vatRate: input.vatRate,
          vatAmount,
          totalAmount,
          paidAmount: isPaidNow ? totalAmount : 0,
          paymentMethod: input.paymentMethod,
          status: isPaidNow ? 'paid' : 'unpaid',
          journalEntryId,
          notes: input.notes?.trim() || undefined,
          createdAt: new Date().toISOString(),
        }),
      )

      if (isPaidNow) {
        const cashMethod = input.paymentMethod as CashPaymentMethod
        const cashAcc = paymentMethodToCashAccount(cashMethod)
        const vchNum = await nextSequence('vouchers', settings.paymentPrefix, year, 'payment')
        const payJeId = await postJournalEntryInternal({
          date: input.date,
          description: `سند صرف ${vchNum} - ${input.supplierName} (${refNumber})`,
          sourceType: 'payment',
          sourceRef: vchNum,
          lines: [
            {
              accountCode: CORE_ACCOUNTS.PAYABLES,
              accountName: accMap.get(CORE_ACCOUNTS.PAYABLES) ?? 'الموردون (ذمم دائنة)',
              debit: totalAmount,
              credit: 0,
            },
            {
              accountCode: cashAcc,
              accountName: accMap.get(cashAcc) ?? 'النقدية / البنك',
              debit: 0,
              credit: totalAmount,
            },
          ],
          settings,
        })
        await db.vouchers.add({
          voucherNumber: vchNum,
          type: 'payment',
          date: input.date,
          partyType: input.supplierId ? 'supplier' : 'other',
          partyId: input.supplierId,
          partyName: input.supplierName.trim(),
          paymentMethod: cashMethod,
          cashAccountCode: cashAcc,
          counterAccountCode: CORE_ACCOUNTS.PAYABLES,
          amount: totalAmount,
          referenceNo: refNumber,
          linkedExpenseId: expenseId,
          description: `سداد فوري للمصروف ${refNumber}`,
          journalEntryId: payJeId,
          createdAt: new Date().toISOString(),
        })
      }

      return expenseId
    },
  )
}

export async function cancelExpensePurchase(expenseId: number): Promise<void> {
  await db.transaction('rw', [db.settings, db.expenses, db.journalEntries], async () => {
    const settings = await getSettingsSafe()
    const exp = await db.expenses.get(expenseId)
    if (!exp) throw new Error('المصروف غير موجود.')
    if (exp.status === 'cancelled') return
    if (exp.paidAmount > 0) {
      throw new Error('لا يمكن إلغاء مصروف مدفوع قبل معالجة سند الصرف المرتبط.')
    }
    if (exp.journalEntryId) {
      const orig = await db.journalEntries.get(exp.journalEntryId)
      if (orig) {
        await postJournalEntryInternal({
          date: todayISO(),
          description: `قيد عكسي لإلغاء مصروف ${exp.refNumber}`,
          sourceType: 'reversal',
          sourceId: orig.id,
          sourceRef: exp.refNumber,
          lines: orig.lines.map((l) => ({
            accountCode: l.accountCode,
            accountName: l.accountName,
            debit: l.credit,
            credit: l.debit,
          })),
          settings,
        })
      }
    }
    await db.expenses.update(expenseId, { status: 'cancelled' })
  })
}

export interface CreateVoucherInput {
  type: VoucherType
  date: string
  partyType: PartyType
  partyId?: number
  partyName: string
  paymentMethod: CashPaymentMethod
  counterAccountCode?: string
  amount: number
  referenceNo?: string
  linkedInvoiceId?: number
  linkedExpenseId?: number
  description: string
}

export async function createVoucher(input: CreateVoucherInput): Promise<number> {
  return db.transaction(
    'rw',
    [db.settings, db.accounts, db.invoices, db.expenses, db.vouchers, db.journalEntries],
    async () => {
      const amount = round2(input.amount)
      if (amount <= 0) throw new Error('مبلغ السند يجب أن يكون أكبر من صفر.')

      const settings = await getSettingsSafe()
      const accounts = await db.accounts.toArray()
      const accMap = new Map(accounts.map((a) => [a.code, a.nameAr]))
      const cashAccountCode = paymentMethodToCashAccount(input.paymentMethod)
      const counterAccountCode =
        input.counterAccountCode ??
        (input.type === 'receipt' ? CORE_ACCOUNTS.RECEIVABLES : CORE_ACCOUNTS.PAYABLES)

      const year = Number(input.date.slice(0, 4)) || new Date().getFullYear()
      const prefix = input.type === 'receipt' ? settings.receiptPrefix : settings.paymentPrefix
      const voucherNumber = await nextSequence('vouchers', prefix, year, input.type)

      const lines: JournalLine[] =
        input.type === 'receipt'
          ? [
              { accountCode: cashAccountCode, accountName: accMap.get(cashAccountCode) ?? 'النقدية / البنك', debit: amount, credit: 0 },
              { accountCode: counterAccountCode, accountName: accMap.get(counterAccountCode) ?? 'العملاء', debit: 0, credit: amount },
            ]
          : [
              { accountCode: counterAccountCode, accountName: accMap.get(counterAccountCode) ?? 'الموردون', debit: amount, credit: 0 },
              { accountCode: cashAccountCode, accountName: accMap.get(cashAccountCode) ?? 'النقدية / البنك', debit: 0, credit: amount },
            ]

      const journalEntryId = await postJournalEntryInternal({
        date: input.date,
        description: `${input.type === 'receipt' ? 'سند قبض' : 'سند صرف'} ${voucherNumber} - ${input.partyName}`,
        sourceType: input.type,
        sourceRef: voucherNumber,
        lines,
        settings,
      })

      if (input.type === 'receipt' && input.linkedInvoiceId) {
        const inv = await db.invoices.get(input.linkedInvoiceId)
        if (inv) {
          const newPaid = round2(inv.paidAmount + amount)
          const capped = Math.min(newPaid, inv.grandTotal)
          await db.invoices.update(input.linkedInvoiceId, {
            paidAmount: capped,
            status: capped + 0.01 >= inv.grandTotal ? 'paid' : 'partial',
          })
        }
      }

      if (input.type === 'payment' && input.linkedExpenseId) {
        const exp = await db.expenses.get(input.linkedExpenseId)
        if (exp) {
          const newPaid = round2(exp.paidAmount + amount)
          const capped = Math.min(newPaid, exp.totalAmount)
          await db.expenses.update(input.linkedExpenseId, {
            paidAmount: capped,
            status: capped + 0.01 >= exp.totalAmount ? 'paid' : 'partial',
          })
        }
      }

      const id = await db.vouchers.add({
        voucherNumber,
        type: input.type,
        date: input.date,
        partyType: input.partyType,
        partyId: input.partyId,
        partyName: input.partyName.trim(),
        paymentMethod: input.paymentMethod,
        cashAccountCode,
        counterAccountCode,
        amount,
        referenceNo: input.referenceNo?.trim() || undefined,
        linkedInvoiceId: input.linkedInvoiceId,
        linkedExpenseId: input.linkedExpenseId,
        description: input.description.trim(),
        journalEntryId,
        createdAt: new Date().toISOString(),
      })

      return Number(id)
    },
  )
}

export async function exportFullBackup(): Promise<BackupPayload> {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: await db.settings.toArray(),
    accounts: await db.accounts.toArray(),
    containerSizes: await db.containerSizes.toArray(),
    containers: await db.containers.toArray(),
    customers: await db.customers.toArray(),
    suppliers: await db.suppliers.toArray(),
    rentals: await db.rentals.toArray(),
    invoices: await db.invoices.toArray(),
    expenses: await db.expenses.toArray(),
    vouchers: await db.vouchers.toArray(),
    journalEntries: await db.journalEntries.toArray(),
  }
}

export async function restoreFullBackup(payload: BackupPayload): Promise<void> {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.accounts)) {
    throw new Error('ملف النسخة الاحتياطية غير صالح أو تالف.')
  }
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
      await Promise.all([
        db.settings.clear(),
        db.accounts.clear(),
        db.containerSizes.clear(),
        db.containers.clear(),
        db.customers.clear(),
        db.suppliers.clear(),
        db.rentals.clear(),
        db.invoices.clear(),
        db.expenses.clear(),
        db.vouchers.clear(),
        db.journalEntries.clear(),
      ])
      if (payload.settings?.length) await db.settings.bulkPut(payload.settings)
      if (payload.accounts?.length) await db.accounts.bulkPut(payload.accounts)
      if (payload.containerSizes?.length) await db.containerSizes.bulkPut(payload.containerSizes)
      if (payload.containers?.length) await db.containers.bulkPut(payload.containers)
      if (payload.customers?.length) await db.customers.bulkPut(payload.customers)
      if (payload.suppliers?.length) await db.suppliers.bulkPut(payload.suppliers)
      if (payload.rentals?.length) await db.rentals.bulkPut(payload.rentals)
      if (payload.invoices?.length) await db.invoices.bulkPut(payload.invoices)
      if (payload.expenses?.length) await db.expenses.bulkPut(payload.expenses)
      if (payload.vouchers?.length) await db.vouchers.bulkPut(payload.vouchers)
      if (payload.journalEntries?.length) await db.journalEntries.bulkPut(payload.journalEntries)
    },
  )
}

export async function resetToCleanCompanyStart(): Promise<void> {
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
      const currentSettings = await getSettingsSafe()
      await Promise.all([
        db.containers.clear(),
        db.customers.clear(),
        db.suppliers.clear(),
        db.rentals.clear(),
        db.invoices.clear(),
        db.expenses.clear(),
        db.vouchers.clear(),
        db.journalEntries.clear(),
      ])
      if ((await db.accounts.count()) === 0) {
        await db.accounts.bulkAdd(DEFAULT_ACCOUNTS)
      }
      if ((await db.containerSizes.count()) === 0) {
        await db.containerSizes.bulkAdd(DEFAULT_CONTAINER_SIZES)
      }
      await db.settings.put({
        ...currentSettings,
        hasDemoData: false,
        updatedAt: new Date().toISOString(),
      })
    },
  )
}
