/**
 * The New session dialog with every section expanded is taller than the
 * window: it must stay inside it, with the title and buttons always in view and
 * the middle scrolling. Runs against Storybook because the e2e mock app is
 * served without Tailwind utilities, so it has no real layout to check.
 */
import { test, expect } from '@playwright/test'

// Expanded, the dialog is about 800px: 700 just overflows, 500 does by a lot.
for (const height of [700, 500]) {
  test(`fully expanded New session dialog fits and scrolls in a ${height}px-tall window`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height })
    await page.goto('/iframe.html?id=sessions-createsessiondialog--cloud-default&viewMode=story')
    const dialog = page.getByRole('dialog', { name: 'New session' })
    await dialog.getByRole('button', { name: /^Advanced/ }).click()
    await dialog.getByRole('button', { name: /^Cloud options/ }).click()

    const box = (await dialog.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(height)

    const title = dialog.getByRole('heading', { name: 'New session' })
    const submit = dialog.getByRole('button', { name: 'Start in cloud' })
    const lastField = dialog.getByLabel('Model effort')
    const scrollTo = (top: number) =>
      dialog.getByTestId('dialog-body').evaluate((el, y) => el.scrollTo(0, y), top)

    await scrollTo(0)
    await expect(lastField).not.toBeInViewport()
    await expect(title).toBeInViewport({ ratio: 1 })
    await expect(submit).toBeInViewport({ ratio: 1 })

    await dialog.getByTestId('dialog-body').hover()
    await page.mouse.wheel(0, 5000)
    await expect(lastField).toBeInViewport({ ratio: 1 })
    await expect(title).toBeInViewport({ ratio: 1 })
    await expect(submit).toBeInViewport({ ratio: 1 })
  })
}
