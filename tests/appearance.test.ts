import { mount } from '@vue/test-utils'
import { computed, reactive, ref } from 'vue'
import { afterEach, expect, test, vi } from 'vitest'
import { useAppearance } from '../app/composables/appearance'
import CashboxSelect from '../app/components/entities/transaction/ui/CashboxSelect.vue'

afterEach(() => { vi.unstubAllGlobals() })

test.each([
    ['bad', 'indigo', 'system', 'indigo'],
    ['dark', 'bad', 'dark', 'cobalt'],
    ['system', undefined, 'system', 'cobalt']
])('independent appearance defaults for %s and %s', (preference, saved, mode, palette) => {
    const color = reactive({ preference, value: 'light' })
    const state = new Map()
    vi.stubGlobal('computed', computed)
    vi.stubGlobal('useRequestURL', () => new URL('https://localhost/login'))
    vi.stubGlobal('useCookie', () => ref(saved))
    vi.stubGlobal('useColorMode', () => color)
    vi.stubGlobal('useState', (key: string, init: () => string) => {
        if (!state.has(key)) state.set(key, ref(init()))
        return state.get(key)
    })
    const choice = useAppearance()
    expect(choice.mode.value).toBe(mode)
    expect(choice.palette.value).toBe(palette)
    color.value = 'dark'
    expect(choice.mode.value).toBe(mode)
    choice.palette.value = 'terracotta'
    choice.mode.value = 'light'
    // Remount without persisting the cookie or providing a session.
    expect(useAppearance().palette.value).toBe('terracotta')
    expect(useAppearance().mode.value).toBe('light')
})

test('account selector emits stable ids and clears a missing option', async () => {
    const items = [{ id: 0, title: 'Outside' }, { id: 87, title: 'Wallet'.repeat(12) }]
    const wrapper = mount(CashboxSelect, {
        props: { label: 'From', items, index: 1 },
        global: { stubs: {
            UFormField: { template: '<div><slot /><small><slot name="help" /></small></div>' },
            USelect: { name: 'USelect', props: ['modelValue', 'valueKey'], template: '<button />' }
        } }
    })
    expect(wrapper.get('small').text()).toBe(items[1]?.title)
    const select = wrapper.getComponent({ name: 'USelect' })
    expect(select.props('modelValue')).toBe(87)
    expect(select.props('valueKey')).toBe('id')
    await select.setValue(0)
    expect(wrapper.emitted('select')).toEqual([[0]])
    await wrapper.setProps({ items: [] })
    expect(select.props('modelValue')).toBeUndefined()
    await select.setValue(87)
    expect(wrapper.emitted('select')).toHaveLength(1)
})
