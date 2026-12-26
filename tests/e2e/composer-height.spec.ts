import { test, expect, type Page } from '@playwright/test'

/**
 * The composer's field is sized from its measured text. An agent that mounts
 * behind another tab has nothing to measure, and used to be stuck at no height
 * once shown: the buttons were there, the field to type in was not.
 */

const composer = (page: Page) => page.getByRole('combobox', { name: 'Message Claude' }).or(page.getByRole('textbox', { name: 'Message Claude' }))

const heightOf = async (page: Page) => (await composer(page).boundingBox())?.height ?? 0

/** A session whose agent mounts hidden: reopened with its Worktree tab in front. */
async function openBehindWorktree(page: Page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByText('fix-terminal-resize').first().click()
  await expect(composer(page)).toBeVisible()
  await page.getByRole('tab', { name: /Worktree/ }).click()
  await expect(composer(page)).toBeHidden()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByText('fix-terminal-resize').first().click()
  await expect(page.getByRole('tab', { name: /Worktree/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('textarea[aria-label="Message Claude"]')).toBeAttached()
}

test.describe('Composer height', () => {
  test('the field has room for a line when its agent mounted behind another tab', async ({ page }) => {
    await openBehindWorktree(page)
    await page.getByRole('tab', { name: 'Agent' }).first().click()
    await expect.poll(() => heightOf(page)).toBeGreaterThanOrEqual(20)
  })

  test('a draft that wraps more in a narrower window stays in full view', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await page.getByText('fix-terminal-resize').first().click()
    await composer(page).fill('a message long enough to wrap onto another line '.repeat(6))
    const wide = await heightOf(page)
    await page.setViewportSize({ width: 800, height: 800 })
    await expect.poll(() => heightOf(page)).toBeGreaterThan(wide)
    expect(await composer(page).evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0)
  })
})
