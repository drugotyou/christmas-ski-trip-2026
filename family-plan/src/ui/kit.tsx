import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { onToast, type ToastMsg } from '../lib/bus'
import type { Src } from '../sync/types'
import { tr } from '../i18n'

// ---------- Icons: one small hand-drawn set, stroke only ----------
const P: Record<string, string> = {
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v2.5 M12 19.5V22 M2 12h2.5 M19.5 12H22 M4.9 4.9l1.8 1.8 M17.3 17.3l1.8 1.8 M4.9 19.1l1.8-1.8 M17.3 6.7l1.8-1.8',
  days: 'M4 6.5h16v13.5H4z M4 10.5h16 M8 4v4 M16 4v4',
  eat: 'M7 3v7a2 2 0 0 0 2 2v9 M5 3v5 M9 3v5 M17 3c-2 2-3 5-3 9h3v9',
  peak: 'M2.5 19.5l6.5-11 4 6.5 2.2-3.2 6.3 7.7z M17.5 6.5a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2z',
  family: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3.5 19.5a5.5 5.5 0 0 1 11 0 M16.5 11.5a2.5 2.5 0 1 0 0-5 M17 14.2a4.5 4.5 0 0 1 3.5 4.8',
  wallet: 'M4 7.5h14.5a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 18V7.5z M4 7.5V6a1.5 1.5 0 0 1 1.5-1.5H16 M16 13.5h.5',
  plus: 'M12 5v14 M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12 M18 6L6 18',
  left: 'M14.5 5.5L8 12l6.5 6.5',
  right: 'M9.5 5.5L16 12l-6.5 6.5',
  down: 'M5.5 9.5L12 16l6.5-6.5',
  up: 'M5.5 14.5L12 8l6.5 6.5',
  clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z M12 7.5V12l3 2',
  car: 'M4.5 16.5l1.4-5A2 2 0 0 1 7.8 10h8.4a2 2 0 0 1 1.9 1.5l1.4 5 M3.5 16.5h17v3h-17z M7.5 19.5v1.5 M16.5 19.5v1.5',
  ski: 'M3.5 20.5l17-6.5 M9 5.5l4 4-3 5 4.5 2 M14.5 4.2a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8z',
  lesson: 'M2.5 9l9.5-4.5L21.5 9 12 13.5 2.5 9z M6.5 11v4.5c2.5 2.2 8.5 2.2 11 0V11 M21.5 9v5',
  glass: 'M6.5 4h11l-1 7a4.5 4.5 0 0 1-9 0l-1-7z M12 15.5v4.5 M8.5 20h7',
  waves: 'M3 8.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0 M3 13c2-2 4-2 6 0s4 2 6 0 4-2 6 0 M3 17.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0',
  star: 'M12 3.2l2.6 5.6 6 .8-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6-4.4-4.2 6-.8z',
  dinner: 'M3.5 17.5h17 M5 17.5a7 7 0 0 1 14 0 M12 10.5V8.5 M10.5 8.5h3 M6 20.5h12',
  moon: 'M20 14.2A8.2 8.2 0 1 1 9.8 4a6.6 6.6 0 0 0 10.2 10.2z',
  home: 'M3.5 11.5L12 4l8.5 7.5 M5.5 10v10h13V10 M10 20v-6h4v6',
  paw: 'M8.3 16.4c0-2 1.6-3.6 3.7-3.6s3.7 1.6 3.7 3.6-1.6 3.1-3.7 3.1-3.7-1.1-3.7-3.1z M6.5 11.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M10 8a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M14 8a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M17.5 11.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  lock: 'M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  warn: 'M12 4l9 16H3L12 4z M12 10v4.5 M12 17.3v.2',
  info: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z M12 11v6 M12 7.6v.2',
  share: 'M12 15V4 M8 8l4-4 4 4 M5 13v7h14v-7',
  edit: 'M4 20h4L19 9l-4-4L4 16v4z M13.5 6.5l4 4',
  trash: 'M4.5 7h15 M9 7V4.5h6V7 M6.5 7l1 13h9l1-13',
  copy: 'M9 9h11v11H9z M5 15V4h11',
  grip: 'M5 8.5h14 M5 12h14 M5 15.5h14',
  send: 'M4 12l16.5-8L15 20.5 11.5 13 4 12z',
  camera: 'M3.5 8h3.2l2-2.5h6.6l2 2.5h3.2v11.5h-17z M12 16.5a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6z',
  phone: 'M6 4h3l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v3a2 2 0 0 1-2 2A15 15 0 0 1 4 6a2 2 0 0 1 2-2z',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
  map: 'M12 21s7-6.3 7-11.2a7 7 0 0 0-14 0C5 14.7 12 21 12 21z M12 12.3a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l2 2H4l2-2z M10 20.5a2 2 0 0 0 4 0',
  sliders: 'M4 7h9 M17 7h3 M4 17h3 M11 17h9 M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  offline: 'M3 3l18 18 M5 12.5a10 10 0 0 1 3.6-2.4 M19 12.5a10 10 0 0 0-5.2-3 M8.6 16a5 5 0 0 1 6.8 0 M12 19.5v.2',
  contrast: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z M12 3.5v17 M12 7h5.5 M12 12h8 M12 17h5.5',
  thumb: 'M7 11v9H4v-9h3z M7 11l4-7a2 2 0 0 1 3 2l-1 4h5a2 2 0 0 1 2 2.4l-1.2 6a2 2 0 0 1-2 1.6H7',
  chat: 'M4 5h16v11.5H9.5L4 20.5V5z',
  filter: 'M4 6h16l-6 7v6l-4-2v-4L4 6z',
  refresh: 'M20 12a8 8 0 1 1-2.6-5.9 M20 4v5h-5',
  qr: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h2.5v2.5H14z M17.5 17.5H20V20h-2.5z M14 18.5v1.5 M19 14h1',
  gondola: 'M3 5.5l18-2.5 M12 4.3V8 M7 8h10a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2z M5 13.5h14 M12 8v5.5',
  bag: 'M6 8.5h12l1 11.5H5l1-11.5z M9 8.5V6.5a3 3 0 0 1 6 0v2',
  shirt: 'M8 4l4 2 4-2 4.5 3-2 3.5-2.5-1V20H8v-9.5l-2.5 1-2-3.5L8 4z',
  route: 'M6 20a2.2 2.2 0 1 0 0-4.4A2.2 2.2 0 0 0 6 20z M18 8.4A2.2 2.2 0 1 0 18 4a2.2 2.2 0 0 0 0 4.4z M8.2 17.8H14a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h5.8',
  calcheck: 'M4 6.5h16v13.5H4z M4 10.5h16 M8 4v4 M16 4v4 M8.5 15l2.5 2.5 4.5-4.5',
  spark: 'M11 3l1.9 5.6L18.5 10.5l-5.6 1.9L11 18l-1.9-5.6L3.5 10.5l5.6-1.9L11 3z M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z',
  snow: 'M12 3v18 M4.2 7.5l15.6 9 M19.8 7.5l-15.6 9 M9.5 4.5L12 7l2.5-2.5 M9.5 19.5L12 17l2.5 2.5',
  logout: 'M10 5H5v14h5 M14 8l4 4-4 4 M9 12h9',
  undo: 'M9 7.5L4.5 12 9 16.5 M4.5 12H14a5 5 0 0 1 0 10h-2',
  dots: 'M6 12h.01 M12 12h.01 M18 12h.01',
  ext: 'M14 4h6v6 M20 4l-9 9 M18 14.5V20H4V6h5.5',
  pin: 'M9 4h6l-1 6 3.5 3.5h-11L10 10 9 4z M12 13.5V20',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4.5 20.5a7.5 7.5 0 0 1 15 0',
  shield: 'M12 3.5l7.5 3v5.3c0 4.3-3 7.5-7.5 8.7-4.5-1.2-7.5-4.4-7.5-8.7V6.5l7.5-3z M9 12l2.2 2.2L15 10.5',
  euro: 'M17.5 6.5a6.5 6.5 0 1 0 0 11 M4.5 10.5h9 M4.5 13.5h8',
}
export type IconName = keyof typeof P

