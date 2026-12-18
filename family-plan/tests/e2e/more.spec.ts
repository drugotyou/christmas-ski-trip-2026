import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { block, DAY1, joinAs, resetBackend, tab, timeOf } from './helpers'

test.beforeEach(resetBackend)

test.describe('money and bookings', () => {
  test('budget keeps waiting money apart, the switch moves it, and the family sees it', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const mum = await joinAs(browser, 'FAMILY1', 'Mum', 'mum')
    const p = dru.page
    await tab(p, 'money')
    await expect(p.getByTestId('total-paid')).toHaveText('€1,000')
    await expect(p.getByTestId('total-topay')).toHaveText('€600')
    await expect(p.getByTestId('total-waiting')).toHaveText('€200')
    await tab(mum.page, 'money')
    await expect(mum.page.getByTestId('money-landed')).toContainText('Waiting for the money to land')
    await expect(mum.page.getByRole('switch')).toHaveCount(0)

    await p.getByRole('switch', { name: /The money has landed/ }).click()
    await expect(p.getByTestId('total-waiting')).toHaveText('€0')
    await expect(p.getByTestId('total-topay')).toHaveText('€800')
    await expect(mum.page.getByTestId('money-landed')).toContainText('The money has landed')

    await p.getByTestId('cost-fuel').click()
    await p.getByTestId('cost-amount').fill('86,50')
    await p.getByRole('dialog').getByRole('button', { name: 'To pay', exact: true }).click()
    await p.getByTestId('cost-save').click()
    await expect(p.getByTestId('total-topay')).toHaveText('€886.50')
    await expect(mum.page.getByTestId('total-topay')).toHaveText('€886.50')
    await mum.ctx.close()
    await dru.ctx.close()
  })

  test('split costs: who paid, who owes, settle up', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const mum = await joinAs(browser, 'FAMILY1', 'Mum', 'mum')
    const m = mum.page
    await tab(m, 'money')
    await m.getByRole('tab', { name: 'Split' }).click()
    await m.getByTestId('exp-add').click()
    await m.getByTestId('exp-label').fill('Supermarket')
    await m.getByTestId('exp-amount').fill('90')
    await expect(m.getByRole('dialog')).toContainText('€22.50 each')
    await m.getByTestId('exp-save').click()
    await expect(m.getByTestId('transfer')).toHaveCount(3)
    await expect(m.getByTestId('transfers')).toContainText('Alex pays Mum')
    await expect(m.getByTestId('transfers')).toContainText('€22.50')

    await tab(dru.page, 'money')
    await dru.page.getByRole('tab', { name: 'Split' }).click()
    await expect(dru.page.getByTestId('expense')).toContainText('Supermarket')
    await expect(dru.page.getByTestId('expense')).toContainText('Added by Mum')
    await mum.ctx.close()
    await dru.ctx.close()
  })

  test('booking tracker: filters, status, who is responsible, how to book', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const p = dru.page
    await p.goto('/book')
    await expect(p.getByTestId('count-todo')).toHaveText('2')
    await p.getByTestId('book-passes').click()
    await p.getByTestId('who-sam').click()
    await p.getByRole('dialog').getByTestId('status-paid').click()
    await p.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
    await expect(p.getByTestId('count-todo')).toHaveText('1')
    await expect(p.getByTestId('count-done')).toHaveText('1')
    await expect(p.getByTestId('book-passes')).toHaveCount(0)
    await p.getByRole('tablist', { name: 'Show' }).getByRole('button', { name: 'Everything' }).click()
    await expect(p.getByTestId('book-passes')).toContainText('Paid')
    await expect(p.getByTestId('book-passes')).toContainText('Sam')
    await p.getByRole('tablist', { name: 'Show' }).getByRole('button', { name: 'Restaurants' }).click()
    await expect(p.getByTestId('book-passes')).toHaveCount(0)
    await expect(p.getByTestId('book-dinner-1')).toContainText('Friend can book')
    await p.getByTestId('how-restaurants').click()
    await expect(p.getByRole('dialog')).toContainText('Bonjour.')
    await dru.ctx.close()
  })
})

