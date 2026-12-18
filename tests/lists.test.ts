import { expect, test, vi } from 'vitest'
import { createClient } from '../app/composables/api'

test('T15 callers share a list read, failure is not cached, contexts stay isolated', async () => {
    let projectVersion = 0
    const { api } = createClient('3000', vi.fn(), () => projectVersion)
    const fetcher = vi.fn(async () => Response.json({ code: 'UNAVAILABLE' }, { status: 500 }))
    vi.stubGlobal('fetch', fetcher)
    const list = () => api.project({ pid: 7 }).cashbox.get()
    const responses = await Promise.all([list(), list()])
    expect(responses.map(r => r.status)).toEqual([500, 500])
    expect(fetcher).toHaveBeenCalledTimes(1)
    fetcher.mockImplementation(async () => Response.json({ data: [] }))
    expect((await list()).data).toEqual({ data: [] })
    expect(fetcher).toHaveBeenCalledTimes(2)
    const old = list()
    projectVersion++
    await Promise.all([old, list()])
    expect(fetcher).toHaveBeenCalledTimes(4)
})