export function Icon({ name, size = 22, stroke = 2, className, style }: { name: string; size?: number; stroke?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] ?? P.info} />
    </svg>
  )
}

export const TYPE_ICON: Record<string, string> = {
  home: 'home', drive: 'car', ski: 'ski', lesson: 'lesson', lunch: 'eat', apres: 'glass', spa: 'waves', activity: 'star', dinner: 'dinner', sleep: 'moon',
}
export const typeColor = (t: string): CSSProperties => ({ ['--tc' as string]: `var(--t-${t})` })

// ---------- Small pieces ----------
export function Chip({ on, onClick, children, icon }: { on?: boolean; onClick?: () => void; children: ReactNode; icon?: string }) {
  return (
    <button type="button" className="chip press" aria-pressed={!!on} onClick={onClick}>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  )
}

export function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { v: T; t: string }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 p-1 rounded-full bg-surface2 border-2 border-line">
      {options.map((o) => (
        <button key={o.v} role="tab" aria-selected={value === o.v} type="button" onClick={() => onChange(o.v)}
          className={`press flex-1 min-h-[2.7rem] px-3 rounded-full font-semibold text-[0.97rem] ${value === o.v ? 'bg-pine text-onpine' : 'text-ink'}`}>
          {o.t}
        </button>
      ))}
    </div>
  )
}

