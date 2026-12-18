import { mount } from '@vue/test-utils'
import { parseDate } from '@internationalized/date'
import { afterEach, expect, test, vi } from 'vitest'
import ActionButton from '../app/components/shared/ui/ActionButton.vue'
import SummaryDate from '../app/components/widgets/project/info/ui/SummaryDate.vue'

afterEach(() => { vi.unstubAllGlobals() })

test('account actions render local graphics without loading an icon service', () => {
    for (const action of ['edit', 'delete', 'save', 'cancel'] as const) {
        const view = mount(ActionButton, {
            props: { action },
            global: { stubs: { UButton: { template: '<button><slot /></button>' } } }
        })
        expect(view.get('button').attributes('type')).toBe('button')
        expect(view.get('svg path').attributes('d')).toBeTruthy()
        view.unmount()
    }
})

test('calendar keeps the local day and ignores future dates, ranges and deselection', () => {
    vi.stubGlobal('useI18n', () => ({ locale: { value: 'ru' } }))
    const view = mount(SummaryDate, {
        props: { modelValue: '2026-03-01', label: 'Начало', max: '2026-03-31' },
        global: { stubs: {
            UPopover: { template: '<div><slot /><slot name="content" /></div>' },
            UButton: { template: '<button />' },
            UCalendar: { name: 'UCalendar', template: '<div />' }
        } }
    })
    expect(view.get('button').attributes('aria-label')).toContain('01.03.2026')
    const calendar = view.getComponent({ name: 'UCalendar' })
    for (const day of [null, [], {}, parseDate('2026-04-01'), parseDate('2026-03-31')]) {
        calendar.vm.$emit('update:modelValue', day)
    }
    expect(view.emitted('update:modelValue')).toEqual([['2026-03-31']])
    view.unmount()
})
