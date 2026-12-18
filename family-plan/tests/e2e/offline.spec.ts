import { expect, test } from '@playwright/test'
import { PHONE, resetBackend } from './helpers'

test.beforeEach(resetBackend)

// Runs against the built app, where the service worker is active.
const BUILT = { ...PHONE, baseURL: 'http://127.0.0.1:4173' }

test('installable, and opens with no signal after the first visit', async ({ browser }) => {
  const ctx = await browser.newContext(BUILT)
  const page = await ctx.newPage()
  await page.goto('/join/ADMIN1')
  const manifest = await (await page.request.get('/manifest.webmanifest')).json()
  expect(manifest.display).toBe('standalone')
  expect(manifest.icons.map((i: any) => i.sizes)).toContain('512x512')
  expect((await page.request.get(manifest.icons[0].src)).ok()).toBe(true)

  await page.getByTestId('join-name').fill('Dru')
  await page.getByTestId('join-go').click()
  await page.getByTestId('who-alex').click()
  await page.getByTestId('tour-skip').click()
  await expect(page.getByTestId('today')).toBeVisible()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await page.waitForFunction(async () => (await caches.keys()).some((k) => k.startsWith('bozel-')))

  // No signal: reload, deep link, tick. Everything still works from the phone.
  await ctx.setOffline(true)
  await page.reload()
  await expect(page.getByTestId('today')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Easy runs and a first lesson.' })).toBeVisible()
  await expect(page.locator('.photo-head img').first()).toHaveJSProperty('complete', true)
  expect(await page.locator('.photo-head img').first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await page.goto('/days/2026-12-21')
  await expect(page.locator('section[data-date="2026-12-21"]').getByRole('heading', { name: 'The far valley.' })).toBeVisible()
  await page.goto('/')
  await page.getByTestId('block-a-wake').getByRole('checkbox').click()
  await expect(page.getByTestId('sync-pill')).toContainText('Offline. 1 saved on this phone')
  await page.reload()
  await expect(page.getByTestId('block-a-wake')).toHaveAttribute('data-done', 'true')
  await expect(page.getByTestId('sync-pill')).toContainText('1 saved on this phone')

  // Signal returns: the queue empties and another phone sees the tick.
  await ctx.setOffline(false)
  await expect(page.getByTestId('sync-pill')).toHaveCount(0)
  const other = await browser.newContext(BUILT)
  const p2 = await other.newPage()
  await p2.goto('/join/FAMILY1')
  await p2.getByTestId('join-name').fill('Mum')
  await p2.getByTestId('join-go').click()
  await p2.getByTestId('who-skip').click()
  await p2.getByTestId('tour-skip').click()
  await expect(p2.getByTestId('block-a-wake')).toHaveAttribute('data-done', 'true')
  await other.close()
  await ctx.close()
})
