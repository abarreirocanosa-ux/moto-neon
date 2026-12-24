// Deterministic grayscale asphalt, stored as an 8-bit deflated PNG.
import { crc32, deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
const n = 768,
  rows = Buffer.alloc(n * (n + 1))
let seed = 314
function rnd() {
  return (seed = (seed * 16807) % 2147483647) / 2147483647
}
for (let y = 0; y < n; y++)
  for (let x = 0; x < n; x++) {
    const fine = rnd() + rnd() + rnd() - 1.5
    const mottle =
      5 *
        Math.sin(
          ((2 * Math.PI * x) / n) * 5 + Math.cos((6 * Math.PI * y) / n),
        ) +
      3 * Math.cos((2 * Math.PI * (x * 13 + y * 9)) / n)
    rows[y * (n + 1) + x + 1] = Math.round(104 + fine * 31 + mottle)
  }
for (let j = 0; j < 41; j++) {
  const x = Math.floor(rnd() * (n - 6)),
    y = Math.floor(rnd() * n),
    len = 10 + Math.floor(rnd() * 210)
  for (let a = 0; a < len; a++)
    for (let b = 0; b < 5; b++)
      rows[((y + a) % n) * (n + 1) + x + b + 1] -= Math.round(
        11 * Math.sin((a * Math.PI) / len),
      )
}
function int(v) {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(v)
  return b
}
function chunk(type, data) {
  const payload = Buffer.concat([Buffer.from(type), data])
  return Buffer.concat([int(data.length), payload, int(crc32(payload))])
}
writeFileSync(
  'public/asphalt.png',
  Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk(
      'IHDR',
      Buffer.concat([int(n), int(n), Buffer.from([8, 0, 0, 0, 0])]),
    ),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]),
)
