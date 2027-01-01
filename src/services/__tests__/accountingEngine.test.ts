import { describe, expect, it } from 'vitest'
import { DEFAULT_ACCOUNTS } from '../../db/seed'
import type { ExpensePurchase, Invoice, JournalEntry, Voucher } from '../../types/models'
import { CORE_ACCOUNTS } from '../../types/models'
import { buildZatcaTlvBase64 } from '../../utils/zatcaQr'
import {
  computeBalanceSheet,
  computeCustomerBalance,
  computeIncomeStatement,
  computeInvoiceTotals,
  computeSupplierBalance,
  computeTrialBalance,
  computeVatSummary,
  validateJournalLines,
} from '../accountingEngine'

describe('Double-entry accounting engine', () => {
  it('validates balanced journal entries and rejects unbalanced ones', () => {
    expect(
      validateJournalLines([
        { accountCode: CORE_ACCOUNTS.CASH, accountName: 'الصندوق', debit: 1000, credit: 0 },
        { accountCode: CORE_ACCOUNTS.CAPITAL, accountName: 'رأس المال', debit: 0, credit: 1000 },
      ]).valid,
    ).toBe(true)

    expect(
      validateJournalLines([
        { accountCode: CORE_ACCOUNTS.CASH, accountName: 'الصندوق', debit: 1000, credit: 0 },
        { accountCode: CORE_ACCOUNTS.CAPITAL, accountName: 'رأس المال', debit: 0, credit: 900 },
      ]).valid,
    ).toBe(false)

    expect(
      validateJournalLines([
        { accountCode: CORE_ACCOUNTS.CASH, accountName: 'الصندوق', debit: 500, credit: 0 },
      ]).valid,
    ).toBe(false)
  })

  it('computes invoice VAT totals accurately with discount and mixed lines', () => {
    const totals = computeInvoiceTotals(
      [
        { quantity: 2, unitPrice: 750, taxable: true }, // 1500
        { quantity: 1, unitPrice: 350, taxable: true }, // 350
      ],
      100,
      0.15,
    )
    expect(totals.subtotal).toBe(1850)
    expect(totals.discount).toBe(100)
    expect(totals.taxableAmount).toBe(1750)
    expect(totals.vatAmount).toBe(262.5)
    expect(totals.grandTotal).toBe(2012.5)

    const mixed = computeInvoiceTotals(
      [
        { quantity: 1, unitPrice: 1000, taxable: true },
        { quantity: 1, unitPrice: 200, taxable: false },
      ],
      0,
      0.15,
    )
    expect(mixed.subtotal).toBe(1200)
    expect(mixed.taxableAmount).toBe(1000)
    expect(mixed.vatAmount).toBe(150)
    expect(mixed.grandTotal).toBe(1350)
  })

  it('maintains balanced Trial Balance, Income Statement, and Balance Sheet', () => {
    const entries: JournalEntry[] = [
      {
        id: 1,
        entryNumber: 'JE-2027-0001',
        date: '2027-01-01',
        description: 'Opening capital',
        sourceType: 'opening',
        lines: [
          { accountCode: CORE_ACCOUNTS.BANK, accountName: 'البنك', debit: 50000, credit: 0 },
          { accountCode: CORE_ACCOUNTS.CONTAINERS_ASSET, accountName: 'الحاويات', debit: 75000, credit: 0 },
          { accountCode: CORE_ACCOUNTS.CAPITAL, accountName: 'رأس المال', debit: 0, credit: 125000 },
        ],
        totalDebit: 125000,
        totalCredit: 125000,
        createdAt: '2027-01-01T00:00:00Z',
      },
      {
        id: 2,
        entryNumber: 'JE-2027-0002',
        date: '2027-01-02',
        description: '20Y Container Rental Invoice',
        sourceType: 'invoice',
        lines: [
          { accountCode: CORE_ACCOUNTS.RECEIVABLES, accountName: 'العملاء', debit: 1150, credit: 0 },
          { accountCode: CORE_ACCOUNTS.RENTAL_20Y_REVENUE, accountName: 'إيراد 20 ياردة', debit: 0, credit: 1000 },
          { accountCode: CORE_ACCOUNTS.VAT_OUTPUT, accountName: 'ضريبة مخرجات', debit: 0, credit: 150 },
        ],
        totalDebit: 1150,
        totalCredit: 1150,
        createdAt: '2027-01-02T00:00:00Z',
      },
      {
        id: 3,
        entryNumber: 'JE-2027-0003',
        date: '2027-01-03',
        description: 'Diesel expense',
        sourceType: 'expense',
        lines: [
          { accountCode: CORE_ACCOUNTS.FUEL_EXPENSE, accountName: 'وقود', debit: 400, credit: 0 },
          { accountCode: CORE_ACCOUNTS.VAT_INPUT, accountName: 'ضريبة مدخلات', debit: 60, credit: 0 },
          { accountCode: CORE_ACCOUNTS.PAYABLES, accountName: 'الموردون', debit: 0, credit: 460 },
        ],
        totalDebit: 460,
        totalCredit: 460,
        createdAt: '2027-01-03T00:00:00Z',
      },
    ]

    const tb = computeTrialBalance(DEFAULT_ACCOUNTS, entries)
    expect(tb.isBalanced).toBe(true)
    expect(tb.totalDebitBalance).toBe(tb.totalCreditBalance)

    const income = computeIncomeStatement(DEFAULT_ACCOUNTS, entries)
    expect(income.totalRevenue).toBe(1000)
    expect(income.totalExpense).toBe(400)
    expect(income.netProfit).toBe(600)

    const bs = computeBalanceSheet(DEFAULT_ACCOUNTS, entries)
    expect(bs.isBalanced).toBe(true)
    expect(bs.totalAssets).toBe(126210) // Bank 50000 + Containers 75000 + AR 1150 + VAT In 60
    expect(bs.totalLiabilities).toBe(610) // AP 460 + VAT Out 150
    expect(bs.totalEquity).toBe(125600) // Capital 125000 + Profit 600
    expect(bs.totalAssets).toBe(bs.totalLiabilitiesAndEquity)
  })

  it('computes VAT summary and party balances accurately', () => {
    const invoices: Invoice[] = [
      {
        id: 1,
        invoiceNumber: 'INV-2027-0001',
        invoiceType: 'tax',
        issueDate: '2027-01-02',
        issueTime: '10:00:00',
        dueDate: '2027-01-17',
        customerId: 10,
        customerName: 'عميل أ',
        lines: [],
        subtotal: 1000,
        discount: 0,
        taxableAmount: 1000,
        vatRate: 0.15,
        vatAmount: 150,
        grandTotal: 1150,
        paidAmount: 500,
        status: 'partial',
        createdAt: '',
      },
    ]
    const expenses: ExpensePurchase[] = [
      {
        id: 1,
        refNumber: 'EXP-2027-0001',
        date: '2027-01-03',
        supplierId: 20,
        supplierName: 'مورد ب',
        categoryAccountCode: CORE_ACCOUNTS.FUEL_EXPENSE,
        categoryName: 'وقود',
        items: [],
        subtotal: 400,
        vatRate: 0.15,
        vatAmount: 60,
        totalAmount: 460,
        paidAmount: 200,
        paymentMethod: 'credit',
        status: 'partial',
        createdAt: '',
      },
    ]
    const vouchers: Voucher[] = [
      {
        id: 1,
        voucherNumber: 'RCV-2027-0001',
        type: 'receipt',
        date: '2027-01-04',
        partyType: 'customer',
        partyId: 10,
        partyName: 'عميل أ',
        paymentMethod: 'bank',
        cashAccountCode: CORE_ACCOUNTS.BANK,
        counterAccountCode: CORE_ACCOUNTS.RECEIVABLES,
        amount: 500,
        description: '',
        createdAt: '',
      },
      {
        id: 2,
        voucherNumber: 'PAY-2027-0001',
        type: 'payment',
        date: '2027-01-04',
        partyType: 'supplier',
        partyId: 20,
        partyName: 'مورد ب',
        paymentMethod: 'cash',
        cashAccountCode: CORE_ACCOUNTS.CASH,
        counterAccountCode: CORE_ACCOUNTS.PAYABLES,
        amount: 200,
        description: '',
        createdAt: '',
      },
    ]

    const vat = computeVatSummary(invoices, expenses)
    expect(vat.outputVat).toBe(150)
    expect(vat.inputVat).toBe(60)
    expect(vat.netVatPayable).toBe(90)

    expect(computeCustomerBalance(10, invoices, vouchers)).toBe(650)
    expect(computeSupplierBalance(20, expenses, vouchers)).toBe(260)
  })

  it('encodes ZATCA Phase 1 TLV Base64 QR fields correctly', () => {
    const b64 = buildZatcaTlvBase64({
      sellerName: 'شركة قاسم',
      vatNumber: '310123456700003',
      timestamp: '2027-01-01T10:00:00Z',
      totalWithVat: 1150,
      vatAmount: 150,
    })

    const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const decoder = new TextDecoder()
    const fields = new Map<number, string>()
    let idx = 0
    while (idx < raw.length) {
      const tag = raw[idx]
      const len = raw[idx + 1]
      const val = decoder.decode(raw.slice(idx + 2, idx + 2 + len))
      fields.set(tag, val)
      idx += 2 + len
    }
    expect(fields.get(1)).toBe('شركة قاسم')
    expect(fields.get(2)).toBe('310123456700003')
    expect(fields.get(3)).toBe('2027-01-01T10:00:00Z')
    expect(fields.get(4)).toBe('1150.00')
    expect(fields.get(5)).toBe('150.00')
  })
})
