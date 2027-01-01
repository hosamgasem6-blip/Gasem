import { Printer } from 'lucide-react'
import type { CompanySettings, Voucher } from '../types/models'
import { PAYMENT_METHOD_LABELS } from '../types/models'
import { formatDateAr, formatMoney } from '../utils/format'
import { Modal } from './ui'

export function PrintVoucherModal({
  voucher,
  settings,
  onClose,
}: {
  voucher: Voucher
  settings: CompanySettings
  onClose: () => void
}) {
  const isReceipt = voucher.type === 'receipt'
  return (
    <Modal
      title={`معاينة وطباعة ${isReceipt ? 'سند القبض' : 'سند الصرف'} — ${voucher.voucherNumber}`}
      onClose={onClose}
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
            <h2 style={{ fontSize: 19, color: '#0F6E5C' }}>{settings.companyNameAr}</h2>
            <div style={{ fontSize: 12.5, color: '#555' }}>{settings.addressAr}</div>
            <div style={{ fontSize: 12.5, color: '#555' }}>
              هاتف: <span className="num">{settings.phone}</span>
            </div>
          </div>
          <div style={{ textAlign: 'left' }}>
            <div
              style={{
                background: isReceipt ? '#0F6E5C' : '#C47B1B',
                color: '#fff',
                padding: '6px 16px',
                borderRadius: 6,
                fontWeight: 700,
                marginBottom: 6,
              }}
            >
              {isReceipt ? 'سند قبض | Receipt Voucher' : 'سند صرف | Payment Voucher'}
            </div>
            <div>
              الرقم: <strong className="num">{voucher.voucherNumber}</strong>
            </div>
            <div>
              التاريخ: <span className="num">{formatDateAr(voucher.date)}</span>
            </div>
          </div>
        </div>

        <div className="print-meta-grid">
          <div>
            <div style={{ color: '#666', fontSize: 12 }}>
              {isReceipt ? 'استلمنا من السادة / السيد:' : 'اصرفوا إلى السادة / السيد:'}
            </div>
            <div dir="auto" style={{ fontWeight: 700, fontSize: 15, marginTop: 2 }}>
              {voucher.partyName}
            </div>
          </div>
          <div style={{ textAlign: 'left' }}>
            <div style={{ color: '#666', fontSize: 12 }}>المبلغ</div>
            <div
              className="num"
              style={{ fontWeight: 700, fontSize: 20, color: isReceipt ? '#0F6E5C' : '#B9382C' }}
            >
              {formatMoney(voucher.amount, settings.currency)}
            </div>
          </div>
          <div>
            <div style={{ color: '#666', fontSize: 12 }}>طريقة الدفع</div>
            <div style={{ fontWeight: 600 }}>{PAYMENT_METHOD_LABELS[voucher.paymentMethod]}</div>
          </div>
          <div style={{ textAlign: 'left' }}>
            <div style={{ color: '#666', fontSize: 12 }}>المرجع</div>
            <div className="num" style={{ fontWeight: 600 }}>
              {voucher.referenceNo || '—'}
            </div>
          </div>
          <div style={{ gridColumn: '1 / -1', borderTop: '1px solid #E1E5DF', paddingTop: 8 }}>
            <div style={{ color: '#666', fontSize: 12 }}>وذلك مقابل / البيان:</div>
            <div dir="auto" style={{ fontWeight: 600, marginTop: 2 }}>
              {voucher.description}
            </div>
          </div>
        </div>

        <div className="print-signatures">
          <div>
            <div>{isReceipt ? 'المُسلِّم' : 'المستلم'}</div>
            <div className="print-sig-line">الاسم والتوقيع</div>
          </div>
          <div>
            <div>أمين الصندوق / المحاسب</div>
            <div className="print-sig-line">التوقيع</div>
          </div>
          <div>
            <div>الاعتماد</div>
            <div className="print-sig-line">المدير العام</div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
