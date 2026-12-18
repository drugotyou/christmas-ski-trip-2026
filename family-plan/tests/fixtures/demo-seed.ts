// A small fictional trip used by tests and local development. No real family data here.
import type { Block, Doc } from '../../src/sync/types'

const T = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m }
const ALL = ['alex', 'sam', 'kit', 'mum']
const SKI = ['alex', 'sam', 'kit']
const b = (id: string, time: string, dur: number, type: Block['type'], title: string, o: Partial<Block> = {}): Block =>
  ({ id, start: T(time), dur, type, title, who: 'Everyone', ppl: ALL, src: 'pdf', ...o })

export const DEMO_DAY_1 = '2026-12-20'
export const DEMO_DAY_2 = '2026-12-21'

const day1: Block[] = [
  b('a-wake', '07:30', 15, 'home', 'Wake up, weather and lift check'),
  b('a-dog', '07:45', 15, 'home', 'Dog walk', { tags: ['aston'] }),
  b('a-bfast', '08:00', 45, 'home', 'Breakfast at home'),
  b('a-drive', '08:45', 30, 'drive', 'Drive to the lifts', { travel: { min: 20, mode: 'drive', from: 'Chalet', to: 'Lifts' }, tags: ['leave'] }),
  b('a-ski', '09:15', 225, 'ski', 'Morning ski', { who: 'Skiers', ppl: SKI, tags: ['lift'] }),
  b('a-lesson', '12:00', 120, 'lesson', 'Mum private lesson', { who: 'Mum', ppl: ['mum'], pin: 720 }),
  b('a-lunch', '13:00', 90, 'lunch', 'Lunch: Chalet du Lac, Pineville', { who: 'Skiers', ppl: SKI, restId: 'rest:lac', slot: 'lunch', pin: 780 }),
  b('a-ski2', '14:30', 60, 'ski', 'Afternoon runs', { who: 'Skiers', ppl: SKI, tags: ['lift'] }),
  b('a-apres', '15:30', 60, 'apres', 'Après: The Marmot terrace', { actId: 'act:marmot', tags: ['lift', 'alcohol'] }),
  b('a-home', '17:30', 30, 'drive', 'Drive home', { travel: { min: 20, mode: 'drive', from: 'Lifts', to: 'Chalet' } }),
  b('a-dinner', '19:30', 120, 'dinner', 'Dinner: La Grange, Pineville', { restId: 'rest:grange', slot: 'dinner', pin: 1170, travel: { min: 10, back: 10, mode: 'drive', from: 'Chalet', to: 'Pineville' }, tags: ['money'] }),
  b('a-sleep', '22:30', 0, 'sleep', 'Sleep'),
]
const day2: Block[] = [
  b('b-wake', '08:00', 30, 'home', 'Wake up'),
  b('b-bfast', '08:30', 45, 'home', 'Breakfast at home'),
  b('b-ski', '09:30', 180, 'ski', 'Ski the far valley', { who: 'Skiers', ppl: SKI, tags: ['lift', 'far', 'high'] }),
  b('b-lunch', '12:30', 90, 'lunch', 'Lunch: Summit Hut', { who: 'Skiers', ppl: SKI, restId: 'rest:summit', slot: 'lunch', pin: 750 }),
  b('b-dinner', '19:00', 120, 'dinner', 'Dinner at home', {}),
  b('b-sleep', '22:00', 0, 'sleep', 'Sleep'),
]

const S = [{ t: 'Demo source', u: 'https://example.com/demo' }]
const rest = (name: string, o: Record<string, unknown>) => ({ name, village: 'Pineville', area: 'courchevel', meals: ['lunch', 'dinner'], slope: false, cuisine: 'Mountain cooking', dog: 'unknown', mum: 'yes', src: S, checked: '2026-12-18', ...o })
const act = (name: string, cat: string, o: Record<string, unknown>) => ({ name, cat, village: 'Pineville', what: 'Demo activity.', family: true, minor: 'yes', mum: true, dog: 'unknown', src: S, checked: '2026-12-18', dur: 60, blockType: 'activity', ...o })

