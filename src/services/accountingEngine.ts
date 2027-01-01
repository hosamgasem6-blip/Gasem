import type {
  Account,
  AccountType,
  ExpensePurchase,
  Invoice,
  JournalEntry,
  JournalLine,
  Voucher,
} from '../types/models'
import { CORE_ACCOUNTS } from '../types/models'
import { round2 } from '../utils/format'

export interface TrialBalanceRow {
  code: string
  nameAr: string
  nameEn?: string
  type: AccountType
  totalDebit: number
  totalCredit: number
  debitBalance: number
  creditBalance: number
  netBalance: number
}

export interface TrialBalanceReport {
  rows: TrialBalanceRow[]
  totalDebit: number
  totalCredit: number
  totalDebitBalance: number
  totalCreditBalance: number
  isBalanced: boolean
}

export interface StatementLine {
  accountCode: string
  nameAr: string
  nameEn?: string
  amount: number
}

export interface IncomeStatementReport {
  revenues: StatementLine[]
  expenses: StatementLine[]
  totalRevenue: number
  totalExpense: number
  netProfit: number
}

export interface BalanceSheetReport {
  assets: StatementLine[]
  liabilities: StatementLine[]
  equity: StatementLine[]
  currentPeriodNetProfit: number
  totalAssets: number
  totalLiabilities: number
  totalEquity: number
  totalLiabilitiesAndEquity: number
  isBalanced: boolean
}

export interface LedgerTransaction {
  entryId?: number
  entryNumber: string
  date: string
  description: string
  sourceType: JournalEntry['sourceType']
  sourceRef?: string
  debit: number
  credit: number
  runningBalance: number
}

export interface VatSummaryReport {
  salesTaxable: number
  outputVat: number
  purchasesTaxable: number
  inputVat: number
  netVatPayable: number
  invoiceCount: number
  expenseCount: number
}

export function validateJournalLines(lines: JournalLine[]): {
  valid: boolean
  totalDebit: number
  totalCredit: number
  error?: string
} {
  if (!lines.length || lines.length < 2) {
    return { valid: false, totalDebit: 0, totalCredit: 0, error: 'يجب أن يحتوي القيد على سطرين على الأقل.' }
  }
  const hasInvalidAmount = lines.some(
    (l) => !Number.isFinite(l.debit) || !Number.isFinite(l.credit) || l.debit < 0 || l.credit < 0,
  )
  if (hasInvalidAmount) {
    return { valid: false, totalDebit: 0, totalCredit: 0, error: 'المبالغ يجب أن تكون أرقاماً غير سالبة.' }
  }
  const totalDebit = round2(lines.reduce((sum, l) => sum + l.debit, 0))
  const totalCredit = round2(lines.reduce((sum, l) => sum + l.credit, 0))
  if (totalDebit <= 0 || totalCredit <= 0) {
    return { valid: false, totalDebit, totalCredit, error: 'إجمالي القيد يجب أن يكون أكبر من صفر.' }
  }
  if (Math.abs(totalDebit - totalCredit) >= 0.005) {
    return {
      valid: false,
      totalDebit,
      totalCredit,
      error: `القيد غير متوازن (المدين: ${totalDebit.toFixed(2)}، الدائن: ${totalCredit.toFixed(2)}).`,
    }
  }
  return { valid: true, totalDebit, totalCredit }
}

export function filterEntriesByDate(
  entries: JournalEntry[],
  fromDate?: string,
  toDate?: string,
): JournalEntry[] {
  return entries.filter((entry) => {
    if (fromDate && entry.date < fromDate) return false
    if (toDate && entry.date > toDate) return false
    return true
  })
}

export function computeTrialBalance(
  accounts: Account[],
  entries: JournalEntry[],
  fromDate?: string,
  toDate?: string,
): TrialBalanceReport {
  const filtered = filterEntriesByDate(entries, fromDate, toDate)
  const totals = new Map<string, { debit: number; credit: number }>()

  for (const entry of filtered) {
    for (const line of entry.lines) {
      const current = totals.get(line.accountCode) ?? { debit: 0, credit: 0 }
      current.debit = round2(current.debit + line.debit)
      current.credit = round2(current.credit + line.credit)
      totals.set(line.accountCode, current)
    }
  }

  const rows: TrialBalanceRow[] = []
  for (const acc of accounts) {
    if (!acc.isPostable) continue
    const t = totals.get(acc.code) ?? { debit: 0, credit: 0 }
    if (t.debit === 0 && t.credit === 0) continue

    const diff = round2(t.debit - t.credit)
    const debitBalance = diff > 0 ? diff : 0
    const creditBalance = diff < 0 ? Math.abs(diff) : 0
    const netBalance =
      acc.normalBalance === 'debit' ? round2(t.debit - t.credit) : round2(t.credit - t.debit)

    rows.push({
      code: acc.code,
      nameAr: acc.nameAr,
      nameEn: acc.nameEn,
      type: acc.type,
      totalDebit: t.debit,
      totalCredit: t.credit,
      debitBalance,
      creditBalance,
      netBalance,
    })
  }

  rows.sort((a, b) => a.code.localeCompare(b.code))

  const totalDebit = round2(rows.reduce((s, r) => s + r.totalDebit, 0))
  const totalCredit = round2(rows.reduce((s, r) => s + r.totalCredit, 0))
  const totalDebitBalance = round2(rows.reduce((s, r) => s + r.debitBalance, 0))
  const totalCreditBalance = round2(rows.reduce((s, r) => s + r.creditBalance, 0))

  return {
    rows,
    totalDebit,
    totalCredit,
    totalDebitBalance,
    totalCreditBalance,
    isBalanced: Math.abs(totalDebitBalance - totalCreditBalance) < 0.01,
  }
}

