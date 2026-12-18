// Builds the private seed: seed-private/seed.json (plain, never committed) and public/seed.enc (AES-256-GCM).
// The key lives in .seedkey (never committed) and travels only inside the one-off setup link.
import { createCipheriv, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { buildSeed, validateSeed } from '../seed-private/index'
import { IT } from '../src/i18n/it'

const docs = buildSeed()

// Italian plan: seed-private/it.json maps each English plan phrase to Italian. SEED_LANG=en keeps the English plan.
const SKIP = new Set(['id','key','type','cat','area','slot','status','photo','icon','tags','u','web','phone','email','restId','actId','src','ppl','blockType','date','time','deadline','start','end','checked','color','who_key','mode','kind','dog','minor','vibe','meals','book','fr','frMsg','msgFr','callFr','ranks','person','order','t','en','msgEn','tz','name','village','to','from','resort'])
if (process.env.SEED_LANG !== 'en' && existsSync('seed-private/it.json')) {
  const it: Record<string, string> = JSON.parse(readFileSync('seed-private/it.json', 'utf8'))
  const extra: Record<string, string> = existsSync('seed-private/it-extra.json') ? JSON.parse(readFileSync('seed-private/it-extra.json', 'utf8')) : {}
  let n = 0
  const left = new Set<string>()
  const tx = (v: any, k: string): any => {
    if (typeof v === 'string') {
      if (k === 'ranks') return IT[v] ?? v
      const hit = SKIP.has(k) ? extra[k + '|' + v] : it[v]
      if (hit) { n++; return hit }
      if (/[a-z]{3,} [a-z]{3,}/.test(v) && !SKIP.has(k)) left.add(v)
      return v
    }
    if (Array.isArray(v)) return v.map((x) => tx(x, k))
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([kk, vv]) => [kk, tx(vv, kk)]))
    return v
  }
  for (const d of docs) d.data = tx(d.data, '')
  console.log(`plan in Italian: ${n} phrases; left in English: ${left.size}`)
  if (left.size) console.log([...left].slice(0, 30).join('\n'))
}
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