export function demoSeed(): Doc[] {
  const d: Doc[] = []
  const add = (id: string, data: unknown) => d.push({ id, kind: id.split(':')[0], data })
  add('trip', {
    name: 'Demo Alpine Week', start: DEMO_DAY_1, end: DEMO_DAY_2, tz: 'Europe/Paris', base: { Place: 'Demo chalet' }, travel: {}, rules: ['Sober driver always.'],
    moneyLanded: false, links: { weather: S, snow: S, lifts: S, roads: S }, checklist: [{ id: 'passes', t: 'Ski passes' }, { id: 'gloves', t: 'Gloves' }],
    carKit: 'Passes, gloves.', weatherTurns: 'Stay low.', checked: '2026-12-18',
  })
  add('person:alex', { name: 'Alex', note: 'Organiser', color: '#1f5a41', adult: true, skier: true, order: 1 })
  add('person:sam', { name: 'Sam', note: 'Skier', color: '#b03a5b', adult: true, skier: true, order: 2 })
  add('person:kit', { name: 'Kit', note: '14, skier', color: '#1d6fa5', adult: false, skier: true, minor: true, order: 3 })
  add('person:mum', { name: 'Mum', note: 'Beginner', color: '#b4763a', adult: true, skier: false, order: 4 })
  add('person:rex', { name: 'Rex', note: 'The dog', color: '#5b6b7a', adult: false, skier: false, dog: true, order: 5 })
  add(`day:${DEMO_DAY_1}`, { date: DEMO_DAY_1, kicker: 'Warm-up day', title: 'Easy runs and a first lesson.', photo: 'latania', blocks: day1, meals: 'Lunch at Chalet du Lac.', watch: 'Check the last lift.', lastLift: null, locked: false,
    ski: { resort: 'Pineville', parking: 'Main car park', driveMin: 20, lesson: '12:00 at the snow front', beginner: 'Nursery slope' }, move: { mode: 'Drive', text: 'Twenty minutes each way.' },
    ideas: [{ t: 'A spa after skiing', d: 'The pool is open late.', src: S, add: { start: 1020, dur: 60, type: 'spa', title: 'Pool and sauna', actId: 'act:pool', src: 'advisor' } }],
    flags: ['Demo warning: the last lift is early today.'], low: { lunch: 'rest:grange', apres: 'act:pool' }, cheap: { dinner: 'rest:lac' } })
  add(`day:${DEMO_DAY_2}`, { date: DEMO_DAY_2, kicker: 'Big day', title: 'The far valley.', photo: 'valthorens', blocks: day2, meals: 'Summit Hut.', watch: 'Wind.', lastLift: null, locked: false, ideas: [], flags: [], cheap: { dinner: 'home' } })
  add('rest:lac', rest('Chalet du Lac', { driveMin: 15, fondue: true, terrace: true, priceMin: 20, priceMax: 35, vibe: 'quiet', dog: 'yes', inPlan: 'Day 1 lunch', ranks: ['Best value'] }))
  add('rest:grange', rest('La Grange', { driveMin: 10, fondue: true, priceMin: 40, priceMax: 60, vibe: 'lively', phone: '01 23 45 67 89', inPlan: 'Day 1 dinner', ranks: ['Best fondue'] }))
  add('rest:summit', rest('Summit Hut', { slope: true, mum: 'no', meals: ['lunch'], terrace: true, exclusive: true, vibe: 'lively' }))
  add('rest:lodge', rest('The Old Lodge', { driveMin: 35, dog: 'yes', priceMin: 25, priceMax: 45, vibe: 'quiet', exclusive: true, ranks: ['Best exclusive'] }))
  add('act:marmot', act('The Marmot terrace', 'apres', { blockType: 'apres', minor: 'limited', warn: ['Kit: terrace only, no alcohol'], ranks: ['Best party'] }))
  add('act:pool', act('Pool and sauna', 'spa', { blockType: 'spa', dog: 'no', bookAhead: true, driveMin: 15 }))
  add('act:dogs', act('Dog sledding', 'dogsled', { dog: 'no', weather: true, bookAhead: true, priceNum: 200, warn: ['Rex cannot come'] }))
  add('act:club', act('Late club', 'apres', { adultsOnly: true, minor: 'no', family: false, mum: false, blockType: 'apres' }))
  add('guide:brief', { type: 'brief', friend: true, title: 'Booking brief', intro: 'Thank you for helping.', party: 'Four people.', name: 'Name: Alex.', dog: 'Ask about the dog.', table: 'Terrace if sunny.', allergies: 'None noted.', rules: 'Free cancellation only.', fr: 'Bonjour, une table pour quatre.', en: 'Hello, a table for four.', msgFr: 'Bonjour.', msgEn: 'Hello.', src: S })
  add('guide:move-pineville', { type: 'move', order: 1, title: 'Pineville', drive: 'About 20 minutes.', park: 'Main car park, first hour free.', src: S })
  add('guide:dress-ski', { type: 'dress', order: 1, title: 'Ski day', code: 'No code', all: 'Three layers.', dru: 'Shell.', sister: 'Shell.', brother: 'Mittens.', mum: 'Warm layers.', avoid: 'Cotton.' })
  add('guide:bookhow-restaurants', { type: 'bookhow', order: 1, title: 'Restaurants', how: 'Phone.', ahead: 'Now.', deposit: 'Ask.', cancel: 'Ask.', say: 'Table for four.', fr: 'Bonjour.', src: S })
  add('book:dinner-1', { title: 'Dinner day 1: La Grange', cat: 'dinner', date: DEMO_DAY_1, time: '19:30', party: 4, restId: 'rest:grange', friend: true, status: 'tobook', who: 'alex', deadline: '2026-12-19', how: 'By phone.', phone: '01 23 45 67 89', fr: 'Bonjour, une table pour quatre.', en: 'A table for four.', ask: ['Dog welcome?'], money: true })
  add('book:passes', { title: 'Ski passes', cat: 'passes', date: DEMO_DAY_1, status: 'tobook', who: 'alex', deadline: '2026-12-19', how: 'Online.' })
  add('cost:house', { label: 'Chalet', cat: 'house', amount: 1000, status: 'paid' })
  add('cost:passes', { label: 'Ski passes', cat: 'passes', amount: 600, status: 'topay' })
  add('cost:dinner', { label: 'Dinner: La Grange', cat: 'dinners', amount: 200, status: 'topay', money: true, optional: true })
  add('cost:fuel', { label: 'Fuel', cat: 'fuel', amount: null, status: 'tbc' })
  add('pack:alex', { name: 'Alex', order: 0, items: [{ id: 'helmet', t: 'Helmet' }, { id: 'gloves', t: 'Gloves' }] })
  add('pack:mum', { name: 'Mum', order: 1, items: [{ id: 'mittens', t: 'Warm mittens' }] })
  return d
}
