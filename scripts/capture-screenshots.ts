/**
 * Capture the README's screenshots from a running Storybook.
 *
 *   npm run storybook
 *   npm run screenshots
 *
 * SCREENSHOT_ONLY=hero,visual-agent captures only the targets whose names start
 * with one of those prefixes. Images go to docs/screenshots/<name>.png.
 */

import { chromium, type Browser, type Page } from 'playwright'
import path from 'path'
import fs from 'fs'

const STORYBOOK_URL = process.env.STORYBOOK_URL ?? 'http://localhost:6006'
const OUTPUT_DIR = path.resolve(__dirname, '../docs/screenshots')
const VIEWPORT = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }
const PARALLEL_PAGES = 3
const MAX_BYTES = 1_000_000
const DEFAULT_DELAY = 800

const THEMES = [
  'dark',
  'light',
  'soft-light',
  'ultra-dark',
  'dark-hc',
  'light-hc',
  'soft-light-hc',
  'ultra-dark-hc',
] as const

interface ScreenshotTarget {
  /** The file's path under docs/screenshots, without `.png`. */
  name: string
  storyId: string
  theme?: string
  /** How long to let the story settle, in ms. */
  delay?: number
  viewport?: { width: number; height: number }
  /** A phone: touch, and the phone viewport. */
  mobile?: boolean
  // What to do before the capture, in this order. A missing element fails the target.
  /** Right-click the context menu demo. */
  rightClickDemo?: boolean
  /** Click a page in the Settings sidebar, by its exact label. */
  clickNav?: string
  clickSelector?: string
  /** Click a button by its exact text. */
  clickButtonText?: string
}

