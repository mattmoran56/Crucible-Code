import { describe, expect, it } from 'vitest'
import { namesTask, parseSlashCommand } from '../../../src/shared/session-name'

describe('parseSlashCommand', () => {
  it('splits a command from its arguments', () => {
    expect(parseSlashCommand('/babysit-pr 178')).toEqual({ command: '/babysit-pr', args: '178' })
    expect(parseSlashCommand(' /plugin:skill\nline one\nline two ')).toEqual({ command: '/plugin:skill', args: 'line one\nline two' })
    expect(parseSlashCommand('/init')).toEqual({ command: '/init', args: '' })
  })

  it('leaves plain messages and file paths alone', () => {
    expect(parseSlashCommand('fix /login')).toBeNull()
    expect(parseSlashCommand('/etc/hosts is wrong')).toBeNull()
  })
})

describe('namesTask', () => {
  it.each(['fix the login', '/human-workflow add dark mode', '/babysit-pr 178', '/etc/hosts is wrong'])('%j names a session', (m) =>
    expect(namesTask(m)).toBe(true)
  )
  it.each(['', '  ', '/', '/init', '/clear ', '/model haiku', '/Effort high', '/compact keep the plan'])('%j does not', (m) =>
    expect(namesTask(m)).toBe(false)
  )
})