export function computeIncomeStatement(
  accounts: Account[],
  entries: JournalEntry[],
  fromDate?: string,
  toDate?: string,
): IncomeStatementReport {
  const tb = computeTrialBalance(accounts, entries, fromDate, toDate)
  const revenues: StatementLine[] = tb.rows
    .filter((r) => r.type === 'revenue')
    .map((r) => ({ accountCode: r.code, nameAr: r.nameAr, nameEn: r.nameEn, amount: r.netBalance }))
  const expenses: StatementLine[] = tb.rows
    .filter((r) => r.type === 'expense')
    .map((r) => ({ accountCode: r.code, nameAr: r.nameAr, nameEn: r.nameEn, amount: r.netBalance }))

  const totalRevenue = round2(revenues.reduce((s, r) => s + r.amount, 0))
  const totalExpense = round2(expenses.reduce((s, e) => s + e.amount, 0))
  return {
    revenues,
    expenses,
    totalRevenue,
    totalExpense,
    netProfit: round2(totalRevenue - totalExpense),
  }
}

export function computeBalanceSheet(
  accounts: Account[],
  entries: JournalEntry[],
  asOfDate?: string,
): BalanceSheetReport {
  const tb = computeTrialBalance(accounts, entries, undefined, asOfDate)
  const income = computeIncomeStatement(accounts, entries, undefined, asOfDate)

  const assets: StatementLine[] = tb.rows
    .filter((r) => r.type === 'asset')
    .map((r) => ({ accountCode: r.code, nameAr: r.nameAr, nameEn: r.nameEn, amount: r.netBalance }))
  const liabilities: StatementLine[] = tb.rows
    .filter((r) => r.type === 'liability')
    .map((r) => ({ accountCode: r.code, nameAr: r.nameAr, nameEn: r.nameEn, amount: r.netBalance }))
  const equity: StatementLine[] = tb.rows
    .filter((r) => r.type === 'equity')
    .map((r) => ({ accountCode: r.code, nameAr: r.nameAr, nameEn: r.nameEn, amount: r.netBalance }))

  const totalAssets = round2(assets.reduce((s, a) => s + a.amount, 0))
  const totalLiabilities = round2(liabilities.reduce((s, l) => s + l.amount, 0))
  const equityBeforeProfit = round2(equity.reduce((s, q) => s + q.amount, 0))
  const totalEquity = round2(equityBeforeProfit + income.netProfit)
  const totalLiabilitiesAndEquity = round2(totalLiabilities + totalEquity)

  return {
    assets,
    liabilities,
    equity,
    currentPeriodNetProfit: income.netProfit,
    totalAssets,
    totalLiabilities,
    totalEquity,
    totalLiabilitiesAndEquity,
    isBalanced: Math.abs(totalAssets - totalLiabilitiesAndEquity) < 0.01,
  }
}

export function computeAccountBalanceMap(
  accounts: Account[],
  entries: JournalEntry[],
  asOfDate?: string,
): Map<string, number> {
  const tb = computeTrialBalance(accounts, entries, undefined, asOfDate)
  const map = new Map<string, number>()
  for (const acc of accounts) {
    map.set(acc.code, 0)
  }
  for (const row of tb.rows) {
    map.set(row.code, row.netBalance)
  }
  return map
}

export function computeAccountLedger(
  account: Account,
  entries: JournalEntry[],
  fromDate?: string,
  toDate?: string,
): { openingBalance: number; transactions: LedgerTransaction[]; closingBalance: number } {
  const sorted = [...entries].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date)
    return (a.id ?? 0) - (b.id ?? 0)
  })

  let openingBalance = 0
  let running = 0
  const transactions: LedgerTransaction[] = []

  for (const entry of sorted) {
    const matchedLines = entry.lines.filter((l) => l.accountCode === account.code)
    if (!matchedLines.length) continue
    const debit = round2(matchedLines.reduce((s, l) => s + l.debit, 0))
    const credit = round2(matchedLines.reduce((s, l) => s + l.credit, 0))
    const delta =
      account.normalBalance === 'debit' ? round2(debit - credit) : round2(credit - debit)

    if (fromDate && entry.date < fromDate) {
      openingBalance = round2(openingBalance + delta)
      running = openingBalance
      continue
    }
    if (toDate && entry.date > toDate) {
      continue
    }
    running = round2(running + delta)
    transactions.push({
      entryId: entry.id,
      entryNumber: entry.entryNumber,
      date: entry.date,
      description: entry.description,
      sourceType: entry.sourceType,
      sourceRef: entry.sourceRef,
      debit,
      credit,
      runningBalance: running,
    })
  }

  return { openingBalance, transactions, closingBalance: running }
}

