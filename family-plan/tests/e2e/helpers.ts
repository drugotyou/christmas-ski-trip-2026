import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { crc32, deflateSync } from 'node:zlib'

export const API = 'http://127.0.0.1:8787'
export const DAY1 = '2026-12-20'
export const PHONE = {
  baseURL: 'http://127.0.0.1:5173', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, timezoneId: 'Europe/Paris', locale: 'en-GB', acceptDownloads: true,
}
/** Ten in the morning on the first day of the demo trip, French time. */
export const NOW = new Date('2026-12-20T10:00:00+01:00')

export async function resetBackend() {
  const res = await fetch(`${API}/__reset`, { method: 'POST' })
  expect(res.ok).toBe(true)
}

export interface User { ctx: BrowserContext; page: Page }

/** Opens a fresh phone, follows the invite link and goes through onboarding. */
export async function joinAs(browser: Browser, code: string, name: string, who?: string): Promise<User> {
  const ctx = await browser.newContext(PHONE)
  // Tests look at the full day. The simple one step view has its own test.
  await ctx.addInitScript(() => { if (!localStorage.getItem('bozel-simple')) localStorage.setItem('bozel-simple', '0') })
  const page = await ctx.newPage()
  await page.clock.install({ time: NOW })
  await page.goto(`/join/${code}`)
  await expect(page.getByTestId('join-code')).toHaveValue(code)
  await page.getByTestId('join-name').fill(name)
  await page.getByTestId('join-go').click()
  if (code.startsWith('FRIEND')) return { ctx, page }
  await page.getByTestId(who ? `who-${who}` : 'who-skip').click()
  await page.getByTestId('tour-skip').click()
  await expect(page.getByTestId('today')).toBeVisible()
  return { ctx, page }
}

export const block = (page: Page, id: string) => page.getByTestId(`block-${id}`).first()
export const timeOf = (page: Page, id: string) => page.getByTestId(`time-${id}`).first()
/** Opens a section. Money, the full restaurant list and the full activity list are no longer tabs, so those are opened by address. */
export const tab = (page: Page, name: string) => (name === 'money' ? page.goto('/money') : name === 'do' ? page.goto('/do') : name === 'eat' ? page.goto('/eat-all') : page.getByTestId(`tab-${name}`).click())
/** Close the open bottom sheet. */
export async function closeSheet(page: Page) {
  const d = page.getByRole('dialog')
  await expect(d).toHaveCount(1)
  await d.getByRole('button', { name: 'Close' }).click()
}

/** A small real PNG (a blue square), built here so the photo path runs for real. */
export function tinyPng(size = 24): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body) >>> 0)
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, 0).map((_, i) => [23, 99, 154][i % 3])])
  const raw = Buffer.concat(Array.from({ length: size }, () => row))
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
