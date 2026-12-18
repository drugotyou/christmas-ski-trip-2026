import { expect, test } from '@playwright/test'
import { block, closeSheet, DAY1, joinAs, resetBackend, tab, timeOf } from './helpers'

test.beforeEach(resetBackend)

test.describe('time slide', () => {
  test('moving one block slides everything after it, warns about the lesson and fixes it in one tap', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const mum = await joinAs(browser, 'FAMILY1', 'Mum', 'mum')
    const p = dru.page
    await expect(timeOf(p, 'a-drive')).toHaveText('08:45')
    await block(p, 'a-drive').click()
    await p.getByRole('button', { name: '+15 min' }).click()
    await closeSheet(p)
    await expect(timeOf(p, 'a-wake')).toHaveText('07:30')
    await expect(timeOf(p, 'a-bfast')).toHaveText('08:00')
    await expect(timeOf(p, 'a-drive')).toHaveText('09:00')
    await expect(timeOf(p, 'a-ski')).toHaveText('09:30')
    await expect(timeOf(p, 'a-lesson')).toHaveText('12:15')
    await expect(timeOf(p, 'a-dinner')).toHaveText('19:45')
    await expect(timeOf(p, 'a-sleep')).toHaveText('22:45')

    // Pinned lesson, lunch and dinner have drifted: three warnings, each with a fix.
    const card = p.getByTestId('conflicts-card')
    await expect(card).toContainText('3 things do not add up')
    await expect(card).toContainText('Lesson is set for 12:00. The plan now says 12:15.')
    await card.getByRole('button', { name: 'Keep 12:00' }).click()
    await expect(timeOf(p, 'a-lesson')).toHaveText('12:00')
    await expect(timeOf(p, 'a-lunch')).toHaveText('13:00')
    await expect(timeOf(p, 'a-dinner')).toHaveText('19:30')
    await expect(timeOf(p, 'a-drive')).toHaveText('09:00')
    // The morning ski now runs into lunch: one warning left, fixed by ending the ski on time.
    await expect(p.getByTestId('conflicts-card')).toContainText('One thing does not add up')
    await expect(p.getByTestId('conflicts-card')).toContainText('"Morning ski" runs 15 min into "Lunch: Chalet du Lac, Pineville".')
    await p.getByTestId('conflicts-card').getByRole('button', { name: 'End "Morning ski" at 13:00' }).click()
    await expect(p.getByTestId('conflicts-card')).toHaveCount(0)

    // The other phone follows.
    await expect(timeOf(mum.page, 'a-drive')).toHaveText('09:00')
    await expect(timeOf(mum.page, 'a-lesson')).toHaveText('12:00')
    await mum.ctx.close()
    await dru.ctx.close()
  })

  test('dragging the time handle moves the block and its followers in five minute steps', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const p = dru.page
    await tab(p, 'days')
    const day = p.locator(`section[data-date="${DAY1}"]`)
    const grip = day.getByRole('slider', { name: 'Drag to change the time of Breakfast at home' })
    await grip.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const box = (await grip.boundingBox())!
    const x = box.x + box.width / 2, y = box.y + box.height / 2
    await p.mouse.move(x, y)
    await p.mouse.down()
    for (let i = 1; i <= 12; i++) await p.mouse.move(x, y + i * 5)
    await expect(day.getByTestId('time-a-bfast')).toHaveText('08:30')
    await expect(day.getByTestId('time-a-drive')).toHaveText('09:15')
    await p.mouse.up()
    await expect(day.getByTestId('time-a-bfast')).toHaveText('08:30')
    await expect(day.getByTestId('time-a-drive')).toHaveText('09:15')
    await expect(day.getByTestId('time-a-dog')).toHaveText('07:45')
    await expect(day.getByTestId('conflicts-card')).toBeVisible()
    // Keyboard works too.
    await grip.focus()
    await p.keyboard.press('ArrowUp')
    await expect(day.getByTestId('time-a-bfast')).toHaveText('08:25')
    await dru.ctx.close()
  })

  test('length, lock, duplicate, add and delete', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const p = dru.page
    await block(p, 'a-bfast').click()
    await p.getByRole('button', { name: '5 minutes longer' }).click()
    await p.getByRole('button', { name: '5 minutes longer' }).click()
    await closeSheet(p)
    await expect(timeOf(p, 'a-drive')).toHaveText('08:55')

    await block(p, 'a-home').click()
    await p.getByRole('button', { name: 'Duplicate' }).click()
    await expect(p.getByTestId('timeline').locator('.block-title', { hasText: 'Drive home' })).toHaveCount(2)

    await p.getByTestId('today-add').click()
    await p.getByTestId('add-title').fill('Hot chocolate in the village')
    await p.getByTestId('add-time').fill('16:45')
    await p.getByTestId('add-save').click()
    const added = p.getByTestId('timeline').locator('.block-title', { hasText: 'Hot chocolate in the village' })
    await expect(added).toBeVisible()
    await added.click()
    await p.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(added).toHaveCount(0)
    await p.getByRole('button', { name: 'Undo' }).click()
    await expect(added).toBeVisible()

    // Locking a day switches editing off for everyone.
    await tab(p, 'days')
    const day = p.locator(`section[data-date="${DAY1}"]`)
    await day.getByTestId('day-lock').click()
    await expect(day.getByText('Locked').first()).toBeVisible()
    await expect(day.getByRole('slider')).toHaveCount(0)
    await day.getByTestId('block-a-bfast').click()
    await expect(p.getByText('This day is locked')).toBeVisible()
    await expect(p.getByTestId('edit-panel')).toHaveCount(0)
    await dru.ctx.close()
  })

  test('the last lift is typed in by the family and the plan is checked against it', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const p = dru.page
    await p.getByTestId('lastlift-edit').click()
    await p.getByTestId('lastlift-input').fill('16:00')
    await p.getByTestId('lastlift-save').click()
    await expect(p.getByTestId('lastlift-value')).toHaveText('16:00')
    await expect(p.getByTestId('conflicts-card')).toContainText('after the last lift at 16:00')
    await p.getByTestId('conflicts-card').getByRole('button', { name: 'End at 16:00' }).click()
    await expect(p.getByTestId('conflicts-card')).toHaveCount(0)
    await dru.ctx.close()
  })

  test('family cannot move times: they suggest, the family votes, Dru approves', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const kit = await joinAs(browser, 'FAMILY1', 'Brother', 'kit')
    const k = kit.page
    await expect(k.getByRole('slider')).toHaveCount(0)
    await block(k, 'a-bfast').click()
    await expect(k.getByText('Only Dru changes times')).toBeVisible()
    await expect(k.getByTestId('edit-panel')).toHaveCount(0)
    await closeSheet(k)

    await tab(k, 'do')
    await k.getByTestId('act-pool').click()
    await k.getByTestId('daychip-2026-12-20').click()
    await k.getByTestId('act-time').fill('17:00')
    await expect(k.getByTestId('act-add')).toHaveText('Send to Dru')
    await k.getByTestId('act-add').click()

    const s = dru.page.getByTestId('suggestion').first()
    await expect(s).toContainText('Pool and sauna on Sun 20 Dec at 17:00')
    await expect(s).toContainText('Brother')
    await s.getByTestId('vote-up').click()
    await tab(k, 'today')
    await expect(k.getByTestId('suggestion').first().getByTestId('vote-up')).toContainText('1')
    await s.getByTestId('sugg-apply').click()
    await expect(dru.page.getByTestId('timeline').locator('.block-title', { hasText: 'Pool and sauna, Pineville' })).toBeVisible()
    await expect(k.getByTestId('timeline').locator('.block-title', { hasText: 'Pool and sauna, Pineville' })).toBeVisible()
    await expect(k.getByTestId('suggestion')).toHaveCount(0)
    await kit.ctx.close()
    await dru.ctx.close()
  })
})