export function computeVatSummary(
  invoices: Invoice[],
  expenses: ExpensePurchase[],
  fromDate?: string,
  toDate?: string,
): VatSummaryReport {
  const activeInvoices = invoices.filter((inv) => {
    if (inv.status === 'cancelled') return false
    if (fromDate && inv.issueDate < fromDate) return false
    if (toDate && inv.issueDate > toDate) return false
    return true
  })

  const activeExpenses = expenses.filter((exp) => {
    if (exp.status === 'cancelled') return false
    if (fromDate && exp.date < fromDate) return false
    if (toDate && exp.date > toDate) return false
    return true
  })

  const salesTaxable = round2(activeInvoices.reduce((s, i) => s + (i.vatAmount > 0 ? i.taxableAmount : 0), 0))
  const outputVat = round2(activeInvoices.reduce((s, i) => s + i.vatAmount, 0))
  const purchasesTaxable = round2(activeExpenses.reduce((s, e) => s + (e.vatAmount > 0 ? e.subtotal : 0), 0))
  const inputVat = round2(activeExpenses.reduce((s, e) => s + e.vatAmount, 0))

  return {
    salesTaxable,
    outputVat,
    purchasesTaxable,
    inputVat,
    netVatPayable: round2(outputVat - inputVat),
    invoiceCount: activeInvoices.length,
    expenseCount: activeExpenses.length,
  }
}

export function computeCustomerBalance(
  customerId: number,
  invoices: Invoice[],
  vouchers: Voucher[],
): number {
  const invoiced = invoices
    .filter((i) => i.customerId === customerId && i.status !== 'cancelled')
    .reduce((s, i) => s + i.grandTotal, 0)
  const received = vouchers
    .filter((v) => v.type === 'receipt' && v.partyType === 'customer' && v.partyId === customerId)
    .reduce((s, v) => s + v.amount, 0)
  return round2(invoiced - received)
}

export function computeSupplierBalance(
  supplierId: number,
  expenses: ExpensePurchase[],
  vouchers: Voucher[],
): number {
  const billed = expenses
    .filter((e) => e.supplierId === supplierId && e.status !== 'cancelled')
    .reduce((s, e) => s + e.totalAmount, 0)
  const paid = vouchers
    .filter((v) => v.type === 'payment' && v.partyType === 'supplier' && v.partyId === supplierId)
    .reduce((s, v) => s + v.amount, 0)
  return round2(billed - paid)
}

export function computeInvoiceTotals(
  lines: Array<{ quantity: number; unitPrice: number; taxable: boolean }>,
  discount: number,
  vatRate: number,
): {
  subtotal: number
  discount: number
  taxableAmount: number
  vatAmount: number
  grandTotal: number
} {
  const subtotal = round2(lines.reduce((s, l) => s + round2(l.quantity * l.unitPrice), 0))
  const safeDiscount = Math.min(Math.max(0, round2(discount)), subtotal)
  const taxableRaw = lines.reduce(
    (s, l) => (l.taxable ? s + round2(l.quantity * l.unitPrice) : s),
    0,
  )
  const discountRatio = subtotal > 0 ? safeDiscount / subtotal : 0
  const taxableAmount = round2(Math.max(0, taxableRaw * (1 - discountRatio)))
  const nonTaxableNet = round2(subtotal - safeDiscount - taxableAmount)
  const vatAmount = round2(taxableAmount * vatRate)
  const grandTotal = round2(taxableAmount + nonTaxableNet + vatAmount)
  return {
    subtotal,
    discount: safeDiscount,
    taxableAmount: round2(taxableAmount),
    vatAmount,
    grandTotal,
  }
}

export function paymentMethodToCashAccount(method: 'cash' | 'bank' | 'mada' | 'cheque'): string {
  return method === 'cash' ? CORE_ACCOUNTS.CASH : CORE_ACCOUNTS.BANK
}

export function computeMonthlyCashflowSeries(
  entries: JournalEntry[],
  monthsCount = 6,
): Array<{ month: string; revenue: number; expense: number; profit: number }> {
  const now = new Date()
  const months: string[] = []
  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }

  return months.map((ym) => {
    const monthEntries = entries.filter((e) => e.date.startsWith(ym))
    let revenue = 0
    let expense = 0
    for (const e of monthEntries) {
      for (const l of e.lines) {
        if (l.accountCode.startsWith('4')) {
          revenue = round2(revenue + l.credit - l.debit)
        } else if (l.accountCode.startsWith('5')) {
          expense = round2(expense + l.debit - l.credit)
        }
      }
    }
    return {
      month: ym,
      revenue: round2(revenue),
      expense: round2(expense),
      profit: round2(revenue - expense),
    }
  })
}
