import type { Cost, Expense } from '../sync/types'

export const eur = (n: number, digits = n % 1 ? 2 : 0) =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: 2 }).format(n)

export interface BudgetTotals { paid: number; toPay: number; waiting: number; tbc: number; unknown: number; optional: number }

/**
 * Adds up what is known. Paid is paid. To pay is a confirmed figure still owed.
 * Waiting depends on the money landing. To confirm has a figure nobody has confirmed yet.
 * Lines without any figure are counted, never guessed.
 */
export function budgetTotals(costs: Cost[], moneyLanded: boolean): BudgetTotals {
  const t: BudgetTotals = { paid: 0, toPay: 0, waiting: 0, tbc: 0, unknown: 0, optional: 0 }
  for (const c of costs) {
    const amount = c.amount ?? null
    if (amount == null) { t.unknown++; continue }
    if (c.status === 'paid') t.paid += amount
    else if (c.money && !moneyLanded) t.waiting += amount
    else if (c.status === 'tbc') t.tbc += amount
    else t.toPay += amount
    if (c.optional) t.optional += amount
  }
  return t
}

export interface Transfer { from: string; to: string; amount: number }

/** Who owes whom, with as few payments as possible. */
export function settleUp(expenses: Expense[]): { balance: Record<string, number>; transfers: Transfer[] } {
  const bal: Record<string, number> = {}
  for (const e of expenses) {
    if (!e.amount || !e.split?.length) continue
    const share = e.amount / e.split.length
    bal[e.paidBy] = (bal[e.paidBy] ?? 0) + e.amount
    for (const p of e.split) bal[p] = (bal[p] ?? 0) - share
  }
  const round = (n: number) => Math.round(n * 100) / 100
  const debt = Object.entries(bal).filter(([, v]) => v < -0.005).map(([k, v]) => ({ k, v: -v })).sort((a, b) => b.v - a.v)
  const cred = Object.entries(bal).filter(([, v]) => v > 0.005).map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v)
  const transfers: Transfer[] = []
  let i = 0, j = 0
  while (i < debt.length && j < cred.length) {
    const amt = Math.min(debt[i].v, cred[j].v)
    if (amt > 0.005) transfers.push({ from: debt[i].k, to: cred[j].k, amount: round(amt) })
    debt[i].v -= amt
    cred[j].v -= amt
    if (debt[i].v < 0.005) i++
    if (cred[j].v < 0.005) j++
  }
  for (const k in bal) bal[k] = round(bal[k])
  return { balance: bal, transfers }
}
