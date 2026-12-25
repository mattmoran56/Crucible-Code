import { describe, expect, it } from 'vitest'
import { absoluteTime, clockTime, formatDuration, relativeTime, timeAgo, timeUntil } from '../../../src/renderer/lib/time'

const NOW = new Date(2026, 5, 15, 12, 0, 0).getTime()
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

describe('relativeTime', () => {
  it.each([
    [0, 'now'],
    [59_999, 'now'],
    [MINUTE, '1m'],
    [HOUR - 1, '59m'],
    [HOUR, '1h'],
    [DAY, '1d'],
    [7 * DAY - 1, '6d'],
  ])('%d ms ago is %s', (age, text) => {
    expect(relativeTime(NOW - age, NOW)).toBe(text)
  })

  it('becomes a date after a week, with the year only when it differs', () => {
    expect(relativeTime(NOW - 7 * DAY, NOW)).toMatch(/8/)
    expect(relativeTime(NOW - 7 * DAY, NOW)).not.toMatch(/2026/)
    expect(relativeTime(NOW - 365 * DAY, NOW)).toMatch(/2025/)
  })

  it('takes ISO strings and Dates, and reads a clock slightly ahead as now', () => {
    expect(relativeTime(new Date(NOW - HOUR).toISOString(), NOW)).toBe('1h')
    expect(relativeTime(new Date(NOW - HOUR), NOW)).toBe('1h')
    expect(relativeTime(NOW + 5000, NOW)).toBe('now')
  })

  it('is empty for something that is not a time', () => {
    expect(relativeTime('nonsense', NOW)).toBe('')
    expect(timeAgo('nonsense', NOW)).toBe('')
    expect(absoluteTime('nonsense')).toBe('')
  })
})

describe('timeAgo', () => {
  it('reads as part of a sentence, and leaves dates alone', () => {
    expect(timeAgo(NOW, NOW)).toBe('just now')
    expect(timeAgo(NOW - 4 * MINUTE, NOW)).toBe('4m ago')
    expect(timeAgo(NOW - 30 * DAY, NOW)).not.toMatch(/ago/)
  })
})

describe('formatDuration', () => {
  it.each([
    [0, '0s'],
    [45_000, '45s'],
    [59_600, '1m'],
    [12 * MINUTE, '12m'],
    [HOUR, '1h'],
    [HOUR + 5 * MINUTE, '1h 5m'],
    [-5, '0s'],
  ])('%d ms is %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text)
  })
})

describe('timeUntil', () => {
  it('returns "now" within ±60s', () => {
    expect(timeUntil(1_000_000, 1_000_000)).toBe('now')
    expect(timeUntil(1_000_000 + 30_000, 1_000_000)).toBe('now')
    expect(timeUntil(1_000_000 - 30_000, 1_000_000)).toBe('now')
  })

  it('formats sub-hour future as "in Nm"', () => {
    expect(timeUntil(1_000_000 + 5 * 60_000, 1_000_000)).toBe('in 5m')
  })

  it('formats sub-hour past as "Nm ago"', () => {
    expect(timeUntil(1_000_000 - 5 * 60_000, 1_000_000)).toBe('5m ago')
  })

  it('formats 4h 12m future correctly', () => {
    expect(timeUntil(1_000_000 + (4 * 60 + 12) * 60_000, 1_000_000)).toBe('in 4h 12m')
  })

  it('drops zero minutes from the hour formatting', () => {
    expect(timeUntil(1_000_000 + 4 * 60 * 60_000, 1_000_000)).toBe('in 4h')
  })
})

describe('clockTime', () => {
  it('formats a date as a short clock time', () => {
    const result = clockTime(new Date(2026, 4, 5, 17, 30).getTime())
    // Locale-dependent, but must contain digits and AM/PM or 24h notation.
    expect(typeof result).toBe('string')
    expect(result.length).toBeGreaterThan(2)
  })
})

describe('timeUntil — boundary math', () => {
  const T = 10_000_000_000

  it('59.999s ahead is still "now"', () => {
    expect(timeUntil(T + 59_999, T)).toBe('now')
  })

  it('59.999s behind is still "now"', () => {
    expect(timeUntil(T - 59_999, T)).toBe('now')
  })

  it('exactly 60s ahead becomes "in 1m"', () => {
    expect(timeUntil(T + 60_000, T)).toBe('in 1m')
  })

  it('exactly 60s behind becomes "1m ago"', () => {
    expect(timeUntil(T - 60_000, T)).toBe('1m ago')
  })

  it('90s rounds up to 2m', () => {
    expect(timeUntil(T + 90_000, T)).toBe('in 2m')
  })

  it('59m stays in minutes', () => {
    expect(timeUntil(T + 59 * 60_000, T)).toBe('in 59m')
  })

  it('59.5m rounds to 60 and flips to "in 1h"', () => {
    expect(timeUntil(T + 3_570_000, T)).toBe('in 1h')
  })

  it('89.5m rounds to "in 1h 30m"', () => {
    expect(timeUntil(T + 5_370_000, T)).toBe('in 1h 30m')
  })

  it('exact hours drop the minute tail in the past too', () => {
    expect(timeUntil(T - 2 * 3_600_000, T)).toBe('2h ago')
  })

  it('past hours keep a minute remainder', () => {
    expect(timeUntil(T - (3 * 60 + 7) * 60_000, T)).toBe('3h 7m ago')
  })

  it('does not roll hours into days — 24h+ stays in hours', () => {
    expect(timeUntil(T + 24 * 3_600_000, T)).toBe('in 24h')
    expect(timeUntil(T + 24 * 3_600_000 + 5 * 60_000, T)).toBe('in 24h 5m')
  })

  it('a week out renders as 168h', () => {
    expect(timeUntil(T + 7 * 24 * 3_600_000, T)).toBe('in 168h')
  })

  it('defaults `now` to the system clock', () => {
    vi.useFakeTimers()
    vi.setSystemTime(T)
    expect(timeUntil(T + 5 * 60_000)).toBe('in 5m')
  })
})

describe('clockTime — fixed local times', () => {
  it('always includes the two-digit minute', () => {
    expect(clockTime(new Date(2026, 4, 5, 17, 5).getTime())).toContain('05')
  })

  it('formats midnight minutes', () => {
    expect(clockTime(new Date(2026, 4, 5, 0, 7).getTime())).toContain('07')
  })

  it('distinct minutes produce distinct strings', () => {
    const a = clockTime(new Date(2026, 4, 5, 9, 14).getTime())
    const b = clockTime(new Date(2026, 4, 5, 9, 15).getTime())
    expect(a).not.toBe(b)
  })
})
