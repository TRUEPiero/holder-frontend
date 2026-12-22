import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, onMounted, ref, watch } from 'vue'
import { beforeEach, expect, test, vi } from 'vitest'
import { useAccountPreferences } from '../app/stores/accountPreferences'
import { useProjectStore } from '../app/stores/project'
import { useCashboxStore } from '../app/stores/cashbox'
import { useUserStore } from '../app/stores/user'
import { ApiFailure } from '../app/composables/api'
import { useRequest, failureKey } from '../app/composables/request'
import { visibleAccounts } from '../app/components/widgets/cashbox/list/lib/accounts'
import CashboxList from '../app/components/widgets/cashbox/list/ui/CashboxList.vue'

const list = vi.hoisted(() => vi.fn())
vi.mock('~/components/entities/cashbox', () => ({ getByProject: list }))
vi.mock('~/components/features/cashbox-create', () => ({ CreateCashbox: { template: '<button>Create</button>' } }))

const accounts = ['9007199254740993.02', '-2.1', '-2.11', '9007199254740993.01']
    .map((balance, id) => ({ id: id + 1, balance, title: id === 1 ? 'Cash' : 'Card', description: '' }))

beforeEach(() => {
    setActivePinia(createPinia())
    for (const [key, value] of Object.entries({
        computed, onMounted, ref, watch, useRequest, failureKey, useProjectStore, useCashboxStore, useUserStore,
        useToast: () => ({ add: vi.fn() }), useI18n: () => ({ locale: ref('en'), t: (key: string) => key })
    })) vi.stubGlobal(key, value)
    useUserStore().user = { id: 1, name: 'QA', email: 'qa@example.test', status: 'active' }
    useProjectStore().enter(7)
})

function render() {
    return mount(CashboxList, { props: { projectId: 7 }, global: { stubs: {
        UCard: { template: '<section><slot /></section>' }, UProgress: true, UIcon: true,
        UButton: true, UInput: true, UDropdownMenu: true, CashboxItem: true
    } } })
}

test('favorites sort independently, preserving cents, negative balances and ID ties', () => {
    const favorites = new Set([1, 4])
    const ids = (order: 'nameAsc' | 'balanceAsc' | 'balanceDesc', query = '') =>
        visibleAccounts(accounts, query, 'en', order, favorites).map(box => box.id)
    expect(ids('balanceAsc')).toEqual([4, 1, 3, 2])
    expect(ids('balanceDesc')).toEqual([1, 4, 2, 3])
    expect(ids('nameAsc', ' CARD ')).toEqual([1, 4, 3])
    expect(ids('nameAsc', 'none')).toEqual([])
    expect(accounts.map(box => box.id)).toEqual([1, 2, 3, 4])
})

test('only a complete list prunes favorites, logout clears all scopes', () => {
    const prefs = useAccountPreferences()
    prefs.toggle(1, 7, 4)
    prefs.forProject(1, 7).order = 'balanceDesc'
    expect(prefs.forProject(1, 8).favorites).toEqual([])
    expect(prefs.forProject(2, 7).order).toBe('nameAsc')
    expect(prefs.forProject(1, 7).favorites).toEqual([4])
    prefs.reconcile(1, 7, [1])
    expect(prefs.forProject(1, 7).favorites).toEqual([])
    useUserStore().unauthorize()
    expect(prefs.projects).toEqual({})
})

test.each(['owner', 'viewer'] as const)('empty list for %s', async role => {
    useProjectStore().role = role
    list.mockResolvedValueOnce({ data: [] })
    const wrapper = render()
    await flushPromises()
    expect(wrapper.text()).toContain(role === 'owner' ? 'guide.firstAccount' : 'guide.readOnly')
    expect(wrapper.text().includes('Create')).toBe(role === 'owner')
    wrapper.unmount()
})

test('access denied does not suggest creation or remove favorites', async () => {
    useProjectStore().role = 'owner'
    useAccountPreferences().toggle(1, 7, 4)
    list.mockRejectedValueOnce(new ApiFailure(403))
    const wrapper = render()
    await flushPromises()
    expect(wrapper.get('[role=alert]').text()).toContain('errors.forbidden')
    expect(wrapper.text()).not.toContain('Create')
    expect(useAccountPreferences().forProject(1, 7).favorites).toEqual([4])
    wrapper.unmount()
})

test('late response after leaving and returning cannot overwrite the new list', async () => {
    list.mockResolvedValueOnce({ data: accounts })
    const wrapper = render()
    useProjectStore().enter(8)
    useProjectStore().enter(7)
    await flushPromises()
    expect(useCashboxStore().cashboxes).toEqual([])
    expect(useAccountPreferences().projects).toEqual({})
    wrapper.unmount()
})

test('workspace keeps a loaded list during focus checks and drops a removed selection', async () => {
    list.mockClear().mockResolvedValueOnce({ data: accounts })
    const wrapper = render()
    const boxes = useCashboxStore()
    await flushPromises()
    boxes.setActive(boxes.cashboxes[0])
    const selected = boxes.active
    let finish!: () => void
    list.mockImplementationOnce(() => new Promise(resolve => {
        finish = () => resolve({ data: accounts.map(box => ({ ...box })) })
    }))
    useProjectStore().focusRevision++
    await flushPromises()
    expect(wrapper.find('u-progress-stub').exists()).toBe(false)
    expect(boxes.active).toBe(selected)
    finish()
    await flushPromises()
    expect(boxes.active).toBe(selected)
    list.mockRejectedValueOnce(new ApiFailure(500))
    useProjectStore().focusRevision++
    await flushPromises()
    expect(wrapper.get('[role=alert]').text()).toContain('ledger.stale')
    expect(boxes.active).toBe(selected)
    list.mockResolvedValueOnce({ data: [] })
    boxes.setNeedReload(true)
    await flushPromises()
    expect(boxes.activeId).toBeNull()
    expect(wrapper.text()).toContain('guide.noAccounts')
    expect(list).toHaveBeenCalledTimes(4)
    wrapper.unmount()
})

test('invalidation during a slow initial list cannot resurrect deleted accounts', async () => {
    let finish!: () => void
    list.mockImplementationOnce(() => new Promise(resolve => {
        finish = () => resolve({ data: accounts })
    })).mockResolvedValueOnce({ data: [] })
    const wrapper = render()
    await flushPromises()
    expect(wrapper.find('u-progress-stub').exists()).toBe(true)
    useCashboxStore().setNeedReload(true)
    await flushPromises()
    finish()
    await flushPromises()
    expect(useCashboxStore().cashboxes).toEqual([])
    expect(wrapper.text()).toContain('guide.noAccounts')
    wrapper.unmount()
})
