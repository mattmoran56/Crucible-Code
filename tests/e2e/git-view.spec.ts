import { test, expect, type Page } from '@playwright/test'

const projectTab = (page: Page, name: string) =>
  page.locator(`button:has(> span:text-is(${JSON.stringify(name)}))`)

async function bootApp(page: Page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(projectTab(page, 'CodeCrucible')).toBeVisible({ timeout: 10_000 })
}

async function openWorktreeTab(page: Page) {
  await page.getByRole('tab', { name: 'Worktree' }).click()
}

test.describe('Worktree (git) view', () => {
  test.beforeEach(async ({ page }) => bootApp(page))

  test('the Worktree tab is available in the workspace', async ({ page }) => {
    await expect(page.getByRole('tab', { name: 'Worktree' })).toBeVisible({ timeout: 10_000 })
  })

  test('shows the commit list from mock git log', async ({ page }) => {
    await openWorktreeTab(page)
    await expect(
      page.getByText('Add PR review panel with conversation tab').first()
    ).toBeVisible({ timeout: 10_000 })
    await expect(
      page.getByText('Initial project setup with Electron + React').first()
    ).toBeVisible()
  })

  test('opens on the uncommitted changes, with a file and its diff', async ({ page }) => {
    await openWorktreeTab(page)
    await expect(page.getByRole('option', { name: /Uncommitted changes/ })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('listbox', { name: 'Changed files' }).locator('[aria-selected=true]')).toHaveCount(1)
    await expect(page.locator('[data-line-type=add]').first()).toBeVisible()
    await expect(page.getByText('diff --git')).toHaveCount(0)
  })

  test("the session's pull request replaces Create PR and opens its tab", async ({ page }) => {
    await openWorktreeTab(page)
    await page.getByRole('button', { name: /PR #38/ }).click()
    await expect(page.getByRole('tab', { name: 'PR', exact: true })).toHaveAttribute('aria-selected', 'true')
  })

  test('Compare lists the whole branch, and typing in its search steps through nothing', async ({ page }) => {
    await openWorktreeTab(page)
    await page.getByRole('button', { name: 'Compare' }).click()
    await page.getByRole('combobox', { name: 'Search branches' }).fill('main')
    await page.keyboard.press('Enter')
    const bar = page.getByRole('toolbar', { name: 'Comparison' })
    await expect(bar.getByText('1 of 7')).toBeVisible()
    await page.keyboard.press(']')
    await expect(bar.getByText('2 of 7')).toBeVisible()
    await page.getByRole('button', { name: 'Compared with main' }).click()
    await page.getByRole('combobox', { name: 'Search branches' }).press(']')
    await expect(page.getByRole('combobox', { name: 'Search branches' })).toHaveValue(']')
    await expect(bar.getByText('2 of 7')).toBeVisible()
    await page.keyboard.press('Escape')
    // Nothing here is remembered as viewed, so nothing offers it.
    await page.getByRole('radio', { name: 'Scroll' }).click()
    await expect(page.locator('section[data-file-path]').first()).toBeVisible()
    await expect(page.getByRole('checkbox', { name: 'Viewed' })).toHaveCount(0)
  })

  test('shows an Uncommitted changes entry above commits', async ({ page }) => {
    await openWorktreeTab(page)
    await expect(page.getByText('Uncommitted changes').first()).toBeVisible({ timeout: 10_000 })
  })

  test('selecting a commit lists its changed files', async ({ page }) => {
    await openWorktreeTab(page)
    await page.getByText('Add PR review panel with conversation tab').first().click()
    await expect(page.getByText('PRReviewPanel.tsx').first()).toBeVisible()
    await expect(page.getByText('FileTree.tsx').first()).toBeVisible()
  })

  test('selecting a changed file renders the unified diff', async ({ page }) => {
    await openWorktreeTab(page)
    await page.getByText('Add PR review panel with conversation tab').first().click()
    await page.getByText('PRReviewPanel.tsx').first().click()
    // The mock unified diff adds this import line
    await expect(page.getByText(/PRConversationTab/).first()).toBeVisible()
  })

  test('commit authors are shown', async ({ page }) => {
    await openWorktreeTab(page)
    await expect(page.getByText('Alice').first()).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText('Bob').first()).toBeVisible()
  })
})
