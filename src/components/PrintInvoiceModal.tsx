import { useEffect, useState } from 'react'
import { Printer } from 'lucide-react'
import type { CompanySettings, Invoice } from '../types/models'
import { PAYMENT_STATUS_LABELS } from '../types/models'
import { formatDateAr, formatMoney, formatNumber } from '../utils/format'
import { generateQrDataUrl } from '../utils/zatcaQr'
import { Modal } from './ui'

export function PrintInvoiceModal({
  invoice,
  settings,
  onClose,
}: {
  invoice: Invoice
  settings: CompanySettings
  onClose: () => void
}) {
  const [qrSrc, setQrSrc] = useState<string>('')

  useEffect(() => {
    let active = true
    if (invoice.qrCodeData) {
      generateQrDataUrl(invoice.qrCodeData)
        .then((url) => {
          if (active) setQrSrc(url)
        })
        .catch(() => {})
    }
    return () => {
      active = false
    }
  }, [invoice.qrCodeData])

  const titleLabel =
    invoice.invoiceType === 'tax' ? 'فاتورة ضريبية | Tax Invoice' : 'فاتورة ضريبية مبسطة | Simplified Tax Invoice'

  return (
    <Modal
      title={`معاينة وطباعة الفاتورة — ${invoice.invoiceNumber}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            إغلاق
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={16} />
            طباعة / حفظ PDF
          </button>
        </>
      }
    >
      <div className="print-doc">
        <div className="print-doc-header">
          <div>
            <h2 style={{ fontSize: 20, color: '#0F6E5C', marginBottom: 4 }}>
              {settings.companyNameAr}
            </h2>
            {settings.companyNameEn && (
              <div className="ltr-text" style={{ fontSize: 13, color: '#555', marginBottom: 6 }}>
                {settings.companyNameEn}
              </div>
            )}
            <div style={{ fontSize: 12.5, color: '#333' }}>{settings.addressAr}</div>
            <div style={{ fontSize: 12.5, color: '#333' }}>
              هاتف: <span className="num">{settings.phone}</span>
              {settings.email ? ` | ${settings.email}` : ''}
            </div>
            <div style={{ fontSize: 12.5, color: '#333', marginTop: 4 }}>
              الرقم الضريبي (VAT): <strong className="num">{settings.taxNumber || '—'}</strong>
              {settings.crNumber ? (
                <>
                  {' '}
                  | السجل التجاري: <strong className="num">{settings.crNumber}</strong>
                </>
              ) : null}
            </div>
          </div>

          <div style={{ textAlign: 'left', flexShrink: 0 }}>
            <div
              style={{
                background: '#0F6E5C',
                color: '#fff',
                padding: '6px 14px',
                borderRadius: 6,
                fontWeight: 700,
                fontSize: 13.5,
                marginBottom: 8,
                textAlign: 'center',
              }}
            >
              {titleLabel}
            </div>
            <div style={{ fontSize: 13 }}>
              رقم الفاتورة: <strong className="num">{invoice.invoiceNumber}</strong>
            </div>
            <div style={{ fontSize: 13 }}>
              تاريخ الإصدار: <span className="num">{formatDateAr(invoice.issueDate)}</span>
            </div>
            <div style={{ fontSize: 13 }}>
              تاريخ الاستحقاق: <span className="num">{formatDateAr(invoice.dueDate)}</span>
            </div>
            {invoice.rentalOrderNumber && (
              <div style={{ fontSize: 13 }}>
                رقم عقد التأجير: <span className="num">{invoice.rentalOrderNumber}</span>
              </div>
            )}
          </div>
        </div>

        <div className="print-meta-grid">
          <div>
            <div style={{ fontWeight: 700, color: '#0F6E5C', marginBottom: 4 }}>بيانات العميل</div>
            <div dir="auto" style={{ fontWeight: 600, fontSize: 14 }}>
              {invoice.customerName}
            </div>
            {invoice.customerAddress && <div dir="auto">{invoice.customerAddress}</div>}
            {invoice.customerTaxNumber && (
              <div>
                الرقم الضريبي للعميل: <span className="num">{invoice.customerTaxNumber}</span>
              </div>
            )}
          </div>
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontWeight: 700, color: '#0F6E5C', marginBottom: 4 }}>حالة السداد</div>
            <div style={{ fontWeight: 700 }}>{PAYMENT_STATUS_LABELS[invoice.status]}</div>
            <div>
              المدفوع: <span className="num">{formatMoney(invoice.paidAmount, settings.currency)}</span>
            </div>
            <div>
              المتبقي:{' '}
              <strong className="num">
                {formatMoney(Math.max(0, invoice.grandTotal - invoice.paidAmount), settings.currency)}
              </strong>
            </div>
          </div>
        </div>

        <table className="data-table" style={{ border: '1px solid #ddd' }}>
          <thead>
            <tr>
              <th>#</th>
              <th>البيان / الخدمة (Description)</th>
              <th>المقاس</th>
              <th>الكمية</th>
              <th>سعر الوحدة</th>
              <th>ضريبة</th>
              <th>الإجمالي قبل الضريبة</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((line, idx) => (
              <tr key={idx}>
                <td className="num">{idx + 1}</td>
                <td dir="auto">{line.description}</td>
                <td>{line.sizeLabel || '—'}</td>
                <td className="num">{formatNumber(line.quantity)}</td>
                <td className="num">{formatMoney(line.unitPrice, settings.currency)}</td>
                <td>{line.taxable ? `${Math.round(invoice.vatRate * 100)}%` : '0%'}</td>
                <td className="num" style={{ fontWeight: 600 }}>
                  {formatMoney(line.lineTotal, settings.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="print-qr-block">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            {qrSrc && <img src={qrSrc} alt="ZATCA QR Code" className="print-qr-img" />}
            <div style={{ fontSize: 11.5, color: '#555', maxWidth: 260 }}>
              <div style={{ fontWeight: 700, color: '#17211E', marginBottom: 3 }}>
                رمز الاستجابة السريعة (ZATCA Phase 1)
              </div>
              يتضمن اسم المورد، الرقم الضريبي، التاريخ والوقت، إجمالي الفاتورة، ومبلغ ضريبة القيمة المضافة.
              {invoice.notes && (
                <div dir="auto" style={{ marginTop: 8, color: '#222' }}>
                  <strong>ملاحظات:</strong> {invoice.notes}
                </div>
              )}
            </div>
          </div>

          <div className="summary-box">
            <div className="summary-row">
              <span>المجموع قبل الضريبة</span>
              <span className="num">{formatMoney(invoice.subtotal, settings.currency)}</span>
            </div>
            {invoice.discount > 0 && (
              <div className="summary-row">
                <span>الخصم</span>
                <span className="num">-{formatMoney(invoice.discount, settings.currency)}</span>
              </div>
            )}
            <div className="summary-row">
              <span>الخاضع للضريبة</span>
              <span className="num">{formatMoney(invoice.taxableAmount, settings.currency)}</span>
            </div>
            <div className="summary-row">
              <span>ضريبة القيمة المضافة ({Math.round(invoice.vatRate * 100)}%)</span>
              <span className="num">{formatMoney(invoice.vatAmount, settings.currency)}</span>
            </div>
            <div className="summary-row total">
              <span>الإجمالي المستحق</span>
              <span className="num">{formatMoney(invoice.grandTotal, settings.currency)}</span>
            </div>
          </div>
        </div>

        <div className="print-signatures">
          <div>
            <div>المستلم / العميل</div>
            <div className="print-sig-line">الاسم والتوقيع</div>
          </div>
          <div>
            <div>السائق / التشغيل</div>
            <div className="print-sig-line">الاسم والتوقيع</div>
          </div>
          <div>
            <div>المحاسب / الختم</div>
            <div className="print-sig-line">التوقيع والختم الرسمي</div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
