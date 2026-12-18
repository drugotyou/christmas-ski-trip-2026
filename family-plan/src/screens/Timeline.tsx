import { animate, motion, motionValue, useReducedMotion, type MotionValue } from 'motion/react'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { buzz, toast } from '../lib/bus'
import { addComment, deleteDoc, memberName, saveDay, setTick, useComments, useTick } from '../lib/select'
import { dur, hm } from '../lib/time'
import { addBlock, duplicateBlock, endOf, findConflicts, leaveAt, moveBlock, removeBlock, reorderBlock, setDuration, sortBlocks, travelMin, type Conflict, MAX_START, MIN_START } from '../lib/timeline'
import { uid, useDoc, useMe } from '../sync/store'
import { BLOCK_TYPES, TYPE_LABEL, type Block, type BlockType, type Day } from '../sync/types'
import { ArtTile } from '../ui/art'
import { Chip, Icon, Note, Sheet, Stepper, Toggle, TYPE_ICON, typeColor } from '../ui/kit'
import { tr } from '../i18n'

const PX_PER_MIN = 2
const rubber = (over: number, dim = 220, c = 0.55) => (over * dim * c) / (dim + c * Math.abs(over))

function TickBox({ block }: { block: Block }) {
  const tick = useTick(block.id)
  const done = !!tick?.done
  const [pop, setPop] = useState(false)
  return (
    <button type="button" role="checkbox" aria-checked={done} aria-label={`${done ? tr('Untick') : tr('Tick')}: ${block.title}`}
      className="tickbox press" data-pop={pop || undefined}
      onClick={(e) => {
        e.stopPropagation()
        setTick(block.id, !done)
        if (!done) { setPop(true); setTimeout(() => setPop(false), 700) }
        buzz(done ? 6 : [10, 30, 14])
        if (!done) toast(tr('Done: {0}', { 0: block.title.slice(0, 38) }), 'ok', { label: tr('Undo'), run: () => setTick(block.id, false) })
      }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
    </button>
  )
}

function TickLine({ blockId }: { blockId: string }) {
  const tick = useTick(blockId)
  if (!tick?.done) return null
  return <p className="text-[0.92rem] text-ink2 mt-1">{tr('Ticked by')} {memberName(tick.by)} {tr('at')} {new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(new Date(tick.at))} {tr('French time')}</p>
}

export function Timeline({ day, editable, nowMin }: { day: Day; editable: boolean; nowMin?: number }) {
  const blocks = useMemo(() => sortBlocks(day.blocks), [day.blocks])
  const conflicts = useMemo(() => findConflicts(day), [day])
  const byBlock = useMemo(() => {
    const m = new Map<string, Conflict[]>()
    for (const c of conflicts) if (c.kind !== 'nolift') m.set(c.blockId, [...(m.get(c.blockId) ?? []), c])
    return m
  }, [conflicts])
  const reduce = useReducedMotion()
  const mvs = useRef(new Map<string, MotionValue<number>>())
  const els = useRef(new Map<string, HTMLDivElement>())
  const prevTop = useRef(new Map<string, number>())
  const drag = useRef<{ id: string; y0: number; lastY: number; lastT: number; v: number; delta: number; followers: string[]; min: number; max: number } | null>(null)
  const releaseV = useRef(0)
  const [live, setLive] = useState<{ id: string; delta: number } | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [gy, setGy] = useState<number | null>(null)
  const can = editable && !day.locked

  const mv = (id: string) => {
    let v = mvs.current.get(id)
    if (!v) { v = motionValue(0); mvs.current.set(id, v) }
    return v
  }

  // FLIP: whenever the layout changes, every block starts from where it was on screen and springs home.
  useLayoutEffect(() => {
    const dragging = !!drag.current
    for (const b of blocks) {
      const el = els.current.get(b.id)
      if (!el) continue
      const top = el.offsetTop
      const before = prevTop.current.get(b.id)
      const m = mv(b.id)
      if (!dragging && before != null) {
        const d = before + m.get() - top
        if (Math.abs(d) > 0.5) {
          if (reduce) m.set(0)
          else { m.set(d); animate(m, 0, { type: 'spring', bounce: releaseV.current ? 0.18 : 0, duration: 0.45, velocity: releaseV.current }) }
        } else if (m.get() !== 0) m.set(0)
      }
      prevTop.current.set(b.id, top)
    }
    if (!dragging) releaseV.current = 0
    // Gondola: where "now" sits on the cable.
    if (nowMin == null) { if (gy != null) setGy(null); return }
    let y: number | null = null
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i], el = els.current.get(b.id)
      if (!el) continue
      const nx = blocks[i + 1], nel = nx ? els.current.get(nx.id) : undefined
      if (nowMin >= b.start && nowMin < Math.max(endOf(b), b.start + 1)) { y = el.offsetTop + ((nowMin - b.start) / Math.max(b.dur, 1)) * el.offsetHeight }
      else if (nx && nel && nowMin >= endOf(b) && nowMin < nx.start) {
        const a = el.offsetTop + el.offsetHeight, z = nel.offsetTop
        y = a + ((nowMin - endOf(b)) / Math.max(nx.start - endOf(b), 1)) * (z - a)
      }
    }
    const r = y == null ? null : Math.round(y)
    if (r !== gy) setGy(r)
  })

  const onDown = useCallback((e: React.PointerEvent, b: Block) => {
    if (!can) return
    e.preventDefault()
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const followers = blocks.filter((x) => x.id === b.id || x.start >= b.start).map((x) => x.id)
    const moving = blocks.filter((x) => followers.includes(x.id))
    const first = Math.min(...moving.map((x) => x.start)), last = Math.max(...moving.map((x) => x.start))
    drag.current = { id: b.id, y0: e.clientY, lastY: e.clientY, lastT: e.timeStamp, v: 0, delta: 0, followers, min: MIN_START - first, max: MAX_START - last }
    for (const id of followers) mv(id).stop()
    setLive({ id: b.id, delta: 0 })
    buzz(8)
  }, [blocks, can])

  const onMove = useCallback((e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    let dy = e.clientY - d.y0
    const dt = Math.max(1, e.timeStamp - d.lastT)
    d.v = 0.7 * d.v + 0.3 * (((e.clientY - d.lastY) / dt) * 1000)
    d.lastY = e.clientY
    d.lastT = e.timeStamp
    const lo = d.min * PX_PER_MIN, hi = d.max * PX_PER_MIN
    if (dy < lo) dy = lo + rubber(dy - lo)
    if (dy > hi) dy = hi + rubber(dy - hi)
    for (const id of d.followers) mv(id).set(dy)
    const minutes = Math.max(d.min, Math.min(d.max, Math.round(dy / PX_PER_MIN / 5) * 5))
    if (minutes !== d.delta) { d.delta = minutes; buzz(3); setLive({ id: d.id, delta: minutes }) }
  }, [])

  const onUp = useCallback(() => {
    const d = drag.current
    if (!d) return
    drag.current = null
    releaseV.current = d.v
    const b = day.blocks.find((x) => x.id === d.id)
    if (b && d.delta) {
      saveDay({ ...day, blocks: moveBlock(day.blocks, d.id, b.start + d.delta, true) })
      buzz(12)
    }
    setLive(null)
  }, [day])

  const shown = (b: Block) => (live && (b.id === live.id || (drag.current?.followers.includes(b.id) ?? false)) ? b.start + live.delta : b.start)
  const openBlock = open ? day.blocks.find((b) => b.id === open) : undefined

  return (
    <div className="relative pb-2" data-testid="timeline">
      <div className="cable" aria-hidden="true" />
      {gy != null && (
        <div className="gondola" style={{ top: gy - 14 }} aria-label={tr('Now')} data-testid="now-marker">
          <svg viewBox="0 0 24 24" width="29" height="29" aria-hidden="true"><rect x="3" y="6" width="18" height="15" rx="4.5" fill="var(--wood)" stroke="var(--surface)" strokeWidth="2" /><rect x="6.5" y="9.5" width="11" height="5" rx="1.5" fill="var(--surface)" /><path d="M12 6V2.5" stroke="var(--wood)" strokeWidth="2.4" strokeLinecap="round" /></svg>
        </div>
      )}
      {blocks.map((b, i) => {
        const prev = blocks[i - 1]
        const gap = prev ? b.start - endOf(prev) - travelMin(b) : 0
        const cs = byBlock.get(b.id)
        const t = shown(b)
        return (
          <motion.div key={b.id} ref={(el) => { if (el) els.current.set(b.id, el); else els.current.delete(b.id) }} style={{ y: mv(b.id), ...typeColor(b.type), zIndex: live?.id === b.id ? 3 : undefined }} className="relative" data-block={b.id} data-type={b.type}>
            {gap >= 15 && (
              <div className="pl-[5.75rem] pr-4 text-ink2 text-[0.92rem] font-semibold flex items-center" style={{ height: 22 + Math.min(gap, 120) * 0.55 }}>{dur(gap)} {tr('free')}</div>
            )}
            {travelMin(b) > 0 && (
              <div className="pl-[5.75rem] pr-4 py-1.5 text-[0.94rem] font-semibold flex items-center gap-1.5" style={{ color: 'var(--t-drive)' }}>
                <Icon name="car" size={18} />{dur(travelMin(b))} {b.travel?.mode === 'drive' || !b.travel?.mode ? tr('drive') : b.travel.mode}{tr('. Leave by')} <span className="num">{hm(leaveAt({ ...b, start: t }))}</span>
              </div>
            )}
            <div className="relative flex items-stretch gap-0 pr-3 py-1.5">
              <div className={`w-[4.05rem] shrink-0 pl-3 pt-3.5 ${can ? 'grip' : ''}`}
                onPointerDown={can ? (e) => onDown(e, b) : undefined} onPointerMove={can ? onMove : undefined} onPointerUp={can ? onUp : undefined} onPointerCancel={can ? onUp : undefined}
                role={can ? 'slider' : undefined} aria-label={can ? tr('Drag to change the time of {0}', { 0: b.title }) : undefined} aria-valuenow={can ? t : undefined} aria-valuetext={can ? hm(t) : undefined} tabIndex={can ? 0 : undefined}
                onKeyDown={can ? (e) => {
                  const step = e.key === 'ArrowDown' ? 5 : e.key === 'ArrowUp' ? -5 : 0
                  if (step) { e.preventDefault(); saveDay({ ...day, blocks: moveBlock(day.blocks, b.id, b.start + step, true) }) }
                } : undefined}>
                <div className={`num font-bold text-[1.02rem] leading-tight ${live?.id === b.id ? 'text-pine' : ''}`} data-testid={`time-${b.id}`}>{b.label ?? hm(t)}</div>
                {can && <Icon name="grip" size={18} className="text-ink2 mt-1" />}
              </div>
              <Station id={b.id} />
              <div className="w-6 shrink-0" />
              {b.type === 'drive' ? <DrivePill b={b} onOpen={() => setOpen(b.id)} /> : <BlockCard b={b} lifted={live?.id === b.id} onOpen={() => setOpen(b.id)} />}
            </div>
            {cs?.map((c) => (
              <div key={c.key} className="ml-[5.55rem] mr-3 mb-1.5 rounded-2xl bg-warnsoft text-warn px-3.5 py-2.5 text-[0.95rem]" role="alert" data-testid="conflict">
                <div className="flex gap-2 items-start"><Icon name="warn" size={19} className="mt-0.5 shrink-0" /><span className="min-w-0">{c.text}</span></div>
                {c.fix && can && (
                  <button type="button" className="press mt-2 min-h-[2.75rem] px-3.5 rounded-full border-2 border-current font-bold" onClick={() => { saveDay({ ...day, blocks: c.fix!(day.blocks) }); buzz(10) }}>{c.fixLabel}</button>
                )}
              </div>
            ))}
          </motion.div>
        )
      })}
      {openBlock && <BlockSheet day={day} block={openBlock} editable={can} onClose={() => setOpen(null)} />}
    </div>
  )
}