test.describe('restaurants', () => {
  test('filters narrow the list and choosing a restaurant updates the timeline travel time', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const p = dru.page
    await expect(block(p, 'a-dinner')).toContainText('Dinner: La Grange, Pineville')
    await expect(p.getByTestId('timeline')).toContainText('10 min drive. Leave by 19:20')

    await tab(p, 'eat')
    await expect(p.getByTestId('rest-count')).toHaveText('4 of 4 places')
    await p.getByRole('button', { name: 'Dog allowed' }).click()
    await expect(p.getByTestId('rest-count')).toHaveText('2 of 4 places')
    await p.getByRole('button', { name: 'Quiet' }).click()
    await expect(p.getByTestId('rest-count')).toHaveText('2 of 4 places')
    await p.getByRole('button', { name: 'Fondue' }).click()
    await expect(p.getByTestId('rest-count')).toHaveText('1 of 4 places')
    await p.getByRole('button', { name: 'Clear filters' }).click()
    await p.getByRole('button', { name: 'Free cancellation' }).click()
    await expect(p.getByText('No restaurant publishes free cancellation')).toBeVisible()
    await p.getByRole('button', { name: 'Clear filters' }).click()

    await p.getByTestId('rest-lodge').click()
    const sheet = p.getByRole('dialog')
    await expect(sheet).toContainText('Dogs welcome per the listing')
    await sheet.getByTestId('vote-up').click()
    await sheet.getByTestId('daychip-2026-12-20').click()
    await sheet.getByRole('tab', { name: 'Dinner' }).click()
    await expect(sheet).toContainText('Replaces: Dinner: La Grange, Pineville at 19:30. Drive: 35 minutes each way.')
    await sheet.getByTestId('rest-choose').click()

    const day = p.locator(`section[data-date="${DAY1}"]`)
    await expect(day.getByTestId('block-a-dinner')).toContainText('Dinner: The Old Lodge, Pineville')
    await expect(day.getByTestId('time-a-dinner')).toHaveText('19:30')
    await expect(day.getByTestId('timeline')).toContainText('35 min drive. Leave by 18:55')
    await expect(day.getByTestId('move-total')).toContainText('1 h 50 on the move')

    // The booking tracker follows the plan.
    await p.goto('/book')
    await expect(p.getByTestId('book-dinner-20')).toContainText('Dinner Sun 20: The Old Lodge')
    await expect(p.getByTestId('book-dinner-20')).toContainText('To book')
    await dru.ctx.close()
  })

  test('rankings open the same sheet, and a booking can be marked confirmed from the restaurant', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const p = dru.page
    await tab(p, 'eat')
    await p.getByRole('tab', { name: 'Best of' }).click()
    await expect(p.getByTestId('rank-card').first()).toBeVisible()
    await p.getByRole('tab', { name: 'Restaurants' }).click()
    await p.getByTestId('rest-grange').click()
    const sheet = p.getByRole('dialog')
    await sheet.getByTestId('rest-task').click()
    await p.getByRole('dialog').getByTestId('status-confirmed').click()
    await closeSheet(p)
    await closeSheet(p)
    await expect(p.getByTestId('rest-grange').getByTestId('status-tag')).toHaveText('Confirmed')
    await dru.ctx.close()
  })
})

