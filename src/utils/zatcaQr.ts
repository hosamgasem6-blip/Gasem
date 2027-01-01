import QRCode from 'qrcode'

export interface ZatcaQrInput {
  sellerName: string
  vatNumber: string
  timestamp: string
  totalWithVat: number
  vatAmount: number
}

function encodeTlvField(tag: number, value: string): Uint8Array {
  const encoder = new TextEncoder()
  const valueBytes = encoder.encode(value)
  const tlv = new Uint8Array(2 + valueBytes.length)
  tlv[0] = tag
  tlv[1] = valueBytes.length
  tlv.set(valueBytes, 2)
  return tlv
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

/**
 * Encodes ZATCA Phase 1 mandatory fields (Tags 1..5) into TLV Base64 string.
 */
export function buildZatcaTlvBase64(input: ZatcaQrInput): string {
  const fields = [
    encodeTlvField(1, input.sellerName || 'Gasem'),
    encodeTlvField(2, input.vatNumber || '000000000000000'),
    encodeTlvField(3, input.timestamp),
    encodeTlvField(4, input.totalWithVat.toFixed(2)),
    encodeTlvField(5, input.vatAmount.toFixed(2)),
  ]
  const totalLen = fields.reduce((acc, f) => acc + f.length, 0)
  const combined = new Uint8Array(totalLen)
  let offset = 0
  for (const field of fields) {
    combined.set(field, offset)
    offset += field.length
  }
  return bytesToBase64(combined)
}

export async function generateQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 180,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#14211F',
      light: '#FFFFFF',
    },
  })
}
