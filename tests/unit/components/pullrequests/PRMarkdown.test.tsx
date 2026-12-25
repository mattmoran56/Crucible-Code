import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PRMarkdown } from '../../../../src/renderer/components/pullrequests/PRMarkdown'

const openExternal = vi.fn()
beforeEach(() => {
  openExternal.mockReset().mockResolvedValue(undefined)
  ;(window as any).api = { agentBrowser: { openExternal } }
})

describe('PRMarkdown', () => {
  it('renders markdown and the HTML people use on GitHub', () => {
    const { container } = render(
      <PRMarkdown body={'**bold** and `code`\n\n<details><summary>More</summary>hidden</details>\n\n| a |\n|---|\n| 1 |'} />
    )
    expect(container.querySelector('strong')).toHaveTextContent('bold')
    expect(container.querySelector('details > summary')).toHaveTextContent('More')
    expect(container.querySelector('td')).toHaveTextContent('1')
  })

  it('drops anything that could run', () => {
    const { container } = render(
      <PRMarkdown
        body={
          '<img src="https://x.test/a.png" onerror="alert(1)"><script>alert(2)</script>' +
          '<iframe src="https://x.test"></iframe><a href="javascript:alert(3)">click</a><b onclick="alert(4)">b</b>'
        }
      />
    )
    expect(container.innerHTML).not.toMatch(/alert|onerror|onclick|script|iframe/)
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://x.test/a.png')
    expect(screen.getByText('click').closest('a')).toBeNull()
  })

  it('hides HTML comments', () => {
    const { container } = render(<PRMarkdown body={'<!-- bot marker -->\nHello'} />)
    expect(container).toHaveTextContent(/^Hello$/)
  })

  it('opens links in the browser instead of replacing the app', async () => {
    render(<PRMarkdown body="[docs](https://example.com/docs)" />)
    await userEvent.click(screen.getByRole('link', { name: 'docs' }))
    expect(openExternal).toHaveBeenCalledWith('https://example.com/docs')
  })

  it('shows task list items as done or to do', () => {
    render(<PRMarkdown body={'- [x] one\n- [ ] two'} />)
    expect(screen.getByRole('img', { name: 'Done' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'To do' })).toBeInTheDocument()
  })
})
