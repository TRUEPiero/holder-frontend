import { mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { expect, test, vi } from 'vitest'
import RuleCards from '../app/components/features/assistant/ui/RuleCards.vue'
import ru from '../i18n/locales/ru.json'
import en from '../i18n/locales/en.json'

test.each(['ru', 'en'])('rule cards use rule labels instead of question titles (%s)', locale => {
    const { ai } = locale === 'ru' ? ru : en
    const t = (key: string) => ai[key.slice(3) as keyof typeof ai]
    vi.stubGlobal('useI18n', () => ({ t, te: (key: string) => !!t(key), locale: ref(locale) }))
    vi.stubGlobal('computed', computed)
    const common = { enabled: true, priority: 50, cooldownDays: 7 }
    try {
        const wrapper = mount(RuleCards, { props: {
            metrics: { budget: { usedPercent: 'percent' }, category: { expense: 'money' } },
            categories: [{ value: 33, label: 'Taxi' }],
            rules: [
                { ...common, key: 'first', template: 'budget_watch', scope: 'budget', period: 'currentBudget',
                    categoryIds: [], condition: { metric: 'usedPercent', op: 'gt', value: '1' } },
                { ...common, key: 'second', template: 'habit_summary', scope: 'category', period: 'month',
                    categoryIds: [33, 34], condition: { all: [{ metric: 'expense', op: 'gte', value: '12.345' }] } }
            ]
        }, global: { stubs: { UBadge: { template: '<span><slot /></span>' } } } })
        expect(wrapper.findAll('article')).toHaveLength(2)
        expect(wrapper.text()).toContain(ai.currentBudget)
        expect(wrapper.text()).toContain(ai.budgetScope)
        expect(wrapper.text()).not.toContain(ai.budget)
        expect(wrapper.text()).toContain('Taxi, #34')
        expect(wrapper.text()).toContain('≥ 12.345')
        wrapper.unmount()
    } finally {
        vi.unstubAllGlobals()
    }
})
