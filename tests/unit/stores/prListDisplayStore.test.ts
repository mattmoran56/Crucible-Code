import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_PR_LIST_DISPLAY } from '../../../src/shared/prDisplay'

const STORAGE_KEY = 'codecrucible-pr-list-display'

async function freshStore() {
  const mod = await import('../../../src/renderer/stores/prListDisplayStore')
  // Reset to pristine defaults — the singleton module persists between tests.
  mod.usePRListDisplayStore.setState({
    default: { ...DEFAULT_PR_LIST_DISPLAY, fields: { ...DEFAULT_PR_LIST_DISPLAY.fields } },
    byRepo: {},
  })
  return mod.usePRListDisplayStore
}

beforeEach(() => {
  localStorage.clear()
})

describe('prListDisplayStore (defaults)', () => {
  it('starts with the shared default', async () => {
    const store = await freshStore()
    expect(store.getState().default).toEqual(DEFAULT_PR_LIST_DISPLAY)
    expect(store.getState().byRepo).toEqual({})
  })
})

describe('prListDisplayStore.setDefault / setForRepo', () => {
  const labelled = { fields: { ...DEFAULT_PR_LIST_DISPLAY.fields, labels: true }, labelFilter: { mode: 'all' as const } }

  it('setDefault replaces the default and persists it', async () => {
    const store = await freshStore()
    store.getState().setDefault(labelled)
    expect(store.getState().default).toEqual(labelled)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).default).toEqual(labelled)
  })

  it('setForRepo changes and persists that repo only', async () => {
    const store = await freshStore()
    store.getState().setForRepo('/repo/a', labelled)
    expect(store.getState().byRepo).toEqual({ '/repo/a': labelled })
    expect(store.getState().default).toEqual(DEFAULT_PR_LIST_DISPLAY)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).byRepo).toEqual({ '/repo/a': labelled })
  })
})

describe('prListDisplayStore.resetForRepo', () => {
  it('removes the override entry', async () => {
    const store = await freshStore()
    store.getState().setForRepo('/repo/a', {
      fields: { ...DEFAULT_PR_LIST_DISPLAY.fields, labels: true },
      labelFilter: { mode: 'all' },
    })
    expect(store.getState().byRepo['/repo/a']).toBeDefined()
    store.getState().resetForRepo('/repo/a')
    expect(store.getState().byRepo['/repo/a']).toBeUndefined()
  })
})

describe('prListDisplayStore.hasOverride', () => {
  it('false when override mirrors default', async () => {
    const store = await freshStore()
    store.getState().setForRepo('/repo/a', { ...DEFAULT_PR_LIST_DISPLAY })
    expect(store.getState().hasOverride('/repo/a')).toBe(false)
  })

  it('true when override differs from default', async () => {
    const store = await freshStore()
    store.getState().setForRepo('/repo/a', {
      fields: { ...DEFAULT_PR_LIST_DISPLAY.fields, labels: true },
      labelFilter: { mode: 'all' },
    })
    expect(store.getState().hasOverride('/repo/a')).toBe(true)
  })

  it('false for a repo with no entry', async () => {
    const store = await freshStore()
    expect(store.getState().hasOverride('/repo/missing')).toBe(false)
  })
})
