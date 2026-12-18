import { expect, test, vi } from 'vitest'
import { createClient } from '../app/composables/api'
import { getById } from '../app/components/entities/project/api/getById'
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
    await internalTransfer(14, 21, { to: 35, amount: '1' }, crypto.randomUUID())
    expect(paths).toEqual([
        '/project/14',
        '/project/settings/14/group/8',
        '/project/14/cashbox/21/transaction/transfer'
    ])
})
