import { test, expect, type Page } from '@playwright/test'

const projectTab = (page: Page, name: string) =>
  page.locator(`button:has(> span:text-is(${JSON.stringify(name)}))`)

async function bootApp(page: Page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(projectTab(page, 'CodeCrucible')).toBeVisible({ timeout: 10_000 })
}

async function openUsagePanel(page: Page) {
  await page.getByRole('button', { name: 'Usage', exact: true }).click()
}

const section = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

test.describe('Usage panel', () => {
  test.beforeEach(async ({ page }) => {
    await bootApp(page)
    await openUsagePanel(page)
  })

  test('shows every plan limit, the models included, with its percentage and reset', async ({ page }) => {
    const limits = section(page, 'Limits')
    await expect(limits.getByRole('meter')).toHaveCount(5)
    await expect(limits.getByRole('meter', { name: 'Fable used' })).toHaveAttribute('aria-valuenow', '71')
    await expect(limits.getByRole('listitem').filter({ hasText: 'Session (5h)' })).toContainText(/Resets in 3h \d+m\s*34%/)
    await expect(limits.getByRole('listitem').filter({ hasText: 'Extra usage' })).toContainText('$12.40 of $50.00')
  })

  test('loads what sessions have already spent, without waiting for a turn', async ({ page }) => {
    const costs = section(page, 'Cost by session')
    await expect(costs.getByRole('button')).toHaveText([
      'fix-terminal-resize$6.13',
      'add-pr-review$2.47',
      'usage-tracking$0.82',
    ])
  })

  test('clicking a session in the cost list switches to it', async ({ page }) => {
    await section(page, 'Cost by session').getByRole('button', { name: /add-pr-review/ }).click()
    await expect(section(page, 'This session')).toContainText('$2.47')
    await expect(
      section(page, 'Cost by session').getByRole('button', { name: /add-pr-review/ })
    ).toHaveAttribute('aria-current', 'true')
  })

  test('totals the last seven days', async ({ page }) => {
    // Sums over mockUsageStats.dailyActivity.
    await expect(section(page, 'Last 7 days')).toContainText('383 messages · 25 sessions · 1,073 tool calls')
  })

  test('closes from its header and from the activity bar', async ({ page }) => {
    await page.getByRole('button', { name: 'Close panel' }).click()
    await expect(section(page, 'Limits')).toHaveCount(0)
    await openUsagePanel(page)
    await expect(section(page, 'Limits')).toBeVisible()
    await openUsagePanel(page)
    await expect(section(page, 'Limits')).toHaveCount(0)
  })
})

test('the Usage button warns about the tightest limit with the panel closed', async ({ page }) => {
  await bootApp(page)
  await page.getByRole('button', { name: 'Usage', exact: true }).hover()
  await expect(page.getByRole('tooltip')).toHaveText('Usage: Fable 71% used')
})
