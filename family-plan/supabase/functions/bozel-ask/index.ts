// Answers a family question from the saved plan, using Claude.
// The API key lives only in this project's function secrets (ANTHROPIC_API_KEY). It is never sent to a phone.
// Access: the caller must hold a valid trip session token. Friends (booking helpers) are refused.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const used = new Map<string, number[]>()

Deno.serve(async (req: Request) => {
  try { return await handle(req) } catch (_e) { console.error('bozel-ask failed'); return json({ error: 'AI_ERROR' }, 500) }
})

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'BAD' }, 405)
  // A key pasted from a phone often carries line breaks or spaces: remove them.
  const key = (Deno.env.get('ANTHROPIC_API_KEY') ?? '').replace(/\s+/g, '')
  if (!key) return json({ error: 'NOT_CONFIGURED' }, 503)
  let body: { token?: string; question?: string; history?: { role: string; content: string }[] }
  try { body = await req.json() } catch { return json({ error: 'BAD' }, 400) }
  const token = String(body.token ?? ''), question = String(body.question ?? '').trim().slice(0, 500)
  if (!token || !question) return json({ error: 'BAD' }, 400)
  const history = (Array.isArray(body.history) ? body.history : []).filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').slice(-8).map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }))
  while (history.length && history[0].role !== 'user') history.shift()

  // At most 30 questions an hour for each person.
  const now = Date.now(), recent = (used.get(token) ?? []).filter((t) => now - t < 3600_000)
  if (recent.length >= 30) return json({ error: 'SLOW_DOWN' }, 429)
  used.set(token, [...recent, now])

  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  const pull = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/bozel_pull`, {
    method: 'POST', headers: { apikey: anon, Authorization: `Bearer ${anon}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: token, p_since: 0 }),
  })
  if (!pull.ok) return json({ error: 'DENIED' }, 401)
  const data = await pull.json() as { docs: { id: string; kind: string; data: any; deleted?: boolean }[]; me: { role: string; name: string } }
  if (data.me?.role === 'friend') return json({ error: 'DENIED' }, 403)

  const docs = data.docs.filter((d) => !d.deleted)
  const by = (k: string) => docs.filter((d) => d.kind === k)
  const rests = new Map(by('rest').map((d) => [d.id, d.data]))
  const acts = new Map(by('act').map((d) => [d.id, d.data]))
  const used2 = new Set<string>()
  const days = by('day').sort((a, b) => a.id.localeCompare(b.id)).map((d) => {
    const blocks = [...(d.data.blocks ?? [])].sort((a: any, b: any) => a.start - b.start).map((b: any) => {
      if (b.restId) used2.add(b.restId); if (b.actId) used2.add(b.actId)
      return `  ${b.label ?? hm(b.start)}${b.dur ? `-${hm(b.start + b.dur)}` : ''} ${b.title}${b.who ? ` [${b.who}]` : ''}${b.detail ? `. ${String(b.detail).slice(0, 220)}` : ''}`
    }).join('\n')
    return `${d.data.date} ${d.data.title}\n${blocks}${d.data.watch ? `\n  Attenzione: ${d.data.watch}` : ''}`
  }).join('\n\n')
  const st = new Map(by('bstate').map((d) => [d.id.slice(7), d.data?.status]))
  const books = by('book').map((d) => `- ${d.data.title}: ${st.get(d.id.slice(5)) ?? d.data.status ?? 'tobook'}${d.data.date ? `, ${d.data.date}` : ''}${d.data.time ? ` ${d.data.time}` : ''}`).join('\n')
  const places = [...used2].map((id) => {
    const r = rests.get(id) ?? acts.get(id); if (!r) return ''
    const bits = [r.village, r.priceMin != null || r.priceMax != null ? `prezzo ${r.priceMin ?? ''}-${r.priceMax ?? ''} EUR a persona` : r.price ? `prezzo: ${r.price}` : 'prezzo da confermare', r.dog ? `cani: ${r.dog}${r.dogNote ? ` (${r.dogNote})` : ''}` : '', r.mum ? `Mamma senza sci: ${r.mum}` : '', r.hours ? `orari: ${r.hours}` : '', r.dress ? `abbigliamento: ${r.dress}` : '', r.phone ? `tel ${r.phone}` : '', r.minorNote ? `Fratello: ${r.minorNote}` : '']
    return `- ${r.name}: ${bits.filter(Boolean).join('; ')}`
  }).filter(Boolean).join('\n')
  const others = [...rests, ...acts].filter(([id]) => !used2.has(id)).map(([, r]) => `- ${r.name} (${r.village ?? ''}): ${String(r.why ?? r.what ?? r.cuisine ?? '').slice(0, 160)}${r.priceMin != null || r.priceMax != null ? `; ${r.priceMin ?? ''}-${r.priceMax ?? ''} EUR` : ''}${r.dog ? `; cani ${r.dog}` : ''}${r.adultsOnly ? '; solo adulti' : ''}`).join('\n')
  const flat = (v: any): string => typeof v === 'string' ? v : Array.isArray(v) ? v.map(flat).filter(Boolean).join(' ') : v && typeof v === 'object' ? Object.entries(v).filter(([k]) => !['src', 'u', 'id', 'key', 'icon', 'photo', 'checked'].includes(k)).map(([, x]) => flat(x)).filter(Boolean).join(' ') : ''
  const guides = by('guide').map((d) => `- ${d.data.title ?? d.id}: ${flat(d.data).slice(0, 700)}`).join('\n')
  const trip = by('trip')[0]?.data ?? {}

  const system = `Sei l'assistente del viaggio di famiglia "${trip.name ?? 'settimana bianca'}". Rispondi in italiano, in modo breve e chiaro, con frasi semplici, senza trattini lunghi.
Stai parlando con ${data.me?.name ?? 'un familiare'}. Sii il più utile possibile: rispondi alla domanda, poi aggiungi il passo pratico successivo se serve (a che ora uscire, cosa portare, chi chiamare).
Per tutto ciò che riguarda questo viaggio (orari, tavoli, prezzi, prenotazioni, cani, luoghi) usa il piano qui sotto. Se una cosa non è nel piano, dillo e scrivi "da confermare". Non inventare mai prenotazioni, prezzi, orari o regole sui cani.
Puoi dare anche consigli generali (sci, freddo, viaggio in auto, cosa dire in francese al ristorante, idee per la serata): in quel caso scrivi chiaramente che è un consiglio generale e non un dato verificato.
Regole della famiglia: Fratello ha 14 anni, niente alcol e niente discoteche. Chi guida non beve, mai sciare dopo aver bevuto. Mamma è principiante. Aston è il cane: passeggiata prima e dopo ogni uscita, chiedere sempre se può stare al tavolo. Solo prenotazioni con disdetta gratuita.
Non puoi cambiare il piano né prenotare: solo Dru e Muse lo fanno. Oggi è ${new Date().toLocaleDateString('it-IT', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ora francese ${new Date().toLocaleTimeString('it-IT', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })}.

PIANO GIORNO PER GIORNO
${days}

PRENOTAZIONI (tobook = da prenotare, confirmed = confermata)
${books}

POSTI NEL PIANO
${places}

ALTRE IDEE NON NEL PIANO (ristoranti e attività trovati nelle ricerche)
${others}

GUIDE (cosa mettere, spostamenti, prenotazioni)
${guides}`.slice(0, 110000)

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 800, system, messages: [...history, { role: 'user', content: question }] }),
  })
  if (!res.ok) {
    const e = await res.json().catch(() => ({}))
    console.error(`anthropic ${res.status} ${e?.error?.type ?? ''} ${String(e?.error?.message ?? '').replace(/sk-ant-[\w-]+/g, '[key]').slice(0, 200)}`)
  }
  if (!res.ok) return json({ error: res.status === 401 ? 'BAD_KEY' : res.status === 429 || res.status === 529 ? 'BUSY' : 'AI_ERROR', status: res.status }, 502)
  const out = await res.json()
  const text = (out.content ?? []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n').trim()
  return json({ answer: text })
}
