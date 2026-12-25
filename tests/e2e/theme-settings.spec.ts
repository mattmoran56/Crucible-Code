import { test, expect, type Page } from '@playwright/test'

const projectTab = (page: Page, name: string) =>
  page.getByRole('tab', { name })

async function bootApp(page: Page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(projectTab(page, 'CodeCrucible')).toBeVisible({ timeout: 10_000 })
}

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(page.getByText('Appearance').first()).toBeVisible({ timeout: 10_000 })
}

const theme = (page: Page, name: string) =>
  page.getByRole('radiogroup', { name: 'Theme', exact: true }).getByRole('radio', { name, exact: true })

function rootBg(page: Page) {
  return page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim()
  )
}

test.describe('Theme switching', () => {
  test.beforeEach(async ({ page }) => bootApp(page))

  test('switching the theme changes the --color-bg design token', async ({ page }) => {
    await openSettings(page)
    const before = await rootBg(page)
    await theme(page, 'Light').click()
    await expect.poll(() => rootBg(page)).not.toBe(before)
  })

  test('the chosen theme survives a reload (persisted)', async ({ page }) => {
    await openSettings(page)
    await theme(page, 'Light').click()
    const lightBg = await rootBg(page)
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(projectTab(page, 'CodeCrucible')).toBeVisible({ timeout: 10_000 })
    await expect.poll(() => rootBg(page)).toBe(lightBg)
  })

  test('switching back to the dark theme restores the original token', async ({ page }) => {
    await openSettings(page)
    const darkBg = await rootBg(page)
    await theme(page, 'Light').click()
    await expect.poll(() => rootBg(page)).not.toBe(darkBg)
    await theme(page, 'Tokyo Night').click()
    await expect.poll(() => rootBg(page)).toBe(darkBg)
  })
})

test.describe('Escape in Settings', () => {
  test.beforeEach(async ({ page }) => bootApp(page))

  test('closes what is on top, and Settings last', async ({ page }) => {
    await openSettings(page)
    const settings = page.getByRole('navigation', { name: 'Settings' })
    await settings.getByRole('button', { name: 'Custom buttons' }).click()
    await page.getByRole('button', { name: 'Edit Lint & Fix' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit button' })
    await dialog.getByLabel('Label').fill('Draft')

    await dialog.getByRole('button', { name: 'Choose an icon' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Icon' })).toHaveCount(0)
    await expect(dialog.getByLabel('Label')).toHaveValue('Draft')

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(settings).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(settings).toHaveCount(0)
  })

  test('closes an open select without closing Settings', async ({ page }) => {
    await openSettings(page)
    await page.getByRole('button', { name: 'Cleanup after merge' }).click()
    await page.getByLabel('Cleanup action').click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { name: 'Cleanup after merge' })).toBeVisible()
  })
})
