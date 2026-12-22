import { beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createClient } from '../app/composables/api'
import { useProjectStore } from '../app/stores/project'
import { changeCategory } from '../app/components/entities/transaction'

const root = { id: 1, title: 'Food', parentId: null, archived: false }
const child = { ...root, id: 2, parentId: 1, title: 'Cafe' }
const page = (data: typeof root[] | (typeof child)[], nextAfterId: number | null = null) =>
    Response.json({ data, nextAfterId })

beforeEach(() => {
    setActivePinia(createPinia())
    useProjectStore().enter(7)
    const { api } = createClient('3000', vi.fn())
    vi.stubGlobal('useNuxtApp', () => ({ $holder: { api } }))
})

test('loads child on the next page and excludes archived items', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(page([root], 1))
        .mockResolvedValueOnce(page([child, { ...child, id: 3, archived: true }]))
    vi.stubGlobal('fetch', fetch)
    const project = useProjectStore()
    await project.loadCategories()
    expect(fetch.mock.calls[0]?.[0]).toMatch(/project\/7\/categories\?limit=200$/)
    expect(fetch.mock.calls[1]?.[0]).toContain('afterId=1')
    expect(project.categoryTree).toEqual([{ ...root, children: [child] }])
})

test.each([null, 8])('late response after exit or navigation to %s', async id => {
    const project = useProjectStore()
    project.categories = [root]
    const pending = Promise.withResolvers<Response>()
    vi.stubGlobal('fetch', () => pending.promise)
    const loading = project.loadCategories()
    project.enter(id)
    pending.resolve(page([root]))
    await loading
    expect(project.categories).toEqual([])
    expect(project.categoryLoading).toBe(false)
    expect(project.categoryError).toBeNull()
})

test('403 clears the catalog and retry distinguishes empty from failed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({}, { status: 403 }))
        .mockResolvedValueOnce(page([])))
    const project = useProjectStore()
    project.categories = [root]
    await project.loadCategories()
    expect(project.categoryError).toBe(403)
    expect(project.categories).toEqual([])
    await project.loadCategories()
    expect(project.categoryError).toBeNull()
    expect(project.categoryTree).toEqual([])
})

test('create child, rename and archive send mutually exclusive fields', async () => {
    const calls: unknown[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        calls.push([new URL(url).pathname, init.method, JSON.parse(String(init.body))])
        return Response.json({ data: child })
    })
    await changeCategory(7, { title: 'Cafe', parentId: 1 })
    await changeCategory(7, { id: 2, title: 'Lunch' })
    await changeCategory(7, { id: 2, archived: true })
    expect(calls).toEqual([
        ['/project/7/categories', 'POST', { title: 'Cafe', parentId: 1 }],
        ['/project/7/categories/2', 'PATCH', { title: 'Lunch' }],
        ['/project/7/categories/2', 'PATCH', { archived: true }]
    ])
})
