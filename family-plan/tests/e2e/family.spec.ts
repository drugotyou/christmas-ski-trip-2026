import { expect, test } from '@playwright/test'
import { closeSheet, joinAs, resetBackend, tab, tinyPng } from './helpers'

test.beforeEach(resetBackend)

test.describe('family chat', () => {
  test('two phones chat live: messages, day channel, reaction, pin, photo, delete', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const sis = await joinAs(browser, 'FAMILY1', 'Sister', 'sam')
    const a = dru.page, b = sis.page
    await tab(a, 'family')
    await a.getByRole('tab', { name: 'Chat' }).click()
    await a.getByTestId('chat-input').fill('Lunch at one, everyone?')
    await a.getByTestId('chat-send').click()
    await expect(a.getByTestId('msg').first()).toHaveAttribute('data-mine', 'true')

    // Sister sees a badge on the Family tab before she opens the chat.
    await expect(b.getByLabel('1 new messages')).toBeVisible()
    await tab(b, 'family')
    await b.getByRole('tab', { name: 'Chat' }).click()
    const got = b.getByTestId('msg').first()
    await expect(got).toContainText('Lunch at one, everyone?')
    await expect(got).toContainText('Dru')
    await expect(got).toHaveAttribute('data-mine', 'false')

    // Reaction from Sister shows on Dru's phone.
    await got.getByRole('button', { name: /Message from Dru/ }).click()
    await b.getByTestId('react-btn').first().click()
    await expect(a.getByTestId('reaction').first()).toContainText('1')

    // Reply, then Dru pins it for everyone.
    await b.getByTestId('chat-input').fill('Yes. Table for three.')
    await b.getByTestId('chat-input').press('Enter')
    await expect(a.getByTestId('msg')).toHaveCount(2)
    await a.getByTestId('msg').nth(1).getByRole('button', { name: /Message from Sister/ }).click()
    await a.getByTestId('pin-btn').click()
    await expect(b.getByTestId('pinned')).toContainText('Yes. Table for three.')

    // Family cannot pin.
    await b.getByTestId('msg').first().getByRole('button', { name: /Message from Dru/ }).click()
    await expect(b.getByTestId('pin-btn')).toHaveCount(0)
    await closeSheet(b)

    // Each day has its own channel.
    await b.getByRole('button', { name: /Sun 20, today/ }).click()
    await expect(b.getByTestId('msg')).toHaveCount(0)
    await b.getByTestId('chat-input').fill('Who has the passes?')
    await b.getByTestId('chat-send').click()
    await a.getByRole('button', { name: /Sun 20, today 1/ }).click()
    await expect(a.getByTestId('msg').first()).toContainText('Who has the passes?')

    // A photo goes through.
    await a.getByTestId('chat-file').setInputFiles({ name: 'snow.png', mimeType: 'image/png', buffer: tinyPng() })
    await expect(a.getByTestId('msg').locator('img')).toBeVisible()
    await expect(b.getByTestId('msg').locator('img')).toBeVisible()

    // Deleting your own message removes it for everyone.
    await b.getByTestId('msg').first().getByRole('button', { name: /Message from You/ }).click()
    await b.getByRole('button', { name: 'Delete message' }).click()
    await expect(a.getByText('Who has the passes?')).toHaveCount(0)
    await sis.ctx.close()
    await dru.ctx.close()
  })

  test('presence, status, sober driver and profile', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const mum = await joinAs(browser, 'FAMILY1', 'Mum', 'mum')
    await tab(dru.page, 'family')
    await tab(mum.page, 'family')
    await expect(dru.page.getByTestId('member-Mum')).toContainText('online')
    // Status buttons and the sober driver are planning tools: admins only.
    await expect(mum.page.getByRole('button', { name: 'With Aston' })).toHaveCount(0)
    await expect(mum.page.getByTestId('driver-picker')).toHaveCount(0)
    await dru.page.getByRole('button', { name: 'With Aston' }).click()
    await expect(mum.page.getByTestId('member-Dru')).toContainText('With Aston')
    await dru.page.getByTestId('driver-sam').click()
    await expect(dru.page.getByTestId('driver-sam')).toHaveAttribute('aria-checked', 'true')

    await mum.page.getByTestId('edit-profile').click()
    await mum.page.getByTestId('profile-name').fill('Mamma')
    await mum.page.getByTestId('profile-save').click()
    await expect(dru.page.getByTestId('member-Mamma')).toBeVisible()

    // Closing the phone takes Mum offline for the others.
    await mum.ctx.close()
    await expect(dru.page.getByTestId('member-Mamma')).not.toContainText('online')
    await dru.ctx.close()
  })
})

test.describe('the booking friend', () => {
  test('sees only the restaurant tasks, and the status they set reaches the family', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const fr = await joinAs(browser, 'FRIEND1', 'Giulia')
    const f = fr.page
    await expect(f.getByRole('heading', { name: 'Booking brief' })).toBeVisible()
    await expect(f.getByText('Hello Giulia')).toBeVisible()
    await expect(f.getByTestId('task-dinner-1')).toContainText('Dinner day 1: La Grange')
    await expect(f.getByTestId('task-passes')).toHaveCount(0)
    await expect(f.getByTestId('tab-today')).toHaveCount(0)
    await expect(f.getByTestId('fab')).toHaveCount(0)

    // No way into the family screens, whatever address is typed.
    for (const path of ['/money', '/family?seg=chat', '/days', '/advisor']) {
      await f.goto(path)
      await expect(f.getByRole('heading', { name: 'Booking brief' })).toBeVisible()
      await expect(f.getByTestId('tab-today')).toHaveCount(0)
    }

    await f.getByTestId('task-dinner-1').click()
    const sheet = f.getByRole('dialog')
    await expect(sheet.getByRole('link', { name: '01 23 45 67 89' })).toHaveAttribute('href', 'tel:0123456789')
    await expect(sheet).toContainText('Bonjour, une table pour quatre.')
    await sheet.getByTestId('status-requested').click()
    await sheet.getByTestId('task-note').fill('Called, they ring back at five')
    await sheet.getByTestId('task-note').blur()
    await closeSheet(f)
    await expect(f.getByTestId('task-dinner-1').getByTestId('status-tag')).toHaveText('Requested')

    await dru.page.goto('/book')
    await expect(dru.page.getByTestId('book-dinner-1').getByTestId('status-tag')).toHaveText('Requested')
    await dru.page.getByTestId('book-dinner-1').click()
    await expect(dru.page.getByTestId('task-note')).toHaveValue('Called, they ring back at five')
    await dru.page.getByRole('dialog').getByTestId('status-confirmed').click()
    await expect(f.getByTestId('task-dinner-1').getByTestId('status-tag')).toHaveText('Confirmed')
    await fr.ctx.close()
    await dru.ctx.close()
  })

  test('the admin gets a separate friend link to share', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    await dru.page.goto('/eat-all?seg=brief')
    await dru.page.getByTestId('friend-make').click()
    await expect(dru.page.getByTestId('friend-url')).toContainText('/join/FRIEND1')
    await dru.ctx.close()
  })
})
