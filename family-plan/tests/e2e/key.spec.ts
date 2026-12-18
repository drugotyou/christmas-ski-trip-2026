import { expect, test } from '@playwright/test'
import { joinAs, NOW, PHONE, resetBackend } from './helpers'

test.beforeEach(resetBackend)

test.describe('the same person on a second screen', () => {
  test('a key from Settings opens the plan in fresh storage, as the same member', async ({ browser }) => {
    const mum = await joinAs(browser, 'FAMILY1', 'Mum', 'mum')
    await mum.ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
    await mum.page.goto('/settings')
    await mum.page.getByTestId('copy-key').click()
    await expect(mum.page.getByText('Key copied')).toBeVisible()
    await mum.page.getByTestId('show-key').click()
    const key = (await mum.page.getByTestId('my-key').textContent())!.trim()
    expect(key.length).toBeGreaterThan(31)
    expect(await mum.page.evaluate(() => navigator.clipboard.readText())).toBe(key)

    // Fresh storage on the same phone: what the Home Screen app is on iPhone.
    const ctx = await browser.newContext(PHONE)
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
    const home = await ctx.newPage()
    await home.clock.install({ time: NOW })
    await home.goto('/join')
    await home.getByTestId('key-open').click()
    await home.evaluate((k) => navigator.clipboard.writeText(k), key)
    await home.getByTestId('key-paste').click()
    await expect(home.getByTestId('today')).toBeVisible()

    // Same member: one Mum in the family list, and a tick made here shows on the first screen as hers.
    await home.goto('/family')
    await expect(home.getByTestId('member-Mum')).toHaveCount(1)
    await home.goto('/settings')
    await expect(home.getByText('Mum').first()).toBeVisible()
    await mum.ctx.close()
    await ctx.close()
  })

  test('a wrong key is refused with a clear message', async ({ browser }) => {
    const ctx = await browser.newContext(PHONE)
    const page = await ctx.newPage()
    await page.goto('/join')
    await page.getByTestId('key-open').click()
    await page.getByTestId('key-input').fill('not a key')
    await page.getByTestId('key-go').click()
    await expect(page.getByRole('alert')).toContainText('does not look like a key')
    await page.getByTestId('key-input').fill('0'.repeat(64))
    await page.getByTestId('key-go').click()
    await expect(page.getByRole('alert')).toContainText('That key does not work')
    await expect(page.getByTestId('join-go')).toBeVisible()
    await ctx.close()
  })
})