export function Avatar({ name, color, size = 36, ring, photo }: { name: string; color: string; size?: number; ring?: boolean; photo?: string }) {
  return (
    <span aria-hidden="true" className="inline-grid place-items-center rounded-full font-bold text-white shrink-0 overflow-hidden"
      style={{ width: size, height: size, background: color, fontSize: size * 0.44, boxShadow: ring ? '0 0 0 3px var(--surface), 0 0 0 5px #2fae6e' : undefined }}>
      {photo ? <img src={photo} alt="" className="w-full h-full object-cover" data-testid="avatar-photo" /> : (name || '?').slice(0, 1).toUpperCase()}
    </span>
  )
}

export function Sources({ src, checked }: { src?: Src[]; checked?: string }) {
  if (!src?.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2 mt-3">
      <span className="text-[0.9rem] text-ink2 font-semibold">{tr('Sources')}</span>
      {src.map((s, i) => s.u
        ? <a key={i} href={s.u} target="_blank" rel="noreferrer noopener" className="tag press underline decoration-1 underline-offset-2">{s.t}<Icon name="ext" size={14} /></a>
        : <span key={i} className="tag">{s.t}</span>)}
      {checked && <span className="text-[0.9rem] text-ink2">{tr('Checked')} {checked}</span>}
    </div>
  )
}

export function Tbc({ items }: { items?: string[] }) {
  if (!items?.length) return null
  return (
    <div className="mt-3 rounded-2xl bg-warnsoft text-warn px-3.5 py-2.5 text-[0.95rem]">
      <span className="font-bold">{tr('To confirm:')} </span>{items.join(', ')}.
    </div>
  )
}

