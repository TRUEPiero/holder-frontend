import { expect, test } from 'vitest'
import { dateBounds, localDay } from '../app/components/features/transaction-history/lib/period'

test('history quick filters use local calendar days including today', () => {
    const now = new Date(2026, 0, 3, 10, 15)
    expect(dateBounds('anytime', '', '', now)).toEqual({})
    for (const [period, first] of [['week', '2025-12-28'], ['month', '2026-01-01'], ['today', '2026-01-03']] as const) {
        expect(dateBounds(period, '', '', now)).toEqual({
            start: new Date(first + 'T00:00:00'),
            end: new Date('2026-01-03T23:59:59.999')
        })
    }
    expect(localDay(now)).toBe('2026-01-03')
})

test('custom range allows one full day and rejects reversed bounds', () => {
    const day = '2026-12-18'
    expect(dateBounds('custom', day, day, new Date())).toEqual({
        start: new Date(day + 'T00:00:00'), end: new Date(day + 'T23:59:59.999')
    })
    expect(dateBounds('custom', day, '2026-12-17', new Date())).toBeNull()
})
