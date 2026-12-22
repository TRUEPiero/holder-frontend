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

test('tags share only an identical pending read in the same project generation', async () => {
    let scope = 1
    const { api } = createClient('3000', vi.fn(), () => scope)
    const fetcher = vi.fn(async () => Response.json({ data: [] }))
    vi.stubGlobal('fetch', fetcher)
    const tags = (pid = 1) => api.project({ pid }).tags.get()
    const pending = [tags(), tags(), tags(2)]
    scope++
    await Promise.all([...pending, tags()])
    expect(fetcher).toHaveBeenCalledTimes(3)
    fetcher.mockImplementationOnce(async () => Response.json({}, { status: 500 }))
    expect((await tags()).status).toBe(500)
    expect((await tags()).data).toEqual({ data: [] })
    expect(fetcher).toHaveBeenCalledTimes(5)
})

test('a tag mutation invalidates pending tag reads', async () => {
    const { api } = createClient('3000', vi.fn())
    let finish!: () => void
    const fetcher = vi.fn(async () => Response.json({ data: [] }))
        .mockImplementationOnce(() => new Promise<Response>(resolve => {
            finish = () => resolve(Response.json({ data: [{ id: 1, title: 'old' }] }))
        }))
    vi.stubGlobal('fetch', fetcher)
    const tags = api.project({ pid: 7 }).tags
    const pending = tags.get()
    await tags.post({ title: 'new' })
    finish()
    await expect(pending).rejects.toMatchObject({ code: 'STALE' })
    expect((await tags.get()).data).toEqual({ data: [] })
})
