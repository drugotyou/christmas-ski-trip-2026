import type { Day } from '../sync/types'
import { toast } from './bus'
import { sortBlocks } from './timeline'
import { hm, longDate } from './time'
import { tr } from '../i18n'

/** Plain text day plan, formatted the way WhatsApp renders it. */
export function dayText(day: Day): string {
  const lines: string[] = [`*${longDate(day.date)}*`, `_${day.title}_`, '']
  for (const b of sortBlocks(day.blocks)) {
    const who = b.who && !['Everyone', 'Tutti'].includes(b.who) ? ` (${b.who})` : ''
    lines.push(`${b.label ?? hm(b.start)}  ${b.title}${who}`)
  }
  if (day.lastLift != null) lines.push('', tr('Last lift: {0}', { 0: hm(day.lastLift) }))
  if (day.watch) lines.push('', tr('Watch out: {0}', { 0: day.watch }))
  return lines.join('\n')
}

export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`

export async function copyText(text: string, done = tr('Copied')) {
  try { await navigator.clipboard.writeText(text); toast(done, 'ok') } catch { toast(tr('Copy did not work on this phone. Press and hold the text instead.'), 'warn') }
}

export async function shareText(text: string, title?: string) {
  if (navigator.share) {
    try { await navigator.share({ text, title }); return } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  await copyText(text, tr('Copied. Paste it into WhatsApp.'))
}

export function download(name: string, mime: string, content: BlobPart) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export async function shareFile(name: string, mime: string, content: BlobPart) {
  const file = new File([content], name, { type: mime })
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  download(name, mime, content)
}

/** Real PDF of a day plan. The PDF library is only loaded when someone asks for it. */
export async function dayPdf(day: Day, tripName: string): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const M = 48
  let y = 64
  const room = (h: number) => { if (y + h > H - 56) { doc.addPage(); y = 64 } }
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(90)
  doc.text(tripName, M, y)
  y += 26
  doc.setFont('times', 'bold').setFontSize(24).setTextColor(15, 42, 32)
  doc.text(longDate(day.date), M, y)
  y += 24
  doc.setFont('helvetica', 'normal').setFontSize(13).setTextColor(40)
  for (const l of doc.splitTextToSize(day.title, W - 2 * M)) { doc.text(l, M, y); y += 17 }
  y += 10
  for (const b of sortBlocks(day.blocks)) {
    const head = doc.splitTextToSize(`${b.title}${b.who && !['Everyone', 'Tutti'].includes(b.who) ? `  (${b.who})` : ''}`, W - 2 * M - 64) as string[]
    const detail = b.detail ? (doc.setFontSize(10), doc.splitTextToSize(b.detail, W - 2 * M - 64) as string[]) : []
    room(head.length * 15 + detail.length * 12.5 + 14)
    doc.setDrawColor(213, 223, 227).line(M, y - 12, W - M, y - 12)
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(31, 90, 65)
    doc.text(b.label ?? hm(b.start), M, y)
    doc.setTextColor(15, 42, 32)
    for (const l of head) { doc.text(l, M + 64, y); y += 15 }
    doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(70)
    for (const l of detail) { doc.text(l, M + 64, y); y += 12.5 }
    y += 12
  }
  const notes: [string, string][] = [[tr('Lunch and dinner'), day.meals], [tr('Watch out'), day.watch]]
  if (day.lastLift != null) notes.unshift([tr('Last lift'), hm(day.lastLift)])
  for (const [t, body] of notes) {
    if (!body) continue
    doc.setFontSize(10)
    const ls = doc.splitTextToSize(body, W - 2 * M) as string[]
    room(ls.length * 13 + 30)
    doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(31, 90, 65)
    doc.text(t, M, y)
    y += 15
    doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(50)
    for (const l of ls) { doc.text(l, M, y); y += 13 }
    y += 10
  }
  return doc.output('blob')
}
