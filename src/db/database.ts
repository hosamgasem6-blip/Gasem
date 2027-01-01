import Dexie, { type Table } from 'dexie'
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

export class GasemDatabase extends Dexie {
  settings!: Table<CompanySettings, string>
  accounts!: Table<Account, number>
  containerSizes!: Table<ContainerSize, number>
  containers!: Table<Container, number>
  customers!: Table<Customer, number>
  suppliers!: Table<Supplier, number>
  rentals!: Table<RentalOrder, number>
  invoices!: Table<Invoice, number>
  expenses!: Table<ExpensePurchase, number>
  vouchers!: Table<Voucher, number>
  journalEntries!: Table<JournalEntry, number>

  constructor() {
    super('GasemAccountingDB')
    this.version(1).stores({
      settings: 'id',
      accounts: '++id, &code, type, parentCode',
      containerSizes: '++id, &code, isActive',
      containers: '++id, &code, sizeCode, status',
      customers: '++id, &code, name, phone, type',
      suppliers: '++id, &code, name, phone, category',
      rentals: '++id, &orderNumber, customerId, containerId, status, deliveryDate, expectedPickupDate',
      invoices: '++id, &invoiceNumber, customerId, status, issueDate, rentalOrderId',
      expenses: '++id, &refNumber, supplierId, categoryAccountCode, status, date',
      vouchers: '++id, &voucherNumber, type, partyType, partyId, date, linkedInvoiceId, linkedExpenseId',
      journalEntries: '++id, &entryNumber, date, sourceType, sourceId',
    })
  }
}

export const db = new GasemDatabase()
