import { mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { afterEach, expect, test, vi } from 'vitest'
import { createClient } from '../app/composables/api'
import { ask, growthReport } from '../app/components/entities/assistant'
import GrowthAnswer from '../app/components/features/assistant/ui/GrowthAnswer.vue'
import { formatCurrency } from '../app/utils/formatCurrency'
import ru from '../i18n/locales/ru.json'
import en from '../i18n/locales/en.json'

const windows = ['12', '11', '10', '09'].map(month => ({
    from: `2026-${month}-01T00:00:00Z`, to: `2026-${month}-22T00:00:00Z`, zone: 'UTC'
}))
const category = { categoryId: 7, categoryTitle: 'Food', baseline: '10000', count: 2 }
const parameters = {
    windows, truncated: false, other: '-12.55',
    top: [
        { ...category, expense: '13300', delta: '3300', growthPercent: '33', codes: ['A01', 'A02'] },
        { ...category, categoryId: 8, categoryTitle: 'Taxi', expense: '13200', delta: '3200', growthPercent: '32', codes: [] },
        { categoryId: null, baseline: '0', expense: '1', delta: '1', growthPercent: null, codes: [] }
    ]
}

afterEach(() => vi.unstubAllGlobals())

test.each(['ru', 'en'])('growth shows API flags and keeps changes below the project threshold (%s)', async locale => {
    const client = createClient('3000', vi.fn())
    vi.stubGlobal('useNuxtApp', () => ({ $holder: client }))
    const fetcher = vi.fn(async () => Response.json({ data: { status: 'answer', template: 'growth', parameters } }))
    vi.stubGlobal('fetch', fetcher)
    const result = await ask(7, { text: 'Why did spending increase this month?', locale: 'en' })
    expect(result.template).toBe('growth')
    expect(fetcher).toHaveBeenCalledTimes(1)
    const report = growthReport.parse(result.parameters)
    const messages = locale === 'ru' ? ru : en
    const t = (key: string) => {
        const [group, field] = key.split('.')
        return group === 'ai' ? messages.ai[field as keyof typeof messages.ai] : messages.catalog.none
    }
    vi.stubGlobal('useI18n', () => ({ locale: ref(locale), t, te: () => true }))
    vi.stubGlobal('computed', computed)
    const wrapper = mount(GrowthAnswer, { props: { report }, global: {
        stubs: { UBadge: { template: '<span><slot /></span>' }, Facts: true, UIcon: true }
    } })
    const rows = wrapper.findAll('article')
    expect(rows[0]?.text()).toContain(messages.ai.A01)
    expect(rows[0]?.text()).toContain(messages.ai.A02)
    expect(rows[1]?.text()).not.toContain(messages.ai.A01)
    expect(rows[1]?.text()).toContain(formatCurrency('3200', locale))
    expect(rows[2]?.text()).toContain(messages.catalog.none)
    expect(rows[2]?.text()).not.toContain('%')
    expect(wrapper.text()).toContain(formatCurrency('-12.55', locale))
    wrapper.unmount()
})

test('incomplete answers are not mistaken for a growth comparison', () => {
    expect(growthReport.safeParse([]).success).toBe(false)
    expect(growthReport.safeParse({ ...parameters, top: [{ delta: 123 }] }).success).toBe(false)
})