test.describe('advisor', () => {
  test('daily card, a one tap replan with undo, the cut list and the concierge', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const p = dru.page
    await p.getByTestId('advisor-card').click()
    await expect(p.getByTestId('advisor')).toContainText('It is not a live AI')
    await expect(p.getByTestId('advice-line').first()).toContainText('Leave the chalet at 08:45')
    await expect(p.getByTestId('advice')).toContainText('Sober driver')

    await p.getByRole('tab', { name: 'Replan' }).click()
    await p.getByTestId('replan-brother-tired').click()
    await expect(p.getByTestId('proposal')).toContainText('Après comes off: Après: The Marmot terrace.')
    await expect(p.getByTestId('proposal-changes')).toContainText('Drive home: 17:30 moves to 16:30')
    await p.getByTestId('proposal-apply').click()
    const day = p.locator(`section[data-date="${DAY1}"]`)
    await expect(day.getByTestId('block-a-apres')).toHaveCount(0)
    await expect(day.getByTestId('time-a-home')).toHaveText('16:30')
    await expect(day.getByTestId('time-a-dinner')).toHaveText('19:30')
    await p.getByRole('button', { name: 'Undo' }).click()
    await expect(day.getByTestId('block-a-apres')).toBeVisible()
    await expect(day.getByTestId('time-a-home')).toHaveText('17:30')

    await p.goto('/advisor?tab=cuts')
    await expect(p.getByTestId('cuts')).toContainText('The money has not landed')
    const cut = p.getByTestId('cut-item').filter({ hasText: 'Dinner day 1' })
    await expect(cut).toContainText('Swap to Chalet du Lac')
    await cut.getByTestId('cut-swap').click()
    await expect(p.getByText('Dinner on Sun 20 Dec is now Chalet du Lac.')).toBeVisible()
    await tab(p, 'days')
    await expect(p.locator(`section[data-date="${DAY1}"]`).getByTestId('block-a-dinner')).toContainText('Dinner: Chalet du Lac, Pineville')
    await expect(p.locator(`section[data-date="${DAY1}"]`).getByTestId('timeline')).toContainText('15 min drive. Leave by 19:15')

    await p.goto('/advisor?tab=ask')
    await p.getByRole('button', { name: 'Fondue tonight' }).click()
    await expect(p.getByTestId('answer').first()).toContainText('La Grange')
    await expect(p.getByTestId('answer').first().getByRole('link', { name: /Demo source/ })).toHaveAttribute('href', 'https://example.com/demo')
    await p.getByTestId('ask-input').fill('zzzz')
    await p.getByTestId('ask-go').click()
    await expect(p.getByText('Nothing in the research on that')).toBeVisible()
    await dru.ctx.close()
  })

  test('family sends a replan for approval and Dru approves the day', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const mum = await joinAs(browser, 'FAMILY1', 'Mum', 'mum')
    const m = mum.page
    await m.goto('/advisor?tab=replan')
    await m.getByTestId('replan-mum-tired').click()
    await expect(m.getByTestId('proposal')).toContainText('The 12:00 lesson comes off')
    await expect(m.getByTestId('proposal-apply')).toHaveText('Send to Dru for approval')
    await m.getByTestId('proposal-apply').click()
    const s = dru.page.getByTestId('suggestion').first()
    await expect(s).toContainText('Mum is tired: Sun 20 Dec')
    await s.getByTestId('sugg-apply').click()
    await expect(dru.page.getByTestId('timeline')).toContainText('Mum: slow morning')
    await dru.page.getByTestId('approve').click()
    await m.goto('/')
    await expect(m.getByText('Approved by Dru').first()).toBeVisible()
    await expect(m.getByTestId('timeline')).toContainText('Mum: slow morning')
    await mum.ctx.close()
    await dru.ctx.close()
  })
})