export function Note({ kind = 'info', children }: { kind?: 'info' | 'warn' | 'pine'; children: ReactNode }) {
  const cls = kind === 'warn' ? 'bg-warnsoft text-warn' : kind === 'pine' ? 'bg-pinesoft text-pine' : 'bg-surface2 text-ink'
  return (
    <div className={`rounded-2xl px-3.5 py-3 text-[0.97rem] flex gap-2.5 items-start ${cls}`}>
      <Icon name={kind === 'warn' ? 'warn' : 'info'} size={20} className="mt-0.5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export function Empty({ icon = 'snow', title, children }: { icon?: string; title: string; children?: ReactNode }) {
  return (
    <div className="text-center px-6 py-10">
      <Icon name={icon} size={34} className="mx-auto text-pine" />
      <p className="font-bold text-[1.1rem] mt-3">{title}</p>
      {children && <div className="text-ink2 mt-1">{children}</div>}
    </div>
  )
}

export function PageHead({ title, sub, back, right, photo }: { title: string; sub?: string; back?: () => void; right?: ReactNode; photo?: string }) {
  if (photo) {
    return (
      <header>
        <div className="photo-head h-[10.5rem]">
          <img src={`/photos/${photo}.webp`} alt="" />
          <div className="scrim" />
          <div className="absolute top-0 inset-x-0 p-3 safe-t flex items-center gap-2">
            {back && (
              <button type="button" onClick={back} aria-label={tr('Back')} className="press grid place-items-center w-12 h-12 mt-1 rounded-full bg-white/90 text-[#0f2a20] shrink-0">
                <Icon name="left" />
              </button>
            )}
            <span className="flex-1" />
            {right}
          </div>
          <h1 className="serif text-[2.15rem] text-white absolute left-4 right-4 bottom-3" style={{ textShadow: '0 1px 10px rgb(0 0 0 / 0.55)' }}>{title}</h1>
        </div>
        {sub && <p className="text-ink2 px-4 mt-3">{sub}</p>}
      </header>
    )
  }
  return (
    <header className="safe-t">
      <div className="px-4 pt-4 pb-2">
        <div className="flex items-center gap-3">
          {back && (
            <button type="button" onClick={back} aria-label={tr('Back')} className="press grid place-items-center w-12 h-12 -ml-1 rounded-full bg-surface2 border-2 border-line shrink-0">
              <Icon name="left" />
            </button>
          )}
          <h1 className="serif text-[1.9rem] flex-1 min-w-0">{title}</h1>
          {right}
        </div>
        {sub && <p className="text-ink2 mt-1.5">{sub}</p>}
      </div>
    </header>
  )
}

export function Stepper({ label, value, onMinus, onPlus, minusLabel, plusLabel }: { label: string; value: string; onMinus: () => void; onPlus: () => void; minusLabel: string; plusLabel: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex-1 font-semibold">{label}</span>
      <button type="button" aria-label={minusLabel} onClick={onMinus} className="press w-13 h-13 min-w-[3.25rem] min-h-[3.25rem] rounded-full bg-surface2 border-2 border-line text-[1.5rem] font-bold leading-none">−</button>
      <span className="num font-bold text-[1.25rem] w-[4.6rem] text-center" aria-live="polite">{value}</span>
      <button type="button" aria-label={plusLabel} onClick={onPlus} className="press w-13 h-13 min-w-[3.25rem] min-h-[3.25rem] rounded-full bg-surface2 border-2 border-line text-[1.5rem] font-bold leading-none">+</button>
    </div>
  )
}

export function Toggle({ on, onChange, label, sub }: { on: boolean; onChange: (v: boolean) => void; label: string; sub?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="press-row w-full flex items-center gap-3 py-3 text-left min-h-[3.4rem]">
      <span className="flex-1 min-w-0">
        <span className="font-semibold block">{label}</span>
        {sub && <span className="text-ink2 text-[0.94rem] block">{sub}</span>}
      </span>
      <span className={`relative w-[3.4rem] h-8 rounded-full border-2 transition-colors ${on ? 'bg-pine border-pine' : 'bg-surface2 border-line'}`}>
        <span className="absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform" style={{ left: 2, transform: `translateX(${on ? 22 : 0}px)` }} />
      </span>
    </button>
  )
}

// ---------- Bottom sheet: follows the finger, can be flicked away, springs back if you change your mind ----------
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const controls = useDragControls()
  const reduce = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const t = setTimeout(() => ref.current?.focus(), 60)
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(t) }
  }, [open, onClose])
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div className="absolute inset-0 bg-black/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={onClose} />
          <motion.div
            ref={ref} tabIndex={-1}
            className="relative w-full max-w-[34rem] bg-bg rounded-t-[1.75rem] outline-none flex flex-col"
            style={{ maxHeight: '92dvh', boxShadow: 'var(--shadow-lift)' }}
            initial={reduce ? { opacity: 0 } : { y: '100%' }}
            animate={reduce ? { opacity: 1 } : { y: 0 }}
            exit={reduce ? { opacity: 0 } : { y: '100%' }}
            transition={reduce ? { duration: 0.15 } : { type: 'spring', bounce: 0, duration: 0.42 }}
            drag={reduce ? false : 'y'} dragControls={controls} dragListener={false}
            dragConstraints={{ top: 0 }} dragElastic={{ top: 0.04, bottom: 1 }} dragSnapToOrigin
            onDragEnd={(_, info) => { if (info.offset.y + info.velocity.y * 0.18 > 150) onClose() }}
          >
            <div className="pt-2.5 pb-1 cursor-grab" style={{ touchAction: 'none' }} onPointerDown={(e) => controls.start(e)}>
              <div className="mx-auto w-11 h-1.5 rounded-full bg-line" />
              <div className="flex items-center gap-2 px-4 pt-2">
                <h2 className="serif text-[1.45rem] flex-1 min-w-0">{title}</h2>
                <button type="button" aria-label={tr('Close')} onClick={onClose} onPointerDown={(e) => e.stopPropagation()} className="press grid place-items-center w-12 h-12 rounded-full bg-surface2 border-2 border-line shrink-0">
                  <Icon name="x" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto overscroll-contain px-4 pb-4 pt-2 flex-1">{children}</div>
            {footer && <div className="px-4 pt-3 border-t border-line safe-b"><div className="pb-3">{footer}</div></div>}
            {!footer && <div className="safe-b" />}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