const targets: ScreenshotTarget[] = [
  {
    name: 'hero',
    storyId: 'app-full-layout--visual-agent',
    delay: 3000,
  },
  {
    name: 'git-diff',
    storyId: 'app-full-layout--git-view',
    delay: 2000,
  },
  {
    name: 'pr-review',
    storyId: 'app-full-layout--pr-review',
    delay: 2000,
  },
  {
    name: 'pr-desk-compact',
    storyId: 'app-full-layout--pr-desk-compact',
    delay: 2000,
  },
  {
    name: 'pr-desk-expanded',
    storyId: 'app-full-layout--pr-desk-expanded',
    delay: 2000,
  },
  {
    name: 'editor',
    storyId: 'app-full-layout--editor-view',
    delay: 2000,
  },
  {
    name: 'editor-branch-picker',
    storyId: 'app-full-layout--editor-branch-picker',
    delay: 2500,
  },
  {
    name: 'editor-worktree',
    storyId: 'app-full-layout--editor-worktree-view',
    delay: 2000,
  },
  {
    name: 'settings',
    storyId: 'app-full-layout--settings',
    delay: 1000,
  },
  {
    name: 'sessions',
    storyId: 'layout-sessionsidebar--default',
    delay: 1000,
    viewport: { width: 300, height: 600 },
  },
  {
    name: 'session-card-notion-ticket',
    storyId: 'sessions-sessioncard--with-notion-ticket',
    delay: 500,
    viewport: { width: 320, height: 200 },
  },
  {
    name: 'assigned-pr-session-card',
    storyId: 'sessions-sessioncard--repo-agent-assigned-pr',
    delay: 500,
    viewport: { width: 320, height: 200 },
  },
  {
    name: 'assign-pr-dialog',
    storyId: 'sessions-sessioncard--assign-pr-dialog-open',
    delay: 500,
    viewport: { width: 640, height: 520 },
  },
  {
    name: 'dispatched-session-card',
    storyId: 'sessions-sessioncard--dispatched',
    delay: 500,
    viewport: { width: 320, height: 300 },
  },
  {
    name: 'sandbox-panel-links',
    storyId: 'sandboxer-sandboxpanel--links-with-readiness',
    delay: 1000,
    viewport: { width: 340, height: 460 },
  },
  {
    name: 'sandbox-panel-building',
    storyId: 'sandboxer-sandboxpanel--building',
    delay: 1000,
    viewport: { width: 340, height: 560 },
    clickButtonText: 'Show output',
  },
  {
    name: 'agent-browser-link-open',
    storyId: 'agent-browser-agentbrowsersplit--link-open',
    delay: 1500,
    viewport: { width: 1280, height: 720 },
  },
  {
    name: 'agent-browser-with-aside',
    storyId: 'agent-browser-agentbrowsersplit--link-open-with-aside',
    delay: 1500,
    viewport: { width: 1600, height: 760 },
  },
  {
    name: 'sandboxer-settings',
    storyId: 'settings-sandboxersettings--enabled',
    delay: 1000,
    viewport: { width: 690, height: 330 },
  },
  {
    name: 'custom-buttons',
    storyId: 'app-full-layout--custom-buttons',
    delay: 2000,
  },
  {
    name: 'opened-as-main-branch',
    storyId: 'app-full-layout--opened-as-main-branch',
    delay: 2000,
  },
  {
    name: 'button-settings',
    storyId: 'app-full-layout--button-settings',
    delay: 2000,
  },
  {
    name: 'new-session-dialog',
    storyId: 'app-full-layout--new-session-dialog',
    delay: 1500,
  },
  {
    name: 'new-session-dialog-with-input',
    storyId: 'app-full-layout--new-session-dialog-with-input',
    delay: 1500,
  },
  {
    name: 'new-session-dialog-orchestrator',
    storyId: 'sessions-createsessiondialog--advanced-open',
    delay: 1000,
    viewport: { width: 640, height: 820 },
    clickSelector: '[role="radio"]:has-text("Orchestrator")',
  },
  {
    name: 'new-session-dialog-local-orchestrator',
    storyId: 'sessions-createsessiondialog--project-defaults',
    delay: 1000,
    viewport: { width: 640, height: 820 },
  },
  {
    name: 'new-session-dialog-advanced',
    storyId: 'sessions-createsessiondialog--advanced-open',
    delay: 1000,
    viewport: { width: 640, height: 820 },
  },
  {
    name: 'new-session-cloud-options',
    storyId: 'sessions-createsessiondialog--cloud-options-open',
    delay: 1000,
    viewport: { width: 640, height: 960 },
  },
  {
    name: 'creating-session-card',
    storyId: 'sessions-creatingsessioncard--creating-branch',
    delay: 500,
    viewport: { width: 280, height: 56 },
  },
  {
    name: 'rename-session-dialog',
    storyId: 'app-full-layout--rename-session-dialog',
    delay: 3500,
  },
  {
    name: 'startup-prompt-settings',
    storyId: 'app-full-layout--startup-prompt-settings',
    delay: 2000,
  },
  {
    name: 'startup-prompt-editor',
    storyId: 'app-full-layout--startup-prompt-editor',
    delay: 2000,
  },
  {
    name: 'review-loop-running',
    storyId: 'app-full-layout--review-loop-running',
    delay: 2000,
  },
  {
    name: 'review-loop-completed',
    storyId: 'app-full-layout--review-loop-completed',
    delay: 2000,
  },
  {
    name: 'review-loop-headless',
    storyId: 'app-full-layout--review-loop-headless',
    delay: 2000,
  },
  {
    name: 'review-loop-efficient',
    storyId: 'app-full-layout--review-loop-efficient',
    delay: 2000,
  },
  {
    name: 'review-loop-settings',
    storyId: 'app-full-layout--review-loop-settings',
    delay: 2000,
  },
  {
    name: 'code-attention',
    storyId: 'app-full-layout--code-attention',
    delay: 2000,
  },
  {
    name: 'pr-attention',
    storyId: 'app-full-layout--pr-attention',
    delay: 2000,
  },
  {
    name: 'tab-attention',
    storyId: 'app-full-layout--tab-attention',
    delay: 2000,
  },

  // PR review enhancements
  {
    name: 'pr-review-reviewers-mixed',
    storyId: 'pr-reviewerssection--mixed-states',
    viewport: { width: 540, height: 360 },
    delay: 600,
  },
  {
    name: 'pr-review-reviewers-pending-only',
    storyId: 'pr-reviewerssection--pending-only',
    viewport: { width: 540, height: 240 },
    delay: 600,
  },
  {
    name: 'pr-review-reviewers-empty',
    storyId: 'pr-reviewerssection--empty',
    viewport: { width: 540, height: 200 },
    delay: 600,
  },
  {
    name: 'pr-review-suggestion-singleline',
    storyId: 'pr-suggestionblock--single-line',
    viewport: { width: 600, height: 200 },
    delay: 600,
  },
  {
    name: 'pr-review-suggestion-multiline',
    storyId: 'pr-suggestionblock--multi-line',
    viewport: { width: 600, height: 260 },
    delay: 600,
  },
  {
    name: 'pr-review-suggestion-disabled',
    storyId: 'pr-suggestionblock--branch-not-checked-out',
    viewport: { width: 600, height: 200 },
    delay: 600,
  },
  {
    name: 'pr-review-inlinethread-open',
    storyId: 'pr-inlinethread--open',
    viewport: { width: 720, height: 400 },
    delay: 600,
  },
  {
    name: 'pr-review-inlinethread-resolved',
    storyId: 'pr-inlinethread--resolved',
    viewport: { width: 720, height: 200 },
    delay: 600,
  },
  {
    name: 'pr-review-inlinethread-suggestion',
    storyId: 'pr-inlinethread--with-suggestion',
    viewport: { width: 720, height: 380 },
    delay: 600,
  },
  {
    name: 'pr-review-contextmenu-fileexplorer',
    storyId: 'ui-contextmenu--file-explorer',
    viewport: { width: 480, height: 360 },
    delay: 600,
    rightClickDemo: true,
  },
  {
    name: 'pr-review-contextmenu-changedfiles',
    storyId: 'ui-contextmenu--changed-files',
    viewport: { width: 480, height: 420 },
    delay: 600,
    rightClickDemo: true,
  },

  // PR sidebar sort & filter menu
  {
    name: 'pr-sort-filter-menu',
    storyId: 'pr-prsortfiltermenu--open',
    viewport: { width: 360, height: 540 },
    delay: 600,
  },
  {
    name: 'pr-sort-filter-menu-active',
    storyId: 'pr-prsortfiltermenu--filters-active',
    viewport: { width: 360, height: 580 },
    delay: 600,
  },
  {
    name: 'pr-sort-filter-menu-people',
    storyId: 'pr-prsortfiltermenu--person-picker',
    viewport: { width: 360, height: 460 },
    delay: 700,
  },

  // Diff viewer — showcases the new GitHub-style row layout, full-file
  // syntax highlighting context, and the working "Show N unchanged lines"
  // expander.
  {
    name: 'diff-viewer/storybook-diff-unified',
    storyId: 'git-diffviewer--unified-view',
    viewport: { width: 1280, height: 720 },
    delay: 1500,
  },
  {
    name: 'diff-viewer/storybook-diff-split',
    storyId: 'git-diffviewer--split-view',
    viewport: { width: 1280, height: 720 },
    delay: 1500,
  },
  {
    name: 'diff-viewer/storybook-diff-unified-expanded',
    storyId: 'git-diffviewer--unified-with-expanded-context',
    viewport: { width: 1280, height: 900 },
    delay: 1500,
  },
  {
    name: 'diff-viewer/storybook-diff-split-expanded',
    storyId: 'git-diffviewer--split-with-expanded-context',
    viewport: { width: 1280, height: 900 },
    delay: 1500,
  },
  {
    name: 'cloud-notification-agent-tab',
    storyId: 'cloud-cloudagentpanel--notification-relayed',
    viewport: { width: 1100, height: 420 },
    delay: 800,
  },
  {
    name: 'cloud-notification-session-card',
    storyId: 'sessions-sessioncard--cloud-notification',
    viewport: { width: 320, height: 200 },
    delay: 500,
  },
  {
    name: 'cloud-relay-popover',
    storyId: 'layout-remotetogglepopover--open-cloud-connected',
    viewport: { width: 520, height: 720 },
    delay: 600,
    clickSelector: 'button[aria-label="Remote connection"]',
  },
  {
    name: 'pairing-approval-prompt',
    storyId: 'layout-remotetogglepopover--open-pending-pairing',
    viewport: { width: 520, height: 720 },
    delay: 1200,
  },
  {
    name: 'cloud-receiver-handlepage',
    storyId: 'remote-pairingpage--relay',
    viewport: { width: 420, height: 900 },
    delay: 800,
  },
  {
    name: 'visual-agent',
    storyId: 'app-full-layout--visual-agent',
    delay: 2500,
  },
  {
    name: 'visual-agent-aside',
    storyId: 'app-full-layout--visual-agent-aside',
    delay: 2500,
  },
  {
    name: 'visual-agent-slash-menu',
    storyId: 'visual-agent-visualagentpanel--slash-menu-repo-commands',
    viewport: { width: 900, height: 760 },
    delay: 1500,
  },
  {
    name: 'visual-agent-attachments',
    storyId: 'visual-agent-visualagentpanel--with-attachments',
    viewport: { width: 900, height: 600 },
    delay: 1500,
  },
  {
    name: 'visual-agent-dictation',
    storyId: 'visual-agent-visualagentpanel--conversation',
    viewport: { width: 900, height: 600 },
    delay: 1500,
  },
  {
    name: 'visual-agent-subagent-tray',
    storyId: 'visual-agent-visualagentpanel--subagent-metadata-tray',
    viewport: { width: 900, height: 560 },
    delay: 1500,
  },
  {
    name: 'visual-agent-subagent-details',
    storyId: 'visual-agent-visualagentpanel--subagent-metadata-sheet',
    viewport: { width: 1000, height: 900 },
    delay: 1500,
    clickSelector: 'button[aria-controls^="subagent-details-"]',
  },
  {
    name: 'visual-agent-subagent-deep',
    storyId: 'visual-agent-visualagentpanel--subagent-metadata-deep',
    viewport: { width: 1000, height: 700 },
    delay: 1500,
  },
  {
    name: 'dictation-settings',
    storyId: 'app-full-layout--button-settings',
    delay: 2000,
    clickNav: 'Dictation',
  },
  {
    name: 'visual-agent-add-tab',
    storyId: 'app-full-layout--visual-agent',
    delay: 2500,
    clickSelector: 'button[aria-label="Add tab"]',
  },

  // The phone and browser receiver
  {
    name: 'remote-pair',
    storyId: 'remote-pairingpage--same-network',
    viewport: { width: 1200, height: 760 },
  },
  {
    name: 'remote-projects-desktop',
    storyId: 'remote-app--project',
    viewport: { width: 1200, height: 760 },
  },
  {
    name: 'remote-session-desktop',
    storyId: 'remote-app--session-open',
    viewport: { width: 1200, height: 760 },
    delay: 1500,
  },
  {
    name: 'remote-settings-desktop',
    storyId: 'remote-app--settings',
    viewport: { width: 1200, height: 760 },
  },
  {
    name: 'remote-session-mobile',
    storyId: 'remote-app--session-open',
    mobile: true,
    delay: 1500,
  },
  {
    name: 'remote-drawer-mobile',
    storyId: 'remote-app--session-open',
    mobile: true,
    delay: 1500,
    clickSelector: 'header button',
  },
  {
    name: 'remote-settings-mobile',
    storyId: 'remote-app--settings',
    mobile: true,
  },

  {
    name: 'settings-hidden-projects',
    storyId: 'app-full-layout--settings',
    viewport: { width: 1280, height: 800 },
    clickNav: 'Projects',
    clickSelector: '[role="switch"][aria-label="Show design-system as a tab"]',
  },
  {
    name: 'settings-project-defaults',
    storyId: 'app-full-layout--settings',
    viewport: { width: 1280, height: 800 },
    clickNav: 'New session defaults',
  },
  {
    name: 'new-session-dialog-local-effort',
    storyId: 'sessions-createsessiondialog--local-effort',
    viewport: { width: 640, height: 780 },
  },
  {
    name: 'new-session-dialog-local-task',
    storyId: 'sessions-createsessiondialog--local',
    viewport: { width: 640, height: 560 },
  },
  {
    name: 'repo-agent-session',
    storyId: 'app-full-layout--repo-agent',
    delay: 2000,
  },
  {
    name: 'visual-agent-model-picker',
    storyId: 'visual-agent-visualagentpanel--reported-models',
    viewport: { width: 900, height: 720 },
    delay: 1500,
    clickSelector: 'button[title="Choose the model"]',
  },
  {
    name: 'visual-agent-effort-picker',
    storyId: 'visual-agent-visualagentpanel--effort-pill',
    viewport: { width: 900, height: 720 },
    delay: 1500,
    clickSelector: 'button[title="Choose the model effort"]',
  },
  {
    name: 'pr-card-all-fields',
    storyId: 'pr-prcard--all-fields-on',
    viewport: { width: 312, height: 174 },
  },
  {
    name: 'pr-display-settings-full',
    storyId: 'settings-prlistdisplaysettings--one-customized',
    viewport: { width: 720, height: 860 },
  },
  {
    name: 'notion-settings-multiple-groups',
    storyId: 'settings-notionintegrationsettings--multiple-groups',
    viewport: { width: 760, height: 1640 },
  },

  ...THEMES.map((theme) => ({
    name: `theme-${theme}`,
    storyId: 'app-full-layout--visual-agent',
    theme,
    delay: 2000,
  })),
]


