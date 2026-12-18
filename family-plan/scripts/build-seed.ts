// Builds the private seed: seed-private/seed.json (plain, never committed) and public/seed.enc (AES-256-GCM).
// The key lives in .seedkey (never committed) and travels only inside the one-off setup link.
import { createCipheriv, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { buildSeed, validateSeed } from '../seed-private/index'

const docs = buildSeed()
const errs = validateSeed(docs)
if (errs.length) { console.error('Seed problems:\n' + errs.join('\n')); process.exit(1) }

const json = JSON.stringify(docs)
writeFileSync('seed-private/seed.json', json)

const key = existsSync('.seedkey') ? Buffer.from(readFileSync('.seedkey', 'utf8').trim(), 'base64url') : randomBytes(32)
if (!existsSync('.seedkey')) writeFileSync('.seedkey', key.toString('base64url') + '\n')
const iv = randomBytes(12)
const cipher = createCipheriv('aes-256-gcm', key, iv)
const enc = Buffer.concat([cipher.update(gzipSync(Buffer.from(json))), cipher.final()])
writeFileSync('public/seed.enc', Buffer.concat([iv, enc, cipher.getAuthTag()]))

const by: Record<string, number> = {}
for (const d of docs) by[d.kind] = (by[d.kind] ?? 0) + 1
const blocks = docs.filter((d) => d.kind === 'day').reduce((n, d) => n + d.data.blocks.length, 0)
console.log(`seed ok: ${docs.length} docs, ${blocks} timeline blocks, ${(json.length / 1024).toFixed(0)} KB plain`)
console.log(Object.entries(by).map(([k, v]) => `${k} ${v}`).join(', '))