test.describe('activities', () => {
  test('warnings show before adding, and the activity lands on the timeline', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const p = dru.page
    await tab(p, 'do')
    await expect(p.getByTestId('act-count')).toHaveText('4 of 4 ideas')
    await p.getByRole('button', { name: 'Fine for brother' }).click()
    await expect(p.getByTestId('act-count')).toHaveText('3 of 4 ideas')
    await p.getByRole('button', { name: 'Aston can come' }).click()
    await expect(p.getByTestId('act-count')).toHaveText('0 of 4 ideas')
    await p.getByRole('button', { name: 'Clear filters' }).click()

    await p.getByTestId('act-club').click()
    await expect(p.getByTestId('act-warnings')).toContainText('Adults only: not for brother')
    await closeSheet(p)

    await p.getByTestId('act-dogs').click()
    await expect(p.getByTestId('act-warnings')).toContainText('Rex cannot come')
    await p.getByTestId('daychip-2026-12-21').click()
    await p.getByTestId('act-time').fill('15:15')
    await p.getByTestId('act-add').click()
    const day2 = p.locator('section[data-date="2026-12-21"]')
    await expect(day2.getByTestId('timeline')).toContainText('Dog sledding, Pineville')
    await expect(day2.getByTestId('timeline')).toContainText('15:15')
    await p.getByRole('button', { name: 'Undo' }).click()
    await expect(day2.getByTestId('timeline')).not.toContainText('Dog sledding, Pineville')

    await tab(p, 'do')
    await p.getByRole('tab', { name: 'Après guide' }).click()
    await expect(p.getByTestId('apres-rank').first()).toContainText('Best party')
    await expect(p.getByText('Sober driver always.')).toBeVisible()
    await dru.ctx.close()
  })
})
