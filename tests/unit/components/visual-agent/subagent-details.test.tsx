import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { SubagentSheet, SubagentTray } from '../../../../src/renderer/components/visual-agent/SubagentTray'
import { buildTranscript } from '../../../../src/renderer/components/visual-agent/transcript'
import {
  META_DEEP_ID,
  META_DOCS_ID,
  META_LEAD_ID,
  META_SCOUT_ID,
  subagentMetadataSnapshot,
} from '../../../../src/renderer/components/visual-agent/__fixtures__/demo'

const transcript = () => buildTranscript(subagentMetadataSnapshot('p1', Date.now()).events)
const labels = { models: new Map([['claude-opus-5-5', 'Opus 5.5']]), sessionEffort: 'high' as const }
const ctx = { pendingAsks: new Set<string>(), answering: null, onDecide: () => {} }

describe('sub-agent metadata on screen', () => {
  it('tags each pill with the model and effort it runs on', () => {
    const t = transcript()
    render(<SubagentTray ids={t.main.children} threads={t.threads} openId={null} onOpen={() => {}} register={() => {}} labels={labels} />)
    const lead = screen.getByRole('button', { name: /Audit checkout flow/ })
    expect(lead).toHaveAccessibleName(expect.stringContaining('model Sonnet 5.5'))
    expect(lead).toHaveAccessibleName(expect.stringContaining('effort Medium'))
    expect(lead).toHaveTextContent('Sonnet 5.5 · Medium')
    expect(lead.getAttribute('title')).toContain('general-purpose')
    expect(lead.getAttribute('title')).toContain('2 sub-agents beneath')
    const docs = screen.getByRole('button', { name: /Update checkout docs/ })
    expect(docs).toHaveTextContent('Opus 5.5 · High')
  })

  it('shows the key facts at the top of the sheet, and the rest under Details', () => {
    const t = transcript()
    const onPath = vi.fn()
    render(
      <SubagentSheet open path={[META_LEAD_ID]} threads={t.threads} ctx={ctx} onPath={onPath} onClose={() => {}} labels={labels} />,
    )
    const facts = screen.getByRole('list', { name: 'Sub-agent facts' })
    for (const text of ['Sonnet 5.5', 'Medium', 'general-purpose', 'Foreground', '49k', '6']) {
      expect(within(facts).getByText(text)).toBeInTheDocument()
    }
    expect(screen.queryByRole('term')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /Details · 2 sub-agents beneath/ }))
    const details = screen.getByLabelText('Sub-agent details')
    expect(within(details).getByText('claude-sonnet-5-5')).toBeInTheDocument()
    expect(within(details).getByText('a1f0c9e2b7d34a58')).toBeInTheDocument()
    expect(within(details).getByText(/Audit every component in src\/checkout/)).toBeInTheDocument()

    // The tree reaches the sub-agent two levels below and opens it by its full path.
    const tree = screen.getByRole('region', { name: 'Sub-agents beneath this one' })
    fireEvent.click(within(tree).getByRole('button', { name: /Read card widget/ }))
    expect(onPath).toHaveBeenCalledWith([META_LEAD_ID, META_SCOUT_ID, META_DEEP_ID])
  })

  it('says an effort is inherited when the call set none, and shows what finished agents reported', () => {
    const t = transcript()
    render(
      <SubagentSheet
        open
        path={[META_LEAD_ID, META_SCOUT_ID, META_DEEP_ID]}
        threads={t.threads}
        ctx={ctx}
        onPath={() => {}}
        onClose={() => {}}
        labels={labels}
      />,
    )
    const facts = screen.getByRole('list', { name: 'Sub-agent facts' })
    expect(within(facts).getByText('Inherited (High)')).toBeInTheDocument()
    expect(within(facts).getByText('Haiku 5.5')).toBeInTheDocument()
    expect(within(facts).getByText('3')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Details' }))
    const details = screen.getByLabelText('Sub-agent details')
    expect(within(details).getByText('CardInput submits on onPointerUp.')).toBeInTheDocument()
    expect(within(details).getByText(/12 in · 168 out/)).toBeInTheDocument()
    expect(within(details).getByText('3 — started by a sub-agent')).toBeInTheDocument()
  })

  it('shows a background agent with its isolation and output file', () => {
    const t = transcript()
    render(
      <SubagentSheet open path={[META_DOCS_ID]} threads={t.threads} ctx={ctx} onPath={() => {}} onClose={() => {}} labels={labels} />,
    )
    expect(within(screen.getByRole('list', { name: 'Sub-agent facts' })).getByText('Background')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Details' }))
    const details = screen.getByLabelText('Sub-agent details')
    expect(within(details).getByText('worktree')).toBeInTheDocument()
    expect(within(details).getByText('/tmp/claude/tasks/a7b2d4e6f8091a2b.output')).toBeInTheDocument()
  })
})