/** A button by its exact text, not its accessible name. */
const buttonWithText = (page: Page, text: string, within = '') =>
  page
    .locator(`${within} button`)
    .filter({ hasText: new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) })
    .first()

async function prepare(page: Page, target: ScreenshotTarget): Promise<void> {
  await page.goto(`${STORYBOOK_URL}/iframe.html?id=${target.storyId}&viewMode=story`, {
    waitUntil: 'domcontentloaded',
  })
  await page.locator('#storybook-root > *').first().waitFor({ state: 'attached', timeout: 30_000 })
  await page.evaluate(() => document.fonts.ready)
  // The app's loading screen.
  await page.getByRole('heading', { name: 'Crucible Code' }).waitFor({ state: 'detached' })
  await page.waitForTimeout(target.delay ?? DEFAULT_DELAY)

  if (target.theme) {
    // Through the settings store, so the terminal changes too.
    await page.evaluate((theme) => {
      ;(window as unknown as { __setTheme: (theme: string) => void }).__setTheme(theme)
      window.dispatchEvent(new Event('resize'))
    }, target.theme)
    await page.waitForTimeout(1500)
  }

  if (target.rightClickDemo) {
    await page.locator('div.bg-bg-secondary, div[class*="border-border"]').first().click({ button: 'right' })
  }
  if (target.clickNav) await buttonWithText(page, target.clickNav, 'aside').click()
  if (target.clickSelector) await page.locator(target.clickSelector).first().click()
  if (target.clickButtonText) await buttonWithText(page, target.clickButtonText).click()
  if (target.clickNav || target.clickSelector || target.clickButtonText || target.rightClickDemo) {
    // Off whatever was clicked, so no hover style or tooltip is in the picture.
    await page.mouse.move(0, 0)
    await page.waitForTimeout(500)
  }

  if (await page.locator('body.sb-show-errordisplay, body.sb-show-nopreview').count()) {
    throw new Error(`Story ${target.storyId} did not render`)
  }
}

