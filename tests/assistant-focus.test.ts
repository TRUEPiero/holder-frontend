import { effectScope } from 'vue'
import { useRuleDialog } from '../app/components/features/assistant/dialog'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, onBeforeUnmount, onMounted, provide, reactive, ref, shallowRef, watch } from 'vue'
import { expect, test, vi } from 'vitest'
import { createClient } from '../app/composables/api'
import AssistantWorkspace from '../app/components/widgets/assistant/ui/AssistantWorkspace.vue'

vi.mock('~/components/features/assistant', () => ({
    Questions: { template: '<textarea />' },
    CardFeed: { template: '<section><input /><div role="dialog" /></section>' },
    WeeklyReport: { template: '<section />' },
    ProjectPreferences: { props: ['value'], template: '<input />' },
    RulesPanel: { props: ['manager'], template: '<section><input v-if="manager" /></section>' },
    Facts: {}
}))

test('rule confirmation takes focus, prevents dismissal while saving and restores focus on Escape', async () => {
    const trigger = document.createElement('button')
    const modal = document.createElement('dialog')
    const field = document.createElement('input')
    modal.append(field)
    document.body.append(trigger, modal)
    modal.showModal = () => { modal.open = true }
    modal.close = () => { modal.open = false }
    const busy = ref(false)
    const cancel = vi.fn()
    const scope = effectScope()
    const dialog = scope.run(() => useRuleDialog(busy, cancel))
    if (!dialog) throw new Error('Missing dialog')
    try {
        trigger.focus()
        dialog.element.value = modal
        await dialog.open()
        expect(document.activeElement).toBe(field)
        busy.value = true
        field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        expect(modal.open).toBe(true)
        busy.value = false
        field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        expect(modal.open).toBe(false)
        expect(cancel).toHaveBeenCalledTimes(1)
        expect(document.activeElement).toBe(trigger)
    } finally {
        scope.stop()
        modal.remove()
        trigger.remove()
    }
})

const settings = {
    enabled: true, revision: 1, strategy: 'save', weeklyEnabled: false, weeklyDay: 1,
    weeklyTime: '10:00', allowedTopics: [], excludedCategoryIds: [], urgentTypes: [],
    effectiveSettings: { revision: 1, zone: 'UTC', locale: 'ru', quietEnabled: false,
        quietStart: '22:00', quietEnd: '06:00', dailyLimit: 1, hideAmounts: false },
    capabilities: { telegram: false }
}
const ok = () => Response.json({ data: settings })

test.each(['rules', 'preferences'] as const)('settings keep edits through blur and temporary errors in %s', async mode => {
    const project = reactive({ id: 7, generation: 1, focusRevision: 0, categoryTree: [], loadCategories: vi.fn() })
    let status = 200
    const fetcher = vi.fn(async (url: string) => {
        const versions = url.endsWith('/versions')
        if (status !== 200 && (mode === 'preferences' || versions)) return Response.json({}, { status })
        return versions ? Response.json({ data: [], nextCursor: null }) : ok()
    })
    const client = createClient('3000', vi.fn())
    for (const [key, value] of Object.entries({
        computed, onBeforeUnmount, onMounted, provide, ref, shallowRef, watch, fetch: fetcher,
        useProjectStore: () => project, useNuxtApp: () => ({ $holder: client }),
        useI18n: () => ({ t: (key: string) => key, locale: ref('ru') })
    })) vi.stubGlobal(key, value)
    const wrapper = mount(AssistantWorkspace, { props: { pid: 7, mode }, global: {
        stubs: { UButton: { template: '<button><slot /></button>' } }
    } })
    try {
        await flushPromises()
        const field = wrapper.get('input')
        await field.setValue('draft')
        fetcher.mockClear()
        window.dispatchEvent(new Event('blur'))
        await flushPromises()
        expect(wrapper.text()).not.toContain('ai.loading')
        expect(wrapper.find('[style*="display: none"]').exists()).toBe(false)
        expect(fetcher).not.toHaveBeenCalled()
        window.dispatchEvent(new Event('focus'))
        project.focusRevision++
        await flushPromises()
        expect(fetcher).toHaveBeenCalledTimes(mode === 'rules' ? 2 : 1)
        expect(wrapper.get('input').element).toBe(field.element)
        status = 503
        project.focusRevision++
        await flushPromises()
        expect(wrapper.get('input').element.value).toBe('draft')
        expect(wrapper.get('[role=alert]').text()).toContain('errors.service')
        status = 403
        await wrapper.get('[role=alert] button').trigger('click')
        await flushPromises()
        expect(wrapper.find('input').exists()).toBe(false)
    } finally {
        wrapper.unmount()
        vi.unstubAllGlobals()
    }
})

