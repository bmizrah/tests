// Draws the app icon (same design as public/favicon.svg) as PNG files for phones: home-screen icons and the
// notification icon + badge. Run once: node scripts/make-icons.cjs (no packages needed).
const fs = require('fs'), zlib = require('zlib'), path = require('path')

function png(n, pixel) {
  const raw = Buffer.alloc((n * 4 + 1) * n)
  const S = 4 // supersampling for smooth edges
  for (let y = 0; y < n; y++) {
    raw[y * (n * 4 + 1)] = 0
    for (let x = 0; x < n; x++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        const c = pixel(((x + (sx + 0.5) / S) / n) * 64, ((y + (sy + 0.5) / S) / n) * 64)
        if (c) { r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3] }
      }
      const o = y * (n * 4 + 1) + 1 + x * 4
      raw[o] = a ? r / a : 0; raw[o + 1] = a ? g / a : 0; raw[o + 2] = a ? b / a : 0; raw[o + 3] = (a / (S * S)) * 255
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, k) => { let c = k; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = (buf) => { let c = 0xffffffff; for (const v of buf) c = crcTable[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

// shapes in the 64×64 box of favicon.svg
const inRounded = (x, y, rx) => {
  const cx = Math.min(Math.max(x, rx), 64 - rx), cy = Math.min(Math.max(y, rx), 64 - rx)
  return x >= 0 && x <= 64 && y >= 0 && y <= 64 && (x - cx) ** 2 + (y - cy) ** 2 <= rx * rx
}
// house: roof from (14,32) up to (32,16) down to (50,32), walls to y=50
const inHouse = (x, y, k = 1) => {
  const [l, r, top, eave, bottom] = [32 - 18 * k, 32 + 18 * k, 32 - 16 * k, 32, 32 + 18 * k]
  if (x < l || x > r || y > bottom) return false
  if (y >= eave) return true
  const roofY = top + (Math.abs(x - 32) / (18 * k)) * (eave - top)
  return y >= roofY
}
const inDot = (x, y, cy = 38, r = 6) => (x - 32) ** 2 + (y - cy) ** 2 <= r * r

const INDIGO = [0x4f, 0x46, 0xe5, 1], WHITE = [255, 255, 255, 1], AMBER = [0xf5, 0x9e, 0x0b, 1]
const icon = (full) => (x, y) => {
  if (!full && !inRounded(x, y, 14)) return null
  if (inHouse(x, y) && inDot(x, y)) return AMBER
  if (inHouse(x, y)) return WHITE
  return INDIGO
}
// badge (Android status bar): white house on transparent, the dot cut out
const badge = (x, y) => (inHouse(x, y, 1.4) && !inDot(x, y, 40, 8) ? WHITE : null)

const out = path.join(__dirname, '..', 'public')
fs.writeFileSync(path.join(out, 'icon-192.png'), png(192, icon(false)))
fs.writeFileSync(path.join(out, 'icon-512.png'), png(512, icon(false)))
fs.writeFileSync(path.join(out, 'apple-touch-icon.png'), png(180, icon(true))) // iPhone rounds the corners itself
fs.writeFileSync(path.join(out, 'badge-72.png'), png(72, badge))
console.log('icons written')
