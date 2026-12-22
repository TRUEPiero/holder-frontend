import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, test } from 'vitest'
import { useCashboxStore } from '../app/stores/cashbox'
import { useProjectStore } from '../app/stores/project'
import { useUserStore } from '../app/stores/user'
import { parseProjectId } from '../app/utils/projectId'
import { validPair } from '../app/components/features/transaction-transfer/lib/cashboxes'

beforeEach(() => { setActivePinia(createPinia()) })
const boxes = [1, 2].map(id => ({ id, title: String(id), balance: '0', description: '' }))

test('T12 route ids and stale A to B to A responses', () => {
    for (const raw of ['0', '1.2', '-1', '1e2', '9007199254740992', null, ['1']]) {
        expect(parseProjectId(raw)).toBeNull()
    }
    const project = useProjectStore()
    project.enter(parseProjectId('1'))
    const first = project.generation
    project.enter(2)
    project.enter(1)
    project.setProject({ id: 1, title: 'old', balance: '0' }, first)
    expect(project.title).toBeNull()
    project.setProject({ id: 1, title: 'new', balance: '0' }, project.generation)
    expect(project.title).toBe('new')
})

test('leaving the previous page preserves the new page for the same project', () => {
    const project = useProjectStore()
    const detail = project.enter(117)
    const assistant = project.enter(117)
    project.leave(detail)
    expect(project.id).toBe(117)
    expect(project.generation).toBe(assistant)
    const back = project.enter(117)
    project.leave(assistant)
    expect(project.id).toBe(117)
    project.leave(back)
    expect(project.id).toBeNull()
})

test('T03 selection belongs to the active project and user', () => {
    const project = useProjectStore()
    const store = useCashboxStore()
    const user = useUserStore()
    project.enter(1)
    store.setCashboxes(boxes)
    store.setActive(boxes[0])
    expect(store.active?.id).toBe(1)
    store.setCashboxes(boxes.slice(1))
    expect(store.active).toBeNull()
    project.enter(2)
    expect(store.cashboxes).toEqual([])
    store.setCashboxes(boxes)
    user.unauthorize()
    expect(store.cashboxes).toEqual([])
    expect(project.id).toBeNull()
})

test('T10 direction and membership survive reorder and deletion', () => {
    for (const [a, b] of [[0, 1], [1, 0], [1, 2]] as const) {
        expect(validPair([...boxes].reverse(), a, b)).toBe(true)
    }
    expect(validPair(boxes, 1, 1)).toBe(false)
    expect(validPair(boxes, 0, 0)).toBe(false)
    expect(validPair([], 1, 0)).toBe(false)
    expect(validPair(boxes.slice(1), 1, 2)).toBe(false)
})

test('workspace sign-out invalidates pending project and account reads', () => {
    const project = useProjectStore()
    const previous = project.enter(117)
    useUserStore().unauthorize()
    project.setProject({ id: 117, title: 'stale', balance: '0' }, previous, 'owner')
    expect(project.id).toBeNull()
    expect(project.canEdit).toBe(false)
    expect(project.title).toBeNull()
})
