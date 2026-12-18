import { expect, test } from '@playwright/test'
import { block, joinAs, PHONE, resetBackend, tab, NOW } from './helpers'

test.beforeEach(resetBackend)

test.describe('invite and join', () => {
  test('a family member joins from the link in a few taps', async ({ browser }) => {
    const ctx = await browser.newContext(PHONE)
    const page = await ctx.newPage()
    await page.clock.install({ time: NOW })
    await page.goto('/join/FAMILY1')
    await expect(page.getByRole('heading', { name: 'Join the ski week' })).toBeVisible()
    await expect(page.getByTestId('join-code')).toHaveValue('FAMILY1')
    await page.getByTestId('join-name').fill('Mum')
    await page.getByTestId('join-go').click()
    await expect(page.getByRole('heading', { name: 'Which one are you?' })).toBeVisible()
    await page.getByTestId('who-mum').click()
    await expect(page.getByRole('heading', { name: 'Tick as you go' })).toBeVisible()
    for (let i = 0; i < 3; i++) await page.getByTestId('tour-next').click()
    await expect(page.getByTestId('tour-next')).toHaveText('Open the plan')
    await page.getByTestId('tour-next').click()
    await expect(page.getByTestId('today')).toBeVisible()
    await expect(page.getByTestId('trip-when')).toHaveText('Day 1 of 2')
    await expect(page.getByRole('heading', { name: 'Easy runs and a first lesson.' })).toBeVisible()
    // The session survives a reload: no second join.
    await page.reload()
    await expect(page.getByTestId('today')).toBeVisible()
    await ctx.close()
  })

  test('a wrong code is refused with a plain message', async ({ browser }) => {
    const ctx = await browser.newContext(PHONE)
    const page = await ctx.newPage()
    await page.goto('/join/WRONG99')
    await page.getByTestId('join-name').fill('Stranger')
    await page.getByTestId('join-go').click()
    await expect(page.getByRole('alert')).toContainText('That code does not work any more')
    await expect(page.getByTestId('today')).toHaveCount(0)
    await ctx.close()
  })

  test('the admin shares the family link with a QR code, and the new person shows up', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    await tab(dru.page, 'family')
    await expect(dru.page.getByTestId('qr')).toBeVisible()
    await expect(dru.page.getByTestId('family-code')).toHaveText('FAMILY1')
    const url = await dru.page.getByTestId('family-url').innerText()
    expect(url).toMatch(/\/join\/FAMILY1$/)
    const sis = await joinAs(browser, 'FAMILY1', 'Sister', 'sam')
    await expect(dru.page.getByTestId('member-Sister')).toBeVisible()
    await expect(dru.page.getByTestId('member-Sister')).toContainText('online')
    await sis.ctx.close()
    await dru.ctx.close()
  })
})

test.describe('ticking', () => {
  test('tick shows who and when, undo takes it back, and the other phone sees it live', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const mum = await joinAs(browser, 'FAMILY1', 'Mum', 'mum')

    const b = block(dru.page, 'a-bfast')
    await b.scrollIntoViewIfNeeded()
    await b.getByRole('checkbox').click()
    await expect(b).toHaveAttribute('data-done', 'true')
    await expect(b).toContainText('Ticked by You at 10:00')
    await expect(block(mum.page, 'a-bfast')).toHaveAttribute('data-done', 'true')
    await expect(block(mum.page, 'a-bfast')).toContainText('Ticked by Dru')

    await dru.page.getByRole('button', { name: 'Undo' }).click()
    await expect(b).toHaveAttribute('data-done', 'false')
    await expect(block(mum.page, 'a-bfast')).toHaveAttribute('data-done', 'false')

    // Family can tick too, and the centre button ticks the next open step.
    await block(mum.page, 'a-dog').getByRole('checkbox').click()
    await expect(block(dru.page, 'a-dog')).toContainText('Ticked by Mum')
    await dru.page.getByTestId('fab').click()
    await expect(dru.page.getByTestId('tick-next')).toContainText('Morning ski')
    await dru.page.getByTestId('tick-next').click()
    await expect(block(dru.page, 'a-ski')).toHaveAttribute('data-done', 'true')
    await expect(block(mum.page, 'a-ski')).toHaveAttribute('data-done', 'true')

    await tab(dru.page, 'family')
    await expect(dru.page.getByText('Just ticked')).toBeVisible()
    await expect(dru.page.getByText('Dog walk')).toBeVisible()
    await mum.ctx.close()
    await dru.ctx.close()
  })

  test('ticks made with no signal are kept and sent when it returns', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const mum = await joinAs(browser, 'FAMILY1', 'Mum', 'mum')
    await mum.ctx.setOffline(true)
    await block(mum.page, 'a-wake').getByRole('checkbox').click()
    await expect(block(mum.page, 'a-wake')).toHaveAttribute('data-done', 'true')
    await expect(mum.page.getByTestId('sync-pill')).toContainText('Offline. 1 saved on this phone')
    await dru.page.waitForTimeout(1500)
    await expect(block(dru.page, 'a-wake')).toHaveAttribute('data-done', 'false')
    await mum.ctx.setOffline(false)
    await expect(mum.page.getByTestId('sync-pill')).toHaveCount(0)
    await expect(block(dru.page, 'a-wake')).toHaveAttribute('data-done', 'true')
    await mum.ctx.close()
    await dru.ctx.close()
  })
})
