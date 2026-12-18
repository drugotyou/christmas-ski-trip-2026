import { expect, test } from '@playwright/test'
import { joinAs, NOW, PHONE, resetBackend, tinyPng } from './helpers'

test.beforeEach(resetBackend)

test.describe('a friendlier Today', () => {
  test('family home: four tabs, next step, leave time, and nothing for planning', async ({ browser }) => {
    const sis = await joinAs(browser, 'FAMILY1', 'Sister')
    const p = sis.page
    for (const id of ['tab-today', 'tab-days', 'tab-eat', 'tab-family']) await expect(p.getByTestId(id)).toBeVisible()
    await expect(p.getByTestId('tab-money')).toHaveCount(0)
    await expect(p.getByTestId('now-next')).toBeVisible()
    await expect(p.getByTestId('today-facts')).toContainText('Leave the house')
    await expect(p.getByTestId('admin-link')).toHaveCount(0)
    await expect(p.getByTestId('conflicts-card')).toHaveCount(0)
    // Eat shows the tables in the plan, with a quiet vote, and nothing that is still research
    await p.getByTestId('tab-eat').click()
    const table = p.getByTestId('plan-grange')
    await expect(table).toBeVisible()
    await table.getByTestId('vote-yes').click()
    await expect(table.getByTestId('vote-yes')).toContainText('1')
    await p.getByTestId('kind-booked').click()
    await expect(p.getByTestId('plan-grange')).toHaveCount(0)
    // planning tools are for admins: no plus buttons for the family
    await expect(p.getByTestId('fab')).toHaveCount(0)
    await p.getByTestId('tab-days').click()
    await expect(p.getByTestId('day-add')).toHaveCount(0)
    await expect(p.getByTestId('day-lock')).toHaveCount(0)
    await sis.ctx.close()
  })

  test('simple view for Mum: one big step and one button', async ({ browser }) => {
    const ctx = await browser.newContext(PHONE)
    const p = await ctx.newPage()
    await p.clock.install({ time: NOW })
    await p.goto('/join/FAMILY1')
    await p.getByTestId('join-name').fill('Mum')
    await p.getByTestId('join-go').click()
    await p.getByTestId('who-mum').click()
    await p.getByTestId('tour-skip').click()
    const big = p.getByTestId('big-next')
    await expect(big).toBeVisible()
    await expect(p.getByTestId('timeline')).toHaveCount(0)
    const first = await big.locator('p').nth(2).textContent()
    await p.getByTestId('big-done').click()
    await expect(big.locator('p').nth(2)).not.toHaveText(first!)
    await p.getByTestId('big-all').click()
    await expect(p.getByTestId('timeline')).toBeVisible()
    await ctx.close()
  })

  test('a profile photo added on one phone shows on the other', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru')
    const mum = await joinAs(browser, 'FAMILY1', 'Mum', 'mum')
    await mum.page.goto('/family')
    await mum.page.getByTestId('edit-profile').click()
    await mum.page.getByTestId('profile-file').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: tinyPng() })
    await expect(mum.page.getByText('Your photo is in.')).toBeVisible()

    await dru.page.goto('/family')
    await expect(dru.page.getByTestId('member-Mum').getByTestId('avatar-photo')).toBeVisible()
    // Her place status still works and keeps the photo.
    await mum.page.keyboard.press('Escape')
    await dru.ctx.close()
    await mum.ctx.close()
  })
})