async function capture(browser: Browser, target: ScreenshotTarget): Promise<void> {
  const context = await browser.newContext({
    viewport: target.viewport ?? (target.mobile ? PHONE : VIEWPORT),
    deviceScaleFactor: 2,
    isMobile: target.mobile,
    hasTouch: target.mobile,
  })
  context.setDefaultTimeout(10_000)
  try {
    const page = await context.newPage()
    await prepare(page, target)
    const file = path.join(OUTPUT_DIR, `${target.name}.png`)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const image = await page.screenshot({ path: file })
    if (image.length > MAX_BYTES) await page.screenshot({ path: file, scale: 'css' })
  } finally {
    await context.close()
  }
}

async function main(): Promise<void> {
  const prefixes = (process.env.SCREENSHOT_ONLY ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const queue = targets.filter((t) => prefixes.length === 0 || prefixes.some((p) => t.name.startsWith(p)))
  const total = queue.length
  const failed: string[] = []

  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN })
  await Promise.all(
    Array.from({ length: PARALLEL_PAGES }, async () => {
      for (let target = queue.shift(); target; target = queue.shift()) {
        try {
          await capture(browser, target)
          console.log(`Captured ${target.name}`)
        } catch (err) {
          failed.push(target.name)
          console.error(`Failed ${target.name}:`, err instanceof Error ? err.message.split('\n')[0] : err)
        }
      }
    })
  )
  await browser.close()

  console.log(`${total - failed.length} of ${total} saved to ${OUTPUT_DIR}`)
  if (failed.length > 0) {
    console.error(`Failed: ${failed.join(', ')}`)
    process.exitCode = 1
  }
}

void main()
