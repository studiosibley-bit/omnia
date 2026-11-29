import { describe, expect, it } from 'vitest'
import { dayNumber, dayToIso, parseRealDate, parseTaskInput, relativeDay } from './realDates'

// Wednesday 2 December 2026
const now = new Date(2026, 11, 2)
const iso = (text: string, monthFirst = false) => {
  const d = parseRealDate(text, now, monthFirst)
  return d === null ? null : dayToIso(d)
}

describe('parseRealDate', () => {
  it('understands everyday words', () => {
    expect(iso('today')).toBe('2026-12-02')
    expect(iso('Tomorrow')).toBe('2026-12-03')
    expect(iso('yesterday')).toBe('2026-12-01')
    expect(iso('next week')).toBe('2026-12-09')
    expect(iso('in 3 days')).toBe('2026-12-05')
    expect(iso('in 2 weeks')).toBe('2026-12-16')
  })

  it('understands weekdays', () => {
    expect(iso('fri')).toBe('2026-12-04')
    expect(iso('Friday')).toBe('2026-12-04')
    expect(iso('wed')).toBe('2026-12-02') // today is Wednesday
    expect(iso('next wed')).toBe('2026-12-09')
    expect(iso('mon')).toBe('2026-12-07')
  })

  it('understands written dates, rolling past ones into next year', () => {
    expect(iso('14 March')).toBe('2027-03-14')
    expect(iso('March 14')).toBe('2027-03-14')
    expect(iso('25 dec')).toBe('2026-12-25')
    expect(iso('14th of March 2028')).toBe('2028-03-14')
    expect(iso('2027-01-05')).toBe('2027-01-05')
    expect(iso('3/4/2027')).toBe('2027-04-03')
    expect(iso('3/4/2027', true)).toBe('2027-03-04')
  })

  it('rejects things that are not dates', () => {
    for (const t of ['', 'soon', '31 feb', 'friedrich', 'march madness', '412 AE']) {
      expect(iso(t)).toBeNull()
    }
  })
})

describe('parseTaskInput', () => {
  it('pulls a trailing date off a task', () => {
    expect(parseTaskInput('Call Mum tomorrow', now)).toEqual({
      title: 'Call Mum',
      due: dayNumber(now) + 1,
    })
    expect(parseTaskInput('Send invoice by fri', now).title).toBe('Send invoice')
    expect(parseTaskInput('Book dentist on 14 March', now).title).toBe('Book dentist')
  })

  it('leaves titles without a trailing date alone', () => {
    expect(parseTaskInput('Plan Friday party', now)).toEqual({
      title: 'Plan Friday party',
      due: null,
    })
    expect(parseTaskInput('tomorrow', now)).toEqual({ title: 'tomorrow', due: null })
  })
})

describe('relativeDay', () => {
  it('reads naturally', () => {
    const today = dayNumber(now)
    expect(relativeDay(today, now, 'en-GB')).toBe('Today')
    expect(relativeDay(today + 1, now, 'en-GB')).toBe('Tomorrow')
    expect(relativeDay(today + 2, now, 'en-GB')).toBe('Fri')
    expect(relativeDay(today + 30, now, 'en-GB')).toBe('1 Jan 2027')
  })
})