function Station({ id }: { id: string }) {
  const tick = useTick(id)
  return <span className="station" data-done={!!tick?.done} aria-hidden="true" />
}

/** A drive is a link between two steps, not a step: one slim pill, no card, no tick. */
function DrivePill({ b, onOpen }: { b: Block; onOpen: () => void }) {
  const done = !!useTick(b.id)?.done
  return (
    <button type="button" onClick={onOpen} className="drivepill press flex-1 min-w-0 self-center" data-done={done} data-testid={`block-${b.id}`}>
      <Icon name="car" size={18} className="shrink-0" />
      <span className="block-title clamp2 flex-1 min-w-0 font-semibold leading-snug">{b.title}</span>
      {b.dur > 0 && <span className="num shrink-0 text-ink2 font-semibold">{dur(b.dur)}</span>}
    </button>
  )
}

function BlockCard({ b, lifted, onOpen }: { b: Block; lifted: boolean; onOpen: () => void }) {
  const tick = useTick(b.id)
  const done = !!tick?.done
  return (
    <div role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen() } }}
      className="tblock press flex-1 min-w-0 px-3 py-3 flex gap-2.5 items-start text-left" data-done={done} data-testid={`block-${b.id}`} style={lifted ? { boxShadow: 'var(--shadow-lift)' } : undefined}>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 typechip">
          <span>{TYPE_LABEL[b.type]}</span>
          {b.dur > 0 && <span className="text-ink2 font-semibold num">{dur(b.dur)}</span>}
        </div>
        <p className="block-title font-bold text-[1.06rem] leading-snug mt-0.5">{b.title}</p>
        <div className="flex flex-wrap gap-1.5 mt-1.5 empty:hidden">
          {b.who && !['Everyone', 'Tutti'].includes(b.who) && <span className="tag">{b.who}</span>}
          {b.pin != null && <span className="tag"><Icon name="lock" size={14} />{hm(b.pin)}</span>}
          {b.tags?.includes('optional') && <span className="tag">{tr('Optional')}</span>}
          {b.tags?.includes('adults') && <span className="tag tag-warn">{tr('Adults only')}</span>}
          {b.src === 'advisor' && <span className="tag tag-pine">{tr('Advisor idea')}</span>}
          {b.src === 'user' && <span className="tag tag-wood">{tr('Added')}</span>}
        </div>
        {done && <TickLine blockId={b.id} />}
      </div>
      <TickBox block={b} />
    </div>
  )
}

