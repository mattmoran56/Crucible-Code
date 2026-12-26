import { test, expect, type Page } from '@playwright/test'

/**
 * Helpers
 */
const projectTab = (page: Page, name: string) =>
  page.locator(`button:has(> span:text-is(${JSON.stringify(name)}))`)

async function bootApp(page: Page) {
  // The mock backend persists nothing on disk, but the renderer keeps state in
  // localStorage. Start each test from a clean slate.
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  // Project tabs are the most reliable "ready" signal — they only render once
  // the projects API has resolved.
  await expect(projectTab(page, 'CodeCrucible')).toBeVisible({ timeout: 10_000 })
}

test.describe('Project tabs', () => {
  test.beforeEach(async ({ page }) => bootApp(page))

  test('renders all three projects from mock data', async ({ page }) => {
    await expect(projectTab(page, 'CodeCrucible')).toBeVisible()
    await expect(projectTab(page, 'my-api-service')).toBeVisible()
    await expect(projectTab(page, 'design-system')).toBeVisible()
  })

  test('tablist has the expected aria-label', async ({ page }) => {
    await expect(page.getByRole('tablist', { name: 'Projects' })).toBeVisible()
  })

  test('shows the Add Project and Settings buttons', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Add Project' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible()
  })

  test('clicking another project tab updates the session sidebar', async ({ page }) => {
    // Project 2 has sessions "auth-middleware" and "rate-limiting"
    await projectTab(page, 'my-api-service').click()
    await expect(page.getByText('auth-middleware').first()).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText('rate-limiting').first()).toBeVisible()
  })

  test('switching projects three times keeps the app stable', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await projectTab(page, 'my-api-service').click()
    await expect(page.getByText('auth-middleware').first()).toBeVisible({ timeout: 10_000 })
    await projectTab(page, 'design-system').click()
    await expect(page.getByText('button-variants').first()).toBeVisible()
    await projectTab(page, 'CodeCrucible').click()
    await expect(page.getByText('fix-terminal-resize').first()).toBeVisible()
    expect(errors).toEqual([])
  })
})

