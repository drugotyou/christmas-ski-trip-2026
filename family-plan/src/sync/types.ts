import { tr } from '../i18n'
// Shared data shapes. Everything the app stores is a small JSON document.

export type Role = 'admin' | 'family' | 'friend'

export interface Doc<T = any> {
  id: string
  kind: string
  data: T
  rev?: number
  at?: string
  by?: string | null
  del?: boolean
}

export interface Me { id: string; name: string; color: string; role: Role; person: string | null }
export interface Session { token: string; me: Me; trip: { id: string; name: string }; topic: string }

export type BlockType = 'home' | 'drive' | 'ski' | 'lesson' | 'lunch' | 'apres' | 'spa' | 'activity' | 'dinner' | 'sleep'
export const BLOCK_TYPES: BlockType[] = ['home', 'drive', 'ski', 'lesson', 'lunch', 'apres', 'spa', 'activity', 'dinner', 'sleep']
export const TYPE_LABEL: Record<BlockType, string> = {
  home: tr('Home'), drive: tr('Drive'), ski: tr('Ski'), lesson: tr('Lesson'), lunch: tr('Lunch'), apres: tr('Après'),
  spa: tr('Spa'), activity: tr('Activity'), dinner: tr('Dinner'), sleep: tr('Sleep'),
}

export interface Travel { min: number; back?: number; mode?: 'drive' | 'bus' | 'taxi' | 'lift' | 'walk'; from?: string; to?: string; cost?: number }

export interface Block {
  id: string
  start: number            // minutes after midnight
  dur: number              // minutes, 0 = a moment
  type: BlockType
  title: string
  detail?: string
  who?: string             // label shown to people
  ppl?: string[]           // person keys taking part
  travel?: Travel          // getting there before the start (and back)
  pin?: number             // committed start time: lesson slot or table time
  restId?: string
  actId?: string
  slot?: 'lunch' | 'dinner'
  tags?: string[]          // far, high, lift, alcohol, late, optional, adults, money, aston, checkout, leave
  label?: string           // shown instead of a clock time when the time is not known
  src?: 'pdf' | 'advisor' | 'user'
}

export interface SkiPlan {
  resort: string
  parking?: string
  driveMin?: number
  lesson?: string
  beginner?: string
  note?: string
}

export interface Idea { t: string; d: string; src?: Src[]; add?: Partial<Block> }

export interface Day {
  date: string             // 2026-12-20
  title: string
  kicker: string
  photo: string
  blocks: Block[]
  meals: string
  watch: string
  locked?: boolean
  lastLift?: number | null // entered by the family each morning, never guessed
  ski?: SkiPlan
  move?: { mode: string; text: string }
  ideas?: Idea[]
  flags?: string[]         // plan risks found in research
  low?: { lunch?: string; apres?: string } // sheltered swaps for bad weather
  cheap?: { dinner?: string }              // cheaper swap when money has not landed
}

export interface Src { t: string; u: string }

export interface Rest {
  name: string
  village: string
  area: 'courchevel' | 'latania' | 'meribel' | 'valthorens' | 'bozel'
  meals: ('lunch' | 'dinner')[]
  slope: boolean
  cuisine: string
  why?: string
  dish?: string
  priceMin?: number
  priceMax?: number
  priceNote?: string
  phone?: string
  email?: string
  web?: string
  bookUrl?: string
  bookHow?: string
  hours?: string
  dog: 'yes' | 'no' | 'unknown'
  dogNote?: string
  mum: 'yes' | 'no' | 'unknown'
  mumNote?: string
  terrace?: boolean
  fondue?: boolean
  vibe?: 'lively' | 'quiet' | 'mixed'
  driveMin?: number
  ski?: string
  dress?: string
  bookNow?: boolean
  freeCancel?: boolean
  exclusive?: boolean
  ranks?: string[]
  inPlan?: string
  tbc?: string[]
  src: Src[]
  checked: string
}

export type ActCat = 'apres' | 'spa' | 'dogsled' | 'horse' | 'sledge' | 'event' | 'shop' | 'rest' | 'other'

export interface Act {
  name: string
  cat: ActCat
  village: string
  what: string
  when?: string
  price?: string
  priceNum?: number
  phone?: string
  email?: string
  web?: string
  bookUrl?: string
  bookAhead?: boolean
  driveMin?: number
  dur?: number
  family?: boolean       // suits everyone
  adultsOnly?: boolean
  minor?: 'yes' | 'no' | 'limited'
  minorNote?: string
  mum?: boolean
  dog?: 'yes' | 'no' | 'unknown'
  weather?: boolean
  warn?: string[]
  best?: string
  music?: string
  crowd?: string
  peak?: string
  lastLift?: string
  skiAccess?: string
  taxi?: string
  entry?: string
  dress?: string
  ranks?: string[]
  blockType?: BlockType
  tbc?: string[]
  src: Src[]
  checked: string
}

export type BookStatus = 'tobook' | 'requested' | 'confirmed' | 'paid' | 'cancelled'
export const BOOK_STATUS: BookStatus[] = ['tobook', 'requested', 'confirmed', 'paid', 'cancelled']
export const BOOK_LABEL: Record<BookStatus, string> = {
  tobook: tr('To book'), requested: tr('Requested'), confirmed: tr('Confirmed'), paid: tr('Paid'), cancelled: tr('Cancelled'),
}

export interface Book {
  title: string
  cat: 'stay' | 'car' | 'passes' | 'rental' | 'lesson' | 'lunch' | 'dinner' | 'spa' | 'activity' | 'taxi'
  date?: string
  time?: string
  party?: number
  who?: string            // person key responsible
  deadline?: string
  status?: BookStatus     // starting status
  how?: string
  ahead?: string
  deposit?: string
  cancel?: string
  phone?: string
  email?: string
  url?: string
  ask?: string[]
  fr?: string
  en?: string
  restId?: string
  actId?: string
  friend?: boolean
  money?: boolean         // only once the money has landed
  src?: Src[]
}

export interface Cost {
  label: string
  cat: 'house' | 'car' | 'passes' | 'rental' | 'lessons' | 'lunches' | 'dinners' | 'spa' | 'activities' | 'tolls' | 'fuel' | 'parking' | 'apres' | 'taxi'
  amount?: number | null
  min?: number
  max?: number
  status: 'paid' | 'topay' | 'tbc'
  money?: boolean
  optional?: boolean
  note?: string
  src?: Src[]
}

export interface Expense { label: string; amount: number; paidBy: string; split: string[]; by: string; at: string; cat?: string }

export interface Person { name: string; note: string; color: string; adult: boolean; skier: boolean; minor?: boolean; dog?: boolean; order: number }

export interface Guide { type: string; title: string; order?: number; friend?: boolean; [k: string]: any }

export interface Trip {
  name: string
  start: string
  end: string
  tz: string
  base: Record<string, string>
  travel: Record<string, string>
  rules: string[]
  moneyLanded: boolean
  links: { weather: Src[]; snow: Src[]; lifts: Src[]; roads: Src[] }
  checklist: { id: string; t: string }[]
  carKit: string
  weatherTurns: string
  checked: string
}