// ---------- Toasts ----------
export function Toasts() {
  const [list, setList] = useState<ToastMsg[]>([])
  useEffect(() => onToast((t) => {
    setList((l) => [...l.slice(-2), t])
    setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), t.action ? 7000 : 4200)
  }), [])
  return createPortal(
    <div className="fixed left-0 right-0 z-[60] flex flex-col items-center gap-2 px-4 pointer-events-none" style={{ bottom: 'calc(6.4rem + env(safe-area-inset-bottom, 0px))' }} aria-live="polite">
      <AnimatePresence>
        {list.map((t) => (
          <motion.div key={t.id} layout initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
            className="max-w-[32rem] w-full rounded-2xl px-4 py-3 flex items-center gap-3 font-semibold"
            style={{ background: 'var(--ink)', color: 'var(--bg)', boxShadow: 'var(--shadow-lift)' }}>
            <Icon name={t.kind === 'ok' ? 'check' : t.kind === 'warn' ? 'warn' : 'info'} size={20} className="shrink-0" />
            <span className="flex-1 min-w-0">{t.text}</span>
            {t.action && (
              <button type="button" className="press pointer-events-auto underline underline-offset-2 font-bold min-h-[2.75rem] px-2" onClick={() => { t.action!.run(); setList((l) => l.filter((x) => x.id !== t.id)) }}>
                {t.action.label}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  )
}

export function Row({ icon, title, sub, right, onClick, color }: { icon?: string; title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; color?: string }) {
  const body = (
    <>
      {icon && <span className="grid place-items-center w-11 h-11 rounded-2xl bg-surface2 shrink-0" style={color ? { color } : undefined}><Icon name={icon} /></span>}
      <span className="flex-1 min-w-0">
        <span className="font-semibold block">{title}</span>
        {sub && <span className="text-ink2 text-[0.95rem] block">{sub}</span>}
      </span>
      {right ?? (onClick && <Icon name="right" className="text-ink2 shrink-0" />)}
    </>
  )
  return onClick
    ? <button type="button" onClick={onClick} className="press-row w-full flex items-center gap-3 px-4 py-3 text-left min-h-[3.75rem]">{body}</button>
    : <div className="flex items-center gap-3 px-4 py-3 min-h-[3.75rem]">{body}</div>
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="mt-6">
      <div className="px-4 flex items-end gap-2 mb-2">
        <h2 className="font-bold text-[1.15rem] flex-1">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  )
}

export const tel = (p?: string) => (p ? `tel:${p.replace(/[^+\d]/g, '')}` : undefined)
export const mapsUrl = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
