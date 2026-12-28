// Защита от случайной публикации копии базы. Ключ шифрования остаётся на компьютере.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
const path = (process.env.PRANA_DB || 'prana.sqlite') + '.key'
const local = process.env.PRANA_DB === ':memory:' ? randomBytes(32) : null
function master() {
  if (local) return local
  if (!existsSync(path)) writeFileSync(path, randomBytes(32), { flag: 'wx', mode: 0o600 })
  return readFileSync(path)
}
export function encode({ key, ...rest }) {
  if (!key) return JSON.stringify(rest)
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', master(), iv)
  const encrypted = Buffer.concat([cipher.update(key, 'utf8'), cipher.final()])
  return JSON.stringify({
    ...rest,
    secret: Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64'),
  })
}
export function decode(json) {
  const { secret, ...c } = JSON.parse(json)
  if (!secret) return c
  try {
    const bytes = Buffer.from(secret, 'base64'),
      cipher = createDecipheriv('aes-256-gcm', master(), bytes.subarray(0, 12))
    cipher.setAuthTag(bytes.subarray(12, 28))
    c.key = Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString('utf8')
  } catch {
    c.key = ''
  }
  return c
}
