import { test, expect } from 'vitest'
import { mergeRules } from '../app/components/features/assistant/merge'

const base = { overrides: { A01: { growthPercent: 33 } }, customRules: [] }
test('different fields survive, conflicting thresholds require a choice', () => {
    const mine = { ...base, overrides: { A01: { growthPercent: 35, enabled: false } } }
    const current = { ...base, overrides: { A01: { growthPercent: 40, priority: 0 } } }
    const result = mergeRules(base, mine, current, { 'overrides.A01.growthPercent': 'current' })
    expect(result.conflicts).toEqual(['overrides.A01.growthPercent'])
    expect(result.merged.overrides).toEqual({ A01: { growthPercent: 40, priority: 0, enabled: false } })
})

test('delete against edit is one conflict, independent rule survives', () => {
    const original = { key: 'first', priority: 30 }
    const added = { key: 'second', priority: 10 }
    const result = mergeRules({ ...base, customRules: [original] }, base,
        { ...base, customRules: [{ ...original, priority: 40 }, added] })
    expect(result.conflicts).toEqual(['customRules.first'])
    expect(result.merged.customRules).toEqual([added])
})
