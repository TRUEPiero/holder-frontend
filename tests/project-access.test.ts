import { beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useProjectStore } from '../app/stores/project'
import { projectRole } from '../app/components/entities/membership'
import { createClient } from '../app/composables/api'

beforeEach(() => {
    setActivePinia(createPinia())
    const { api } = createClient('3000', vi.fn())
    vi.stubGlobal('useNuxtApp', () => ({ $holder: { api } }))
})

test.each(['viewer', 'editor', 'other', 'owner'])('only the current member can receive editor actions: %s', async role => {
    vi.stubGlobal('fetch', async () => Response.json({ data: [
        { id: 1, projectId: 7, userId: 2, role: { name: 'editor' } },
        { id: 2, projectId: 7, userId: 3, role: { name: role } }
    ] }))
    const project = useProjectStore()
    project.enter(7)
    expect(project.canEdit).toBe(false)
    project.setProject({ id: 7, title: 'Test', balance: '0' }, project.generation, await projectRole(7, 1, 3))
    expect(project.canEdit).toBe(role === 'editor')
    expect(project.isOwner).toBe(false)
})

test('ownership is scoped to the current project generation', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const project = useProjectStore()
    project.enter(7)
    const generation = project.generation
    const data = { id: 7, title: 'Test', balance: '0' }
    const role = await projectRole(7, 1, 1)
    expect(fetch).not.toHaveBeenCalled()
    project.setProject(data, generation, role)
    expect(project.canEdit && project.isOwner).toBe(true)
    project.enter(8)
    expect(project.isOwner).toBe(false)
    project.enter(7)
    project.setProject(data, generation, role)
    expect(project.canEdit).toBe(false)
    expect(project.isOwner).toBe(false)
})