test.describe('guides and lists', () => {
  test('move totals follow the timeline, dress shows the day, packing ticks are shared', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const mum = await joinAs(browser, 'FAMILY1', 'Mum', 'mum')
    const p = dru.page
    await p.getByTestId('move-card').click()
    await expect(p.getByTestId('move-day')).toContainText('About 1 h on the move, 4 legs')
    await p.getByTestId('guide-move-pineville').locator('summary').click()
    await expect(p.getByTestId('guide-move-pineville')).toContainText('Main car park, first hour free.')

    await p.goto(`/dress?day=${DAY1}`)
    await expect(p.getByTestId('dress-ski')).toContainText('Three layers.')

    await mum.page.goto('/packing')
    await expect(mum.page.getByTestId('pack-count')).toHaveText('0 of 1 packed')
    await mum.page.getByTestId('pack-mittens').click()
    await expect(mum.page.getByTestId('pack-count')).toHaveText('1 of 1 packed')
    await p.goto('/packing')
    await p.getByRole('button', { name: /Mum 1\/1/ }).click()
    await expect(p.getByTestId('pack-mittens')).toHaveAttribute('aria-checked', 'true')

    // Ski plan checklist on the day page.
    await p.goto(`/days/${DAY1}`)
    const day = p.locator(`section[data-date="${DAY1}"]`)
    await expect(day.getByTestId('ski-plan')).toContainText('12:00 at the snow front')
    await day.getByTestId('check-passes').click()
    await expect(day.getByTestId('check-passes')).toHaveAttribute('aria-checked', 'true')
    await mum.ctx.close()
    await dru.ctx.close()
  })

  test('swiping between days keeps the address and the chips in step', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const p = dru.page
    await tab(p, 'days')
    await expect(p.getByTestId('daychip-2026-12-20')).toHaveAttribute('aria-selected', 'true')
    await p.getByTestId('daychip-2026-12-21').click()
    await expect(p.getByTestId('daychip-2026-12-21')).toHaveAttribute('aria-selected', 'true')
    await expect(p).toHaveURL(/\/days\/2026-12-21$/)
    await expect(p.locator('section[data-date="2026-12-21"]').getByRole('heading', { name: 'The far valley.' })).toBeInViewport()
    const pager = p.getByTestId('day-pager')
    await expect.poll(() => pager.evaluate((el) => el.scrollLeft)).toBe(390)
    await p.waitForTimeout(300)
    // A finger swipe back ends with the pager at the first day.
    await pager.evaluate((el) => el.scrollTo({ left: 0 }))
    await expect(p.getByTestId('daychip-2026-12-20')).toHaveAttribute('aria-selected', 'true')
    await expect(p).toHaveURL(/\/days\/2026-12-20$/)
    await dru.ctx.close()
  })
})

test.describe('exports, looks and reset', () => {
  test('WhatsApp text, calendar file and PDF', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const p = dru.page
    await p.getByTestId('today-share').click()
    await expect(p.getByTestId('share-preview')).toContainText('*Sunday 20 December*')
    await expect(p.getByTestId('share-preview')).toContainText('13:00  Lunch: Chalet du Lac, Pineville (Skiers)')
    expect(await p.getByTestId('share-whatsapp').getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\?text=\*Sunday%2020%20December\*%0A/)

    const [ics] = await Promise.all([p.waitForEvent('download'), p.getByTestId('share-ics').click()])
    expect(ics.suggestedFilename()).toBe(`plan-${DAY1}.ics`)
    const cal = readFileSync(await ics.path(), 'utf8')
    expect(cal).toContain('BEGIN:VCALENDAR')
    expect(cal).toContain('SUMMARY:Mum private lesson')
    expect(cal).toContain('BEGIN:VALARM')

    const [pdf] = await Promise.all([p.waitForEvent('download'), p.getByTestId('share-pdf').click()])
    expect(pdf.suggestedFilename()).toBe(`plan-${DAY1}.pdf`)
    expect(readFileSync(await pdf.path()).subarray(0, 5).toString()).toBe('%PDF-')
    await dru.ctx.close()
  })

  test('evening and sun looks, reminders list, and reset to the loaded plan', async ({ browser }) => {
    const dru = await joinAs(browser, 'ADMIN1', 'Dru', 'alex')
    const p = dru.page
    await p.getByTestId('fab').click()
    await p.getByRole('tab', { name: 'Sun' }).click()
    await expect(p.locator('html')).toHaveAttribute('data-theme', 'sun')
    await p.getByRole('tab', { name: 'Evening' }).click()
    await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark')
    await p.getByRole('tab', { name: 'Snow' }).click()
    await expect(p.locator('html')).not.toHaveAttribute('data-theme', /.+/)
    await p.getByRole('dialog').getByRole('button', { name: 'Close' }).click()

    await block(p, 'a-drive').click()
    await p.getByRole('button', { name: '+30 min' }).click()
    await p.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
    await expect(timeOf(p, 'a-drive')).toHaveText('09:15')

    await p.goto('/settings')
    await p.getByText('Reminders for the next day').click()
    await expect(p.getByTestId('reminder-list')).toContainText('Leave the house in 10 minutes')
    await expect(p.getByTestId('reminder-list')).toContainText('09:05')
    await p.getByTestId('reset-plan').click()
    await p.getByTestId('reset-confirm').click()
    await expect(p.getByText(/Plan reset/)).toBeVisible()
    await p.goto('/')
    await expect(timeOf(p, 'a-drive')).toHaveText('08:45')
    await dru.ctx.close()
  })
})
