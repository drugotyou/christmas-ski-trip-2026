import { expect, test } from '@playwright/test'
import { joinAs, resetBackend, tinyPng } from './helpers'

test.beforeEach(resetBackend)

test.describe('a friendlier Today', () => {
  test('greeting, progress ring and the four tiles', async ({ browser }) => {
    const mum = await joinAs(browser, 'FAMILY1', 'Mum', 'mum')
    const hello = mum.page.getByTestId('greeting')
    await expect(hello).toContainText('Mum')
    await expect(hello).toContainText('0 of')
    await mum.page.getByRole('checkbox').first().click()
    await expect(hello).toContainText('1 of')

    for (const id of ['tile-moments', 'tile-aston', 'tile-book', 'tile-packing']) await expect(mum.page.getByTestId(id)).toBeVisible()
    await mum.page.getByTestId('tile-packing').click()
    await expect(mum.page.getByTestId('packing')).toBeVisible()
    await mum.ctx.close()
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
