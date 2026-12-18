import type { ReactNode } from 'react'
import type { BlockType } from '../sync/types'

// Small original illustrations, drawn for this app. Flat shapes, one shared palette, 64 by 64.
const W = '#ffffff', SKY = '#bfe3f5', BLUE = '#2b7fb8', PINE = '#2f7a57', PINED = '#1f5a41', WOOD = '#c98b4b', WOODD = '#7d5230'
const SUN = '#f6c453', BERRY = '#c8475f', NIGHT = '#2b3a55', SLATE = '#5b6b79', CREAM = '#fff1d6'

export type ArtName = BlockType | 'dog' | 'camera' | 'bag' | 'ticket' | 'pizza' | 'fireworks' | 'peak'

const ART: Record<ArtName, ReactNode> = {
  home: (
    <>
      <ellipse cx="32" cy="55" rx="27" ry="5" fill={W} />
      <rect x="15" y="30" width="29" height="23" rx="2.5" fill={WOOD} />
      <path d="M9 33 29.500 13 50 33Z" fill={WOODD} />
      <path d="M16.500 26 29.500 13 42.500 26q-6.500-3-13-1-6.500-2-13 1Z" fill={W} />
      <rect x="25" y="40" width="9" height="13" rx="2" fill={WOODD} />
      <rect x="36.500" y="36" width="5.500" height="6" rx="1.200" fill={SUN} />
      <path d="M54 53v-7" stroke={WOODD} strokeWidth="2.400" strokeLinecap="round" />
      <path d="M54 28 60 47H48Z" fill={PINE} />
    </>
  ),
  drive: (
    <>
      <path d="M2 46 20 22l10 13 8-9 24 20Z" fill={SKY} />
      <path d="m20 22 5 6.500-5 2-4-3.200Z" fill={W} />
      <rect x="2" y="46" width="60" height="12" rx="4" fill={SLATE} />
      <path d="M8 53h7m9 0h7m9 0h7" stroke={W} strokeWidth="2.400" strokeLinecap="round" />
      <path d="M17 45c1-6 4-10 10-10h10c5 0 8 3 10 7l3 1c1.600.6 2 1.600 2 3v2H15v-1c0-1 .8-2 2-2Z" fill={BERRY} />
      <path d="M25 38h8v5H22c.4-2.600 1.400-4.400 3-5Zm10 0h3c3 0 5 2.400 6 5h-9Z" fill="#e4f3fb" />
      <circle cx="24" cy="49" r="4.200" fill={NIGHT} /><circle cx="24" cy="49" r="1.600" fill={W} />
      <circle cx="44" cy="49" r="4.200" fill={NIGHT} /><circle cx="44" cy="49" r="1.600" fill={W} />
    </>
  ),
  ski: (
    <>
      <g transform="rotate(26 32 32)"><rect x="28.500" y="5" width="7" height="54" rx="3.500" fill={BERRY} /><rect x="28.500" y="27" width="7" height="10" fill={NIGHT} /></g>
      <g transform="rotate(-26 32 32)"><rect x="28.500" y="5" width="7" height="54" rx="3.500" fill={BLUE} /><rect x="28.500" y="27" width="7" height="10" fill={NIGHT} /></g>
      <circle cx="32" cy="32" r="3" fill={SUN} />
    </>
  ),
  lesson: (
    <>
      <path d="M12 37a20 20 0 0 1 40 0v5a7 7 0 0 1-7 7H19a7 7 0 0 1-7-7Z" fill={PINE} />
      <rect x="8.500" y="30" width="47" height="6.500" rx="3.200" fill={NIGHT} />
      <rect x="17" y="25.500" width="30" height="16" rx="8" fill={SUN} />
      <path d="M23 31.500q4.500-3.500 9 0" stroke={W} strokeWidth="2.600" strokeLinecap="round" fill="none" opacity=".85" />
      <path d="M21 49q11 8 22 0" stroke={NIGHT} strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="m53 6 1.900 4 4.300.5-3.200 3 .8 4.300L53 15.700l-3.800 2.100.8-4.300-3.200-3 4.300-.5Z" fill={SUN} />
    </>
  ),
  lunch: (
    <>
      <path d="M24 19q-3-4 0-8m8 8q-3-4 0-8m8 8q-3-4 0-8" stroke={SLATE} strokeWidth="2.600" fill="none" strokeLinecap="round" opacity=".6" />
      <path d="M9 29h46a23 23 0 0 1-46 0Z" fill={BERRY} />
      <ellipse cx="32" cy="29" rx="23" ry="5.500" fill={SUN} />
      <path d="M22 28q4-3 8 0m5 1q3-2 6 0" stroke={W} strokeWidth="2" fill="none" strokeLinecap="round" opacity=".8" />
      <rect x="23" y="51" width="18" height="4.500" rx="2.200" fill={NIGHT} />
    </>
  ),
  apres: (
    <>
      <path d="M44 30h4a6.500 6.500 0 0 1 0 13h-4" stroke={BERRY} strokeWidth="5" fill="none" />
      <path d="M15 25h29v19a11 11 0 0 1-11 11h-7a11 11 0 0 1-11-11Z" fill={BERRY} />
      <path d="M15 26q3-9 10-6 4-7 9-1 7-3 10 7Z" fill={W} />
      <circle cx="24" cy="23" r="1.600" fill={WOODD} /><circle cx="34" cy="20.500" r="1.600" fill={WOODD} />
      <path d="M54 6v11" stroke={NIGHT} strokeWidth="2.600" strokeLinecap="round" />
      <circle cx="51.300" cy="17.500" r="3.200" fill={NIGHT} />
      <path d="M54 6q5 1 6 5" stroke={NIGHT} strokeWidth="2.600" fill="none" strokeLinecap="round" />
    </>
  ),
  spa: (
    <>
      <circle cx="32" cy="26" r="11.500" fill="none" stroke={BERRY} strokeWidth="9.500" />
      <path d="M32 9.800v9.400m0 13.600v9.400M15.800 26h9.400m13.600 0h9.400" stroke={W} strokeWidth="5" />
      <path d="M3 45q7.200-6 14.500 0t14.500 0 14.500 0 14.500 0v13H3Z" fill={BLUE} />
      <path d="M3 53q7.200-5 14.500 0t14.500 0 14.500 0 14.500 0" stroke={W} strokeWidth="2.400" fill="none" opacity=".75" />
    </>
  ),
  activity: (
    <>
      <path d="M3 55q29-7 58 0v6H3Z" fill={W} />
      <path d="M9 47h37a8.500 8.500 0 0 0 8.500-8.500" stroke={BERRY} strokeWidth="4.600" fill="none" strokeLinecap="round" />
      <path d="M18 35v12m22-12v12" stroke={WOODD} strokeWidth="4" strokeLinecap="round" />
      <rect x="11" y="27.500" width="36" height="7.500" rx="3.700" fill={WOOD} />
      <path d="M47 31q10-2 12-13" stroke={NIGHT} strokeWidth="2.300" fill="none" strokeLinecap="round" />
    </>
  ),
  dinner: (
    <>
      <path d="M23 25 15 8m26 17 7-16" stroke={SLATE} strokeWidth="2.700" strokeLinecap="round" />
      <rect x="10.500" y="3.500" width="8.500" height="8.500" rx="2.200" fill={WOOD} /><rect x="44.500" y="4.500" width="8.500" height="8.500" rx="2.200" fill={WOOD} />
      <rect x="50" y="27.500" width="11.500" height="5" rx="2.500" fill={NIGHT} />
      <path d="M11 26h42v7a16 16 0 0 1-16 16H27a16 16 0 0 1-16-16Z" fill={BERRY} />
      <ellipse cx="32" cy="26" rx="21" ry="5.200" fill={SUN} />
      <path d="M22 49v8m20-8v8" stroke={NIGHT} strokeWidth="3" strokeLinecap="round" />
      <path d="M32 61q-5.500-3-2.200-8.500 1 2 2.200 1.500 0-3 1.200-4.500 4.300 6.500-1.200 11.500Z" fill={SUN} />
    </>
  ),
  sleep: (
    <>
      <path d="M39 8a23 23 0 1 0 17 31A19 19 0 0 1 39 8Z" fill={SUN} />
      <path d="m13 9 1.700 3.500 3.900.5-2.900 2.700.7 3.800L13 17.700 9.600 19.500l.7-3.800-2.900-2.700 3.900-.5Z" fill={SUN} />
      <path d="M43 41h9l-9 10h9" stroke={NIGHT} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M51 27h5.500l-5.500 6.500h5.500" stroke={NIGHT} strokeWidth="2.400" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  dog: (
    <>
      <path d="M15 17q-9 10-4 25 6.500-2 9-11Zm34 0q9 10 4 25-6.500-2-9-11Z" fill={WOODD} />
      <ellipse cx="32" cy="32" rx="18.500" ry="19.500" fill={WOOD} />
      <ellipse cx="32" cy="41" rx="11.500" ry="9.500" fill={CREAM} />
      <circle cx="24.500" cy="29" r="2.700" fill={NIGHT} /><circle cx="39.500" cy="29" r="2.700" fill={NIGHT} />
      <ellipse cx="32" cy="36.500" rx="3.800" ry="2.800" fill={NIGHT} />
      <path d="M27.500 42.500q4.500 3.200 9 0" stroke={NIGHT} strokeWidth="1.900" fill="none" strokeLinecap="round" />
      <path d="M29.800 44.300h4.400v3.200a2.200 2.200 0 0 1-4.400 0Z" fill={BERRY} />
    </>
  ),
  camera: (
    <>
      <path d="M21 21l3.500-7h15l3.500 7Z" fill={NIGHT} />
      <rect x="7" y="20" width="50" height="33" rx="8.500" fill={NIGHT} />
      <circle cx="32" cy="36.500" r="11.500" fill={W} /><circle cx="32" cy="36.500" r="7.500" fill={BLUE} /><circle cx="29.300" cy="33.800" r="2.200" fill={W} />
      <rect x="44.500" y="25" width="7.500" height="4.500" rx="2.200" fill={SUN} />
    </>
  ),
  bag: (
    <>
      <path d="M22 23v-5a10 10 0 0 1 20 0v5" stroke={WOODD} strokeWidth="4.200" fill="none" />
      <rect x="7" y="22" width="50" height="31" rx="10.500" fill={PINE} />
      <rect x="7" y="33.500" width="50" height="6.500" fill={SUN} />
      <rect x="27.500" y="30.500" width="9" height="12.500" rx="2.200" fill={W} />
    </>
  ),
  ticket: (
    <>
      <path d="M7 21a4.500 4.500 0 0 1 4.500-4.500h41A4.500 4.500 0 0 1 57 21v6.500a4.500 4.500 0 0 0 0 9V43a4.500 4.500 0 0 1-4.500 4.500h-41A4.500 4.500 0 0 1 7 43v-6.500a4.500 4.500 0 0 0 0-9Z" fill={SUN} />
      <path d="M41 19v26" stroke={W} strokeWidth="2.600" strokeDasharray="3 4.200" />
      <path d="m16.500 32 5.500 5.500 10-11" stroke={PINED} strokeWidth="4.200" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  pizza: (
    <>
      <circle cx="32" cy="32" r="25" fill={WOOD} /><circle cx="32" cy="32" r="19.500" fill={SUN} />
      <circle cx="24" cy="25.500" r="4.200" fill={BERRY} /><circle cx="40" cy="24" r="3.600" fill={BERRY} /><circle cx="38" cy="40.500" r="4.200" fill={BERRY} /><circle cx="24.500" cy="41" r="3.200" fill={BERRY} />
      <path d="M29 32.500q3.500-4.500 7 0-3.500 4.500-7 0Z" fill={PINE} />
    </>
  ),
  fireworks: (
    <>
      <path d="M32 5v9m0 27v7M9 27h9m28 0h9M15.500 10.500l6.500 6.500m20 20 6.500 6.500m0-33-6.500 6.500M22 37l-6.500 6.500" stroke={BERRY} strokeWidth="3.400" strokeLinecap="round" />
      <circle cx="32" cy="27" r="5.500" fill={SUN} />
      <path d="M51 49v7m-3.500-3.500h7" stroke={BLUE} strokeWidth="2.800" strokeLinecap="round" />
      <path d="M12 51v6m-3-3h6" stroke={PINE} strokeWidth="2.800" strokeLinecap="round" />
    </>
  ),
  peak: (
    <>
      <circle cx="50" cy="14" r="6.500" fill={SUN} />
      <path d="M3 55 24 17l10 17 6-8 21 29Z" fill={BLUE} />
      <path d="m24 17 6 10-6 3.200-5.500-4.200Zm16 9 5.200 7.200-5.200 2.200-4-3.600Z" fill={W} />
    </>
  ),
}

export function Art({ name, size = 44, className }: { name: ArtName; size?: number; className?: string }) {
  return <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden="true" focusable="false">{ART[name]}</svg>
}

/** An illustration on a soft rounded tile. With no tone it takes the block type colour around it. */
export function ArtTile({ name, size = 46, tone }: { name: ArtName; size?: number; tone?: 'pine' | 'wood' | 'sky' | 'berry' | 'sun' }) {
  return <span className="arttile" data-tone={tone} style={{ width: size, height: size }}><Art name={name} size={Math.round(size * 0.8)} /></span>
}

const TONES = ['wood', 'sky', 'berry', 'pine', 'sun'] as const
/** A steady tone for a name, so a card keeps its colour between visits. */
export function toneFor(key: string): (typeof TONES)[number] {
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0
  return TONES[h % TONES.length]
}

/** Picks the drawing for a restaurant from what it serves. It is a symbol of the food, not a picture of the place. */
export function restArt(cuisine: string, slope?: boolean): ArtName {
  const c = cuisine.toLowerCase()
  if (/pizz|ital/.test(c)) return 'pizza'
  if (/fondue|raclette|savoy/.test(c)) return 'dinner'
  if (/bar|terrace|après|apres|live|dj/.test(c)) return 'apres'
  return slope ? 'peak' : 'lunch'
}

export const ACT_ART: Record<string, ArtName> = { apres: 'apres', spa: 'spa', dogsled: 'dog', horse: 'peak', sledge: 'activity', event: 'fireworks', shop: 'bag', rest: 'home', other: 'peak' }
