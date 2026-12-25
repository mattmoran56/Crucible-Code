/**
 * E2E tests for the Notion task integration.
 *
 * The mock backend (mock/mockApi.ts) exposes a `notion` namespace plus two
 * test hooks on `window`:
 *
 *   window.__notionFireTask(payload)  → simulates the main-process poller
 *                                       emitting NOTION_FIRE_TASK
 *   window.__notionWriteBackCalls     → an array the mock pushes to whenever
 *                                       window.api.notion.applyWriteBack is
 *                                       called
 *
 * Tests:
 *   1) Settings panel renders and exposes its primary controls.
 *   2) Firing a NOTION_FIRE_TASK turns into a real session card with the
 *      resolved startup prompt sent to its Agent tab's visual agent, and triggers a
 *      write-back call to apply branch/sessionId-templated property updates.
 *   3) Notion MCP copy-prompt buttons exist and produce a prompt that
 *      contains the injected config file path + project id.
 */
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
  await page.getByRole('button', { name: /^Notion/ }).click()
  await expect(page.getByRole('heading', { name: 'Notion' })).toBeVisible({
    timeout: 10_000,
  })
}

test.describe('Notion integration — settings UI', () => {
  test.beforeEach(async ({ page }) => bootApp(page))

  test('applies to the project chosen in the sidebar', async ({ page }) => {
    await openSettings(page)
    const picker = page.getByRole('combobox', { name: 'Project', exact: true })
    await expect(picker.getByRole('option')).toHaveText(['CodeCrucible', 'my-api-service', 'design-system'])
    await picker.selectOption('design-system')
    await expect(page.getByText(/starts a session in design-system/)).toBeVisible()
  })

  test('the connection and the on/off switch are saved', async ({ page }) => {
    await openSettings(page)
    await page.getByLabel('API token').fill('secret_test_token')
    await page.getByLabel('Database', { exact: true }).fill('1234567890abcdef1234567890abcdef')
    await page.getByRole('switch', { name: 'Pick up tasks from Notion' }).click()
    await expect(page.getByRole('button', { name: /^Notion/ })).toContainText('On')

    await expect
      .poll(
        async () =>
          page.evaluate(async () => {
            const list = await (window as any).api.project.list()
            const projectId = list.find((p: any) => p.name === 'CodeCrucible').id
            return (window as any).api.notion.loadConfig(projectId)
          }),
        { timeout: 10_000 }
      )
      .toMatchObject({
        enabled: true,
        apiToken: 'secret_test_token',
        databaseId: '1234567890abcdef1234567890abcdef',
      })
  })
})

test.describe('Notion integration — fire path', () => {
  test.beforeEach(async ({ page }) => bootApp(page))

  test('firing NOTION_FIRE_TASK creates a session and triggers a write-back call', async ({ page }) => {
    // Resolve the project id of the currently-active CodeCrucible project.
    const projectId = await page.evaluate(async () => {
      const list = await (window as any).api.project.list()
      return list.find((p: any) => p.name === 'CodeCrucible')!.id
    })

    // Sanity check: the write-back hook is exposed.
    const beforeWrites = await page.evaluate(
      () => (window as any).__notionWriteBackCalls as Array<unknown>
    )
    expect(Array.isArray(beforeWrites)).toBe(true)
    expect(beforeWrites.length).toBe(0)

    // Fire the task as if the main-process poller had picked it up.
    await page.evaluate(
      ([projectId]) => {
        ;(window as any).__notionFireTask({
          projectId,
          page: {
            id: 'notion-page-abc',
            url: 'https://notion.so/notion-page-abc',
            title: 'Pick me up',
            rawProperties: {},
          },
          resolvedStartupPrompt: '/notion-ticket https://notion.so/notion-page-abc',
          suggestedBranchName: 'notion/pick-me-up',
          suggestedSessionName: 'pick-me-up',
        })
      },
      [projectId]
    )

    // A new session card should appear in the sidebar.
    await expect(
      page.getByRole('button', { name: /^pick-me-up/ })
    ).toBeVisible({ timeout: 8_000 })

    // The write-back happens right after createSession, so we wait on it
    // directly.
    await page.waitForFunction(
      () => {
        const calls = (window as any).__notionWriteBackCalls as Array<{
          projectId: string
          page: { id: string }
          branch: string
          sessionId: string
        }>
        return calls.some((c) => c.page.id === 'notion-page-abc')
      },
      undefined,
      { timeout: 8_000 }
    )

    const writes = await page.evaluate(
      () => (window as any).__notionWriteBackCalls as Array<{
        projectId: string
        page: { id: string; title: string }
        branch: string
        sessionId: string
      }>
    )
    const call = writes.find((c) => c.page.id === 'notion-page-abc')
    expect(call).toBeDefined()
    expect(call!.projectId).toBe(projectId)
    expect(call!.branch.length).toBeGreaterThan(0)
    expect(call!.sessionId.length).toBeGreaterThan(0)
  })

  test("the startup prompt starts the new session's visual agent", async ({ page }) => {
    const projectId = await page.evaluate(async () => {
      const list = await (window as any).api.project.list()
      return list.find((p: any) => p.name === 'CodeCrucible')!.id
    })

    await page.evaluate(
      ([projectId]) => {
        ;(window as any).__notionFireTask({
          projectId,
          page: {
            id: 'notion-page-prompt',
            url: 'https://notion.so/p2',
            title: 'Prompt smoke test',
            rawProperties: {},
          },
          resolvedStartupPrompt: 'NOTION_E2E_PROMPT',
          suggestedBranchName: 'notion/prompt-smoke',
          suggestedSessionName: 'prompt-smoke',
        })
      },
      [projectId]
    )

    // The new session's Agent tab visual agent gets the prompt: as its first
    // message if the bootstrap starts it, or sent to it if the (now active)
    // tab's panel started it first.
    await page.waitForFunction(
      (needle: string) => {
        const starts = (window as any).__visualAgentStarts as Array<{ agentId: string; initialPrompt?: string | null }>
        const sends = (window as any).__visualAgentSends as Array<{ agentId: string; text: string }>
        return (
          starts.some((s) => s.initialPrompt === needle && s.agentId.endsWith(':agent')) ||
          sends.some((s) => s.text === needle && s.agentId.endsWith(':agent'))
        )
      },
      'NOTION_E2E_PROMPT',
      { timeout: 12_000 }
    )

    // And nothing typed it into a terminal.
    const writes = await page.evaluate(
      () => (window as any).__terminalWrites as Array<{ terminalId: string; data: string }>
    )
    expect(writes.some((w) => w.data.includes('NOTION_E2E_PROMPT'))).toBe(false)
  })
})