test.describe('Session sidebar', () => {
  test.beforeEach(async ({ page }) => bootApp(page))

  test('lists all four CodeCrucible sessions', async ({ page }) => {
    for (const name of ['add-pr-review', 'fix-terminal-resize', 'usage-tracking', 'editor-view']) {
      await expect(page.getByText(name).first()).toBeVisible()
    }
  })

  test('shows the Sessions and Pull requests sections', async ({ page }) => {
    await expect(page.getByText('Sessions', { exact: true }).first()).toBeVisible()
    const heading = page.getByRole('heading', { name: 'Pull requests' })
    await expect(heading).toBeVisible()
    // Not cut short at the default sidebar width.
    expect(await heading.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  })

  test('opens the New session dialog when clicking +', async ({ page }) => {
    await page.getByRole('button', { name: 'New session' }).click()
    await expect(page.getByRole('dialog', { name: 'New session' })).toBeVisible()
    // Task first; the name and the rest sit under Advanced.
    await expect(page.getByLabel('Task')).toBeVisible()
    await expect(page.getByPlaceholder('e.g. fix-auth-bug')).toHaveCount(0)
    await page.getByRole('button', { name: /Advanced/ }).click()
    await expect(page.getByPlaceholder('e.g. fix-auth-bug')).toBeVisible()
  })

  test('closes the New session dialog with Cancel', async ({ page }) => {
    await page.getByRole('button', { name: 'New session' }).click()
    await expect(page.getByRole('dialog', { name: 'New session' })).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByRole('dialog', { name: 'New session' })).toHaveCount(0)
  })

  test('closes the New session dialog with Escape', async ({ page }) => {
    await page.getByRole('button', { name: 'New session' }).click()
    await expect(page.getByRole('dialog', { name: 'New session' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'New session' })).toHaveCount(0)
  })

  test('sending a task closes the dialog and starts the session in the background', async ({ page }) => {
    // Open an existing session first: the new one must not take focus from it.
    await page.getByText('fix-terminal-resize').first().click()
    await page.getByRole('button', { name: 'New session' }).click()
    await page.getByRole('button', { name: /Advanced/ }).click()
    await page.getByRole('radio', { name: 'Local' }).click()
    await page.getByPlaceholder('e.g. fix-auth-bug').fill('bg-e2e-session')
    await page.getByLabel('Task').fill('Add a dark mode toggle')
    await page.getByLabel('Task').press('Enter')
    await expect(page.getByRole('dialog', { name: 'New session' })).toHaveCount(0)
    const card = page.getByRole('button', { name: /bg-e2e-session/ }).first()
    await expect(card).toBeVisible({ timeout: 5_000 })
    // Still on the session we were on.
    const active = page.getByRole('button', { name: /fix-terminal-resize/ }).first()
    await expect(active).toHaveAttribute('aria-current', 'true')
    await expect(card).not.toHaveAttribute('aria-current', 'true')
  })

  test('one click starts an agent without a worktree', async ({ page }) => {
    await page.getByRole('button', { name: 'New agent (no worktree)' }).click()
    const row = page.getByRole('button', { name: /^agent-\d+/ })
    await expect(row).toHaveCount(1)
    await expect(row).toHaveAttribute('aria-current', 'true')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('one menu holds the other ways to start a session', async ({ page }) => {
    await page.getByRole('button', { name: 'More ways to start' }).click()
    await expect(page.getByRole('menuitem', { name: 'Open existing branch…' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Import existing worktree…' })).toBeVisible()
  })

  test('clicking "Open existing branch" opens its dialog', async ({ page }) => {
    await page.getByRole('button', { name: 'More ways to start' }).click()
    await page.getByRole('menuitem', { name: 'Open existing branch…' }).click()
    await expect(page.getByRole('dialog', { name: 'Open existing branch' })).toBeVisible()
  })

  test('selecting a session marks its row as current', async ({ page }) => {
    const row = page.getByRole('button', { name: /^add-pr-review/ })
    await expect(row).not.toHaveAttribute('aria-current', 'true')
    await row.click()
    await expect(row).toHaveAttribute('aria-current', 'true')
  })

  test('Enter on a row\'s actions opens its menu and leaves the selection alone', async ({ page }) => {
    const row = page.getByRole('button', { name: /^add-pr-review/ })
    await page.getByRole('button', { name: 'Actions for add-pr-review' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitem', { name: 'Rename…' })).toBeVisible()
    await expect(row).not.toHaveAttribute('aria-current', 'true')
  })

  test('cleaning up merged sessions lists them and waits for a confirmation', async ({ page }) => {
    await page.getByRole('button', { name: 'Sort & group sessions' }).click()
    await page.getByRole('menuitemradio', { name: 'PR status' }).click()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Clean up' }).click()
    const dialog = page.getByRole('dialog', { name: 'Delete merged session?' })
    await expect(dialog.getByText('usage-tracking')).toBeVisible()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    const row = page.getByRole('button', { name: /^usage-tracking/ })
    await expect(row).toBeVisible()
    await page.getByRole('button', { name: 'Clean up' }).click()
    await dialog.getByRole('button', { name: 'Delete session' }).click()
    await expect(row).toHaveCount(0)
  })
})

test.describe('Settings page', () => {
  test.beforeEach(async ({ page }) => bootApp(page))

  test('opens from the title bar cog and renders Appearance', async ({ page }) => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible()
    await expect(page.getByText('Choose a theme for the interface.')).toBeVisible()
  })

  test('shows what happens after a merge', async ({ page }) => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await page.getByRole('button', { name: 'Cleanup after merge', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Cleanup after merge' })).toBeVisible()
  })

  test('shows the Accounts section seeded with the mock accounts', async ({ page }) => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await page.getByRole('button', { name: 'Accounts', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Accounts' })).toBeVisible()
    await expect(page.getByRole('main').getByText('Personal', { exact: true })).toBeVisible()
    await expect(page.getByRole('main').getByText('Work', { exact: true })).toBeVisible()
  })

  test('Escape closes the settings page', async ({ page }) => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { name: 'Appearance' })).toHaveCount(0)
    // Title bar is back
    await expect(page.getByRole('button', { name: 'Add Project' })).toBeVisible()
  })

  test('Match system swaps the theme grid for a light and a dark choice', async ({ page }) => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await page.getByRole('switch', { name: 'Match system' }).click()
    await expect(page.getByRole('radiogroup', { name: 'Light theme' })).toBeVisible()
    await expect(page.getByRole('radiogroup', { name: 'Dark theme' })).toBeVisible()
    await expect(page.getByRole('radiogroup', { name: 'Theme', exact: true })).toHaveCount(0)
  })
})

test.describe('Right activity bar panels', () => {
  test.beforeEach(async ({ page }) => bootApp(page))

  test('Notes button toggles the Notes panel open and closed', async ({ page }) => {
    const notesBtn = page.getByRole('button', { name: 'Notes', exact: true })
    await notesBtn.click()
    // Mock data ships with two notes — assert on the title that doesn't
    // collide with substrings elsewhere on the page.
    await expect(page.getByText('Architecture Notes')).toBeVisible({ timeout: 5_000 })
    await notesBtn.click()
    await expect(page.getByText('Architecture Notes')).toHaveCount(0)
  })

  test('Notes panel "New note" button creates an "Untitled" entry', async ({ page }) => {
    await page.getByRole('button', { name: 'Notes', exact: true }).click()
    await page.getByRole('button', { name: 'New note' }).click()
    await expect(page.getByPlaceholder('Start writing...')).toBeVisible()
  })

  test('Usage button opens the usage panel and shows the rate-limit section', async ({ page }) => {
    await page.getByRole('button', { name: 'Usage', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Limits', exact: true })).toBeVisible()
  })

  test('switching panels keeps only one open at a time', async ({ page }) => {
    await page.getByRole('button', { name: 'Notes', exact: true }).click()
    await expect(page.getByText('Architecture Notes')).toBeVisible({ timeout: 5_000 })
    await page.getByRole('button', { name: 'Usage', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Limits', exact: true })).toBeVisible()
    // Notes content should no longer be visible
    await expect(page.getByText('Architecture Notes')).toHaveCount(0)
  })
})

test.describe('App boot health', () => {
  test('boots without console errors', async ({ page }) => {
    const consoleErrors: string[] = []
    const pageErrors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })
    page.on('pageerror', (e) => pageErrors.push(e.message))

    await bootApp(page)

    expect(pageErrors).toEqual([])
    // We tolerate a small number of console errors that come from third-party
    // libraries (e.g. xterm trying to access platform APIs that the jsdom-like
    // mock doesn't provide). Just assert nothing catastrophic was logged.
    const fatal = consoleErrors.filter((m) => /TypeError|ReferenceError|SyntaxError/i.test(m))
    expect(fatal).toEqual([])
  })

  test('Add Project says what it is on hover', async ({ page }) => {
    await bootApp(page)
    await page.getByRole('button', { name: 'Add Project' }).hover()
    await expect(page.getByRole('tooltip', { name: 'Add Project' })).toBeVisible()
  })
})

test.describe('Workspace tab row', () => {
  test.beforeEach(async ({ page }) => {
    await bootApp(page)
    await page.getByText('fix-terminal-resize').first().click()
  })

  const row = (page: Page) => page.getByRole('tablist', { name: 'Workspace tabs' })

  test('Escape closes the Add tab menu', async ({ page }) => {
    await page.getByRole('button', { name: 'Add tab' }).click()
    await expect(page.getByRole('menuitem', { name: 'New terminal' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
  })

  test('shows the custom buttons once, however many columns there are', async ({ page }) => {
    await page.getByRole('button', { name: 'Split editor' }).first().click()
    await expect(page.getByRole('button', { name: 'Close split' })).toHaveCount(2)
    await expect(page.getByRole('button', { name: 'Run Tests' })).toHaveCount(1)
  })

  test('drops labels, not tabs, when it runs out of room', async ({ page }) => {
    await expect(row(page).getByText('Worktree', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Split editor' }).first().click()
    await page.setViewportSize({ width: 1000, height: 700 })
    const worktree = row(page).getByRole('tab', { name: 'Worktree' })
    await expect(worktree).toBeVisible()
    await expect(row(page).getByText('Worktree', { exact: true })).toBeHidden()
    await worktree.hover()
    await expect(page.getByRole('tooltip', { name: 'Worktree' })).toBeVisible()
  })

  test('a right panel fits in a narrow window', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 700 })
    await page.getByRole('button', { name: 'Notes', exact: true }).click()
    for (const name of ['Close panel', 'Notes', 'Settings']) {
      const box = await page.getByRole('button', { name, exact: true }).boundingBox()
      expect(box!.x + box!.width, name).toBeLessThanOrEqual(900)
    }
  })
})
