import { settingsReturn, projectPath } from '../app/utils/workspace'
import { expect, test, vi } from 'vitest'
import { createClient } from '../app/composables/api'
import { getById } from '../app/components/entities/project/api/getById'
import { getSettings, changedFields } from '../app/components/entities/setting/api/project'
import { getByGroup } from '../app/components/entities/setting/api/getByGroup'
import { internalTransfer } from '../app/components/entities/transaction/api/internalTransfer'

test('T18 Eden resolves each dynamic route segment', async () => {
    const paths: string[] = []
    const { api } = createClient('localhost:3000', vi.fn())
    vi.stubGlobal('useApi', () => api)
    vi.stubGlobal('fetch', async (input: string) => {
        paths.push(new URL(input).pathname)
        return Response.json({ data: {} })
    })
    await getById(14)
    await getByGroup('project', 14, 8)
    await getSettings(14)
    await internalTransfer(14, 21, { to: 35, amount: '1' }, crypto.randomUUID())
    expect(paths).toEqual([
        '/project/14',
        '/project/settings/14/group/8',
        '/project/settings/14',
        '/project/14/cashbox/21/transaction/transfer'
    ])
})

test('settings preserve false and zero and ignore locked fields', () => {
    const field = { groupId: 1, code: '', title: '', description: '', values: null, isRequired: false, isDisabled: false }
    const original = [
        { ...field, id: 1, type: 'number', value: 1 },
        { ...field, id: 2, type: 'boolean', value: true },
        { ...field, id: 3, type: 'number', value: 2, isDisabled: true }
    ]
    expect(changedFields(original, original.map(item => ({ ...item, value: item.id === 2 ? false : 0 }))))
        .toEqual([{ id: 1, value: 0 }, { id: 2, value: false }])
})

test('workspace return uses validated local destinations', () => {
    expect(settingsReturn(117, { from: 'list', page: '2' })).toBe('/project/list?page=2&focus=117')
    expect(settingsReturn(117, { from: 'https://other.invalid' })).toBe('/project/117')
    expect(settingsReturn(117, { from: 'budgets', cashboxId: '4' })).toBe('/project/117/budgets?cashboxId=4')
    expect(projectPath(117, 'operations', '-1')).toBe('/project/117/operations')
})