test.each([403, 404, 'disabled'])('background access check preserves the section until %s', async reason => {
    const project = reactive({ id: 7, generation: 1, focusRevision: 0, categoryTree: [], loadCategories: vi.fn() })
    const fetcher = vi.fn(async () => ok())
        .mockResolvedValueOnce(ok())
        .mockResolvedValueOnce(Response.json({ data: { status: 'ready' } }))
    const client = createClient('3000', vi.fn())
    for (const [key, value] of Object.entries({
        computed, onBeforeUnmount, onMounted, provide, ref, shallowRef, watch, fetch: fetcher,
        useProjectStore: () => project, useNuxtApp: () => ({ $holder: client }),
        useI18n: () => ({ t: (key: string) => key, locale: ref('ru') })
    })) vi.stubGlobal(key, value)
    const wrapper = mount(AssistantWorkspace, { props: { pid: 7 }, global: {
        stubs: { UButton: { template: '<button><slot /></button>' }, UIcon: true }
    } })
    try {
        await flushPromises()
        await wrapper.get('nav button:nth-child(4)').trigger('click')
        const input = wrapper.get('textarea')
        await input.setValue('draft')
        window.dispatchEvent(new Event('blur'))
        expect(fetcher).toHaveBeenCalledTimes(2)
        let finish!: () => void
        fetcher.mockImplementationOnce(() => new Promise<Response>(resolve => {
            finish = () => resolve(ok())
        }))
        project.focusRevision++
        await flushPromises()
        project.focusRevision++
        await flushPromises()
        expect(wrapper.text()).not.toContain('ai.loading')
        expect(fetcher).toHaveBeenCalledTimes(3)
        finish()
        await flushPromises()
        expect(wrapper.get('textarea').element.value).toBe('draft')
        fetcher.mockResolvedValueOnce(Response.json({}, { status: 500 }))
        project.focusRevision++
        await flushPromises()
        expect(wrapper.get('[role=alert]').exists()).toBe(true)
        expect(wrapper.get('textarea').element).toBe(input.element)
        await wrapper.get('[role=alert] button').trigger('click')
        await flushPromises()
        expect(wrapper.find('[role=alert]').exists()).toBe(false)
        await wrapper.get('nav button:nth-child(2)').trigger('click')
        await wrapper.get('input').setValue('filter')
        const panel = wrapper.get('.AssistantPanel').element
        panel.scrollTop = 90
        project.focusRevision++
        await flushPromises()
        expect(wrapper.get('input').element.value).toBe('filter')
        expect(wrapper.get('.AssistantPanel').element.scrollTop).toBe(90)
        fetcher.mockResolvedValueOnce(reason === 'disabled'
            ? Response.json({ data: { ...settings, enabled: false } })
            : Response.json({}, { status: reason }))
        project.focusRevision++
        await flushPromises()
        expect(wrapper.find('[role=dialog]').exists()).toBe(false)
        expect(wrapper.find('input').exists()).toBe(false)
    } finally {
        wrapper.unmount()
        vi.unstubAllGlobals()
    }
})
