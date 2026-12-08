export const PIX_KEY = 'jonasjosinoms@gmail.com'
export const PIX_NAME = 'JONAS JOSINO'
export const PIX_CITY = 'SAO PAULO'

function tlv(id: string, value: string) {
  const len = String(value.length).padStart(2, '0')
  return `${id}${len}${value}`
}

function crc16ccitt(data: string) {
  let crc = 0xFFFF
  for (let i = 0; i < data.length; i++) {
    crc ^= data.charCodeAt(i) << 8
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1)
      crc &= 0xFFFF
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function pixPayload(key = PIX_KEY, name = PIX_NAME, city = PIX_CITY) {
  const merchant = tlv('00', 'BR.GOV.BCB.PIX') + tlv('01', key)
  const body =
    tlv('00', '01') +
    tlv('26', merchant) +
    tlv('52', '0000') +
    tlv('53', '986') +
    tlv('58', 'BR') +
    tlv('59', name.slice(0, 25)) +
    tlv('60', city.slice(0, 15)) +
    tlv('62', tlv('05', '***')) +
    '6304'
  return body + crc16ccitt(body)
}

export function pixQrUrl(payload = pixPayload()) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&ecc=M&margin=8&data=${encodeURIComponent(payload)}`
}