function BlockSheet({ day, block, editable, onClose }: { day: Day; block: Block; editable: boolean; onClose: () => void }) {
  const me = useMe()
  const [, go] = useLocation()
  const tick = useTick(block.id)
  const comments = useComments(`block:${block.id}`)
  const [text, setText] = useState('')
  const [cascade, setCascade] = useState(true)
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(block.title)
  const [detail, setDetail] = useState(block.detail ?? '')
  const rest = useDoc<{ name: string }>(block.restId)?.data
  const act = useDoc<{ name: string }>(block.actId)?.data
  const set = (blocks: Block[]) => saveDay({ ...day, blocks })
  const patch = (p: Partial<Block>) => set(day.blocks.map((b) => (b.id === block.id ? { ...b, ...p } : b)))
  const idx = sortBlocks(day.blocks).findIndex((b) => b.id === block.id)

  return (
    <Sheet open onClose={onClose} title={block.title}>
      <div style={typeColor(block.type)}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="tag" style={{ color: 'var(--tc)' }}><Icon name={TYPE_ICON[block.type]} size={16} />{TYPE_LABEL[block.type]}</span>
          <span className="num font-bold text-[1.15rem]">{block.label ?? hm(block.start)}{block.dur > 0 && tr(' to {0}', { 0: hm(endOf(block)) })}</span>
          {block.dur > 0 && <span className="text-ink2">{dur(block.dur)}</span>}
          {block.who && <span className="tag">{block.who}</span>}
        </div>
        {block.detail && <p className="mt-3 text-[1.02rem]">{block.detail}</p>}
        {block.travel?.min ? <p className="mt-2 text-ink2">{tr('Travel: about')} {dur(block.travel.min)}{block.travel.from ? tr(' from {0}', { 0: block.travel.from }) : ''}{block.travel.back ? tr(', and {0} back to Bozel', { 0: dur(block.travel.back) }) : ''}.</p> : null}
        {block.pin != null && <p className="mt-2 text-ink2 flex items-center gap-1.5"><Icon name="lock" size={17} />{tr('Set time:')} {hm(block.pin)}{tr('. The app warns if the plan drifts from it.')}</p>}
        <div className="flex flex-wrap gap-2 mt-3">
          {block.restId && rest && <button type="button" className="btn btn-soft press" onClick={() => go(`/eat?open=${block.restId}`)}><Icon name="eat" size={19} />{rest.name}</button>}
          {block.actId && act && <button type="button" className="btn btn-soft press" onClick={() => go(`/do?open=${block.actId}`)}><Icon name="star" size={19} />{act.name}</button>}
          {block.slot && !block.restId && <button type="button" className="btn btn-pine press" onClick={() => go(`/eat?pick=${day.date}:${block.id}`)}><Icon name="eat" size={19} />{tr('Choose a restaurant')}</button>}
        </div>

        <div className="card mt-4 p-3.5 flex items-center gap-3">
          <TickBox block={block} />
          <div className="flex-1 min-w-0">
            <p className="font-bold">{tick?.done ? tr('Done') : tr('Not done yet')}</p>
            {tick?.done ? <p className="text-ink2 text-[0.95rem]">{tr('By')} {memberName(tick.by)} {tr('at')} {new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(new Date(tick.at))}</p> : <p className="text-ink2 text-[0.95rem]">{tr('Tap the circle when it is done.')}</p>}
          </div>
          {tick?.done && <button type="button" className="btn btn-line press" onClick={() => setTick(block.id, false)}><Icon name="undo" size={18} />{tr('Undo')}</button>}
        </div>

        {editable && (
          <div className="card mt-4 p-4 space-y-4" data-testid="edit-panel">
            <p className="font-bold text-[1.08rem]">{tr('Change the timing')}</p>
            <Stepper label={tr('Start')} value={hm(block.start)} minusLabel={tr('Start 5 minutes earlier')} plusLabel={tr('Start 5 minutes later')}
              onMinus={() => set(moveBlock(day.blocks, block.id, block.start - 5, cascade))} onPlus={() => set(moveBlock(day.blocks, block.id, block.start + 5, cascade))} />
            <div className="flex gap-2">
              {[-30, -15, 15, 30].map((d) => (
                <button key={d} type="button" className="btn btn-soft press flex-1 px-0 num" onClick={() => set(moveBlock(day.blocks, block.id, block.start + d, cascade))}>{d > 0 ? `+${d}` : d} {tr('min')}</button>
              ))}
            </div>
            <Stepper label={tr('Length')} value={dur(block.dur)} minusLabel={tr('5 minutes shorter')} plusLabel={tr('5 minutes longer')}
              onMinus={() => set(setDuration(day.blocks, block.id, block.dur - 5, cascade))} onPlus={() => set(setDuration(day.blocks, block.id, block.dur + 5, cascade))} />
            <Toggle on={cascade} onChange={setCascade} label={tr('Slide everything after it')} sub={tr('Keeps travel time and gaps as they are.')} />
            <div className="flex flex-wrap gap-2">
              {block.pin == null
                ? <button type="button" className="btn btn-line press" onClick={() => patch({ pin: block.start })}><Icon name="lock" size={18} />{tr('Lock this time')}</button>
                : <button type="button" className="btn btn-line press" onClick={() => patch({ pin: undefined })}><Icon name="lock" size={18} />{tr('Unlock time')}</button>}
              <button type="button" className="btn btn-line press" disabled={idx <= 0} onClick={() => set(reorderBlock(day.blocks, block.id, idx - 1))}><Icon name="up" size={18} />{tr('Earlier')}</button>
              <button type="button" className="btn btn-line press" disabled={idx >= day.blocks.length - 1} onClick={() => set(reorderBlock(day.blocks, block.id, idx + 1))}><Icon name="down" size={18} />{tr('Later')}</button>
            </div>
            {!editing ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-soft press" onClick={() => setEditing(true)}><Icon name="edit" size={18} />{tr('Edit text and type')}</button>
                <button type="button" className="btn btn-soft press" onClick={() => { set(duplicateBlock(day.blocks, block.id, `u-${uid(8)}`)); toast(tr('Duplicated. The copy sits right after it.'), 'ok'); onClose() }}><Icon name="copy" size={18} />{tr('Duplicate')}</button>
                <button type="button" className="btn btn-danger press" onClick={() => {
                  const before = day
                  set(removeBlock(day.blocks, block.id, false))
                  onClose()
                  toast(tr('Block deleted.'), 'info', { label: tr('Undo'), run: () => saveDay(before) })
                }}><Icon name="trash" size={18} />{tr('Delete')}</button>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="block"><span className="font-semibold">{tr('Title')}</span><input className="field mt-1" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></label>
                <label className="block"><span className="font-semibold">{tr('Notes')}</span><textarea className="field mt-1" rows={3} value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={600} /></label>
                <div className="flex flex-wrap gap-2" role="group" aria-label={tr('Type')}>
                  {BLOCK_TYPES.map((t) => <Chip key={t} on={block.type === t} onClick={() => patch({ type: t as BlockType })} icon={TYPE_ICON[t]}>{TYPE_LABEL[t]}</Chip>)}
                </div>
                <button type="button" className="btn btn-pine press w-full" onClick={() => { patch({ title: title.trim() || block.title, detail: detail.trim() || undefined }); setEditing(false); toast(tr('Saved.'), 'ok') }}>{tr('Save text')}</button>
              </div>
            )}
          </div>
        )}
        {!editable && me?.role === 'family' && <div className="mt-4"><Note>{tr('Only Dru changes times. Leave a note below and he will see it.')}</Note></div>}
        {day.locked && <div className="mt-4"><Note kind="warn">{tr('This day is locked. Dru can unlock it from the day page.')}</Note></div>}

        <div className="mt-5">
          <p className="font-bold text-[1.08rem]">{tr('Notes from the family')}</p>
          {comments.length === 0 && <p className="text-ink2 mt-1">{tr('Nothing yet.')}</p>}
          <ul className="mt-2 space-y-2">
            {comments.map((c) => (
              <li key={c.id} className="card px-3.5 py-2.5">
                <p className="text-[0.92rem] text-ink2 font-semibold">{memberName(c.data.by)}</p>
                <p>{c.data.body}</p>
                {(c.data.by === me?.id || me?.role === 'admin') && <button type="button" className="press text-[0.92rem] underline text-ink2 min-h-[2.4rem]" onClick={() => deleteDoc(c.id)}>{tr('Delete')}</button>}
              </li>
            ))}
          </ul>
          <form className="flex gap-2 mt-3" onSubmit={(e) => { e.preventDefault(); addComment(`block:${block.id}`, text); setText('') }}>
            <input className="field flex-1" placeholder={tr('Add a note or a suggestion')} value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send" aria-label={tr('Add a note')} />
            <button type="submit" className="btn btn-pine press px-4" aria-label={tr('Send note')} disabled={!text.trim()}><Icon name="send" size={20} /></button>
          </form>
        </div>
      </div>
    </Sheet>
  )
}

