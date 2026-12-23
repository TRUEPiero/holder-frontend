import { flushPromises, mount } from '@vue/test-utils'
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { expect, test, vi } from 'vitest'
import RuleProfiles from '../app/components/features/assistant/ui/RuleProfiles.vue'

const api = vi.hoisted(() => ({ history: vi.fn(), start: vi.fn(), profiles: vi.fn(), drafts: vi.fn(), load: vi.fn(), version: vi.fn() }))
vi.mock('~/components/entities/assistant', async importOriginal => ({
    ...await importOriginal<typeof import('../app/components/entities/assistant')>(),
    ruleApi: () => api
}))

test('one detail pane follows selection, active goes first, draft preview never opens the editor implicitly', async () => {
    const payload = { overrides: {}, customRules: [] }
    const active = { name: 'Current', profileId: 'live', version: 1, payload }
    const row = { name: 'Other', id: 'alternate', version: 2, updatedAt: new Date() }
    const draft = { id: 'draft', name: 'Changes', profileName: 'Current', updatedAt: new Date(),
        expiresAt: new Date(), baseVersion: 1, payload }
    api.profiles.mockResolvedValue({ active, nextCursor: null, data: [row, { ...row, ...active, id: 'live' }] })
    api.version.mockResolvedValue({ version: 2, payload })
    api.drafts.mockResolvedValue({ active, data: [draft], nextCursor: null })
    api.load.mockResolvedValue(draft)
    for (const [key,value] of Object.entries({ computed, onMounted, ref, shallowRef, watch,
        useI18n: () => ({ t: (key: string) => key, locale: ref('en') }) })) vi.stubGlobal(key,value)
    const wrapper = mount(RuleProfiles, { props: { pid: 1, editing: false },
        slots: { default: '<div data-test="parameters" />' }, global: { stubs: {
            UButton: { template: '<button><slot /></button>' }, UBadge: true, RuleDiff: true,
            UIcon: true, UDropdownMenu: true, UCheckbox: true, USelect: true, UInput: true, UFormField: true
        } } })
    try {
        await flushPromises()
        expect(wrapper.get('.RuleRow').text()).toContain('Current')
        expect(wrapper.findAll('.RuleRow button')).toHaveLength(0)
        expect(wrapper.findAll('[data-test="parameters"]')).toHaveLength(1)
        await wrapper.get('.RuleRow[aria-pressed="false"]').trigger('click')
        await flushPromises()
        expect(wrapper.emitted('view')?.at(-1)?.[0]).toMatchObject({ version: 2 })
        expect(wrapper.get('[aria-live="polite"]').text()).toContain('Other')
        async function clickAction(label: string) {
            const button = wrapper.findAll('button').find(b => b.text() === label)
            if (!button) throw new Error('Missing button ' + label)
            await button.trigger('click')
        }
        await clickAction('rp.drafts')
        await flushPromises()
        expect(api.load).toHaveBeenCalledWith('draft')
        expect(wrapper.emitted('edit')).toBeUndefined()
        await clickAction('rp.open')
        expect(wrapper.emitted('edit')?.[0]?.[0]).toMatchObject({ id: 'draft' })
        await wrapper.setProps({ editing: true })
        await wrapper.setProps({ editing: false })
        await flushPromises()
        expect(wrapper.get('.RuleRow').text()).toContain('Changes')
        api.drafts.mockResolvedValue({ active, data: [], nextCursor: null })
        await clickAction('rp.drafts')
        await flushPromises()
        expect(wrapper.text()).toContain('rp.noDrafts')
        api.start.mockResolvedValue(draft)
        await clickAction('rp.edit')
        await flushPromises()
        expect(api.start).toHaveBeenCalledWith('alternate', 'Other', expect.any(String))
        expect(wrapper.emitted('edit')).toHaveLength(2)
        api.history.mockResolvedValue({ data: [1, 2].map(version => ({
            id: String(version), version, profile: row, createdAt: new Date(), action: 'publish'
        })) })
        await clickAction('rp.history')
        await flushPromises()
        let resolveVersion!: (value: unknown) => void
        api.version.mockReturnValueOnce(new Promise(resolve => { resolveVersion = resolve }))
        const comparison = wrapper.get('.RuleDetail details').element
        comparison.removeAttribute('open')
        await wrapper.findAll('.RuleRow')[1].trigger('click')
        expect(wrapper.find('[data-test="parameters"]').exists()).toBe(true)
        expect(wrapper.get('.RuleRow[aria-pressed="true"]').element).toBe(wrapper.findAll('.RuleRow')[0].element)
        resolveVersion({ version: 2, payload })
        await flushPromises()
        expect(wrapper.get('.RuleDetail details').attributes('open')).toBeUndefined()
        expect(wrapper.emitted('view')?.at(-1)?.[0]).toMatchObject({ version: 2 })
    } finally {
        wrapper.unmount()
        vi.unstubAllGlobals()
    }
})