export function AddBlockSheet({ day, open, onClose, preset }: { day: Day; open: boolean; onClose: () => void; preset?: Partial<Block> }) {
  const [type, setType] = useState<BlockType>(preset?.type ?? 'activity')
  const [title, setTitle] = useState(preset?.title ?? '')
  const [time, setTime] = useState(hm(preset?.start ?? 15 * 60))
  const [len, setLen] = useState(preset?.dur ?? 60)
  const [push, setPush] = useState(false)
  if (!open) return null
  const start = (() => { const [h, m] = time.split(':').map(Number); return (h || 0) * 60 + (m || 0) })()
  return (
    <Sheet open onClose={onClose} title={tr('Add to the day')}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label={tr('Type')}>
          {BLOCK_TYPES.map((t) => <Chip key={t} on={type === t} onClick={() => setType(t)} icon={TYPE_ICON[t]}>{TYPE_LABEL[t]}</Chip>)}
        </div>
        <label className="block"><span className="font-semibold">{tr('What')}</span><input className="field mt-1" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr('For example: hot chocolate in the village')} maxLength={120} data-testid="add-title" /></label>
        <label className="block"><span className="font-semibold">{tr('Start')}</span><input className="field mt-1 num" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} data-testid="add-time" /></label>
        <Stepper label={tr('Length')} value={dur(len)} minusLabel={tr('15 minutes shorter')} plusLabel={tr('15 minutes longer')} onMinus={() => setLen(Math.max(0, len - 15))} onPlus={() => setLen(len + 15)} />
        <Toggle on={push} onChange={setPush} label={tr('Make room for it')} sub={tr('Slides everything from that time later.')} />
        <button type="button" className="btn btn-pine press w-full" disabled={!title.trim()} data-testid="add-save"
          onClick={() => {
            const block: Block = { ...preset, id: `u-${uid(8)}`, start, dur: len, type, title: title.trim(), who: preset?.who ?? tr('Everyone'), src: preset?.src ?? 'user' }
            saveDay({ ...day, blocks: addBlock(day.blocks, block, push) })
            toast(tr('Added at {0}.', { 0: hm(start) }), 'ok')
            onClose()
          }}>{tr('Add to')} {hm(start)}</button>
      </div>
    </Sheet>
  )
}
