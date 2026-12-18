import { beforeEach, expect, test, vi } from 'vitest'
import { createClient } from '../app/composables/api'
import { cancelTransaction, getByCashbox } from '../app/components/entities/transaction/api/getByCashbox'
import { listRoles, editMember, acceptInvite, inviteMember } from '../app/components/entities/membership'
import { telegramStatus, telegramLink, unlinkTelegram } from '../app/components/entities/user/api/telegram'
import { getProjectSummary } from '../app/components/entities/project/api/getSummary'

const fetcher = vi.fn<typeof fetch>()
beforeEach(() => {
    fetcher.mockReset()
    vi.stubGlobal('fetch', fetcher)
    const { api } = createClient('3000', vi.fn())
    vi.stubGlobal('useNuxtApp', () => ({ $holder: { api } }))
})

test('BF02 keeps exact amounts, date bounds, tag and opaque cursor', async () => {
    const start = new Date('2026-01-01T00:00:00.000Z')
    const row = { cashboxId: 7, id: 8, type: 'income', amount: '9007199254740993.99', createdAt: start, cancellationStatus: 'active' }
    fetcher.mockResolvedValueOnce(Response.json({ data: [row], nextCursor: 'next' }))
    const page = await getByCashbox(7, 2, { start, tag: 3, cursor: 'prev' })
    expect(page.data[0]?.amount).toBe(row.amount)
    expect(page.nextCursor).toBe('next')
    const url = new URL(String(fetcher.mock.calls[0]?.[0]))
    expect(url.searchParams.get('start')).toBe(start.toISOString())
    expect(url.searchParams.get('tag')).toBe('3')
    expect(url.searchParams.get('cursor')).toBe('prev')
    fetcher.mockResolvedValueOnce(Response.json({ data: [{ ...row, amount: 1 }] }))
    await expect(getByCashbox(7, 2)).rejects.toMatchObject({ status: 500 })
})

test('BF05 cancellation targets a single operation and refreshes both legs', async () => {
    fetcher.mockResolvedValueOnce(Response.json({ data: [{ cashboxId: 7 }, { cashboxId: 9 }] }))
    const key = crypto.randomUUID()
    expect(await cancelTransaction(2, 7, 8, key)).toEqual([7, 9])
    const [url, options] = fetcher.mock.calls[0] ?? []
    expect(String(url)).toMatch(/project\/2\/cashbox\/7\/transaction\/8\/cancel$/)
    expect(new Headers(options?.headers).get('idempotency-key')).toBe(key)
})

test('BF06 category totals must be decimal strings', async () => {
    const start = new Date().toISOString()
    const result = { projectId: 2, start, end: start, balanceAsOf: start, income: '0', expense: '0', net: '0',
        balance: '0', cashboxes: [], expensesByTag: [], operationCount: 0, expensesByCategory: [{ amount: 1 }] }
    fetcher.mockResolvedValueOnce(Response.json({ data: result }))
    await expect(getProjectSummary(2, { start, end: start, includeClassification: 'true' })).rejects.toMatchObject({ status: 500 })
    expect(String(fetcher.mock.calls[0]?.[0])).toContain('includeClassification=true')
})

test('BF09 no role picker on forbidden, no owner, reject cross-project responses', async () => {
    fetcher.mockResolvedValueOnce(Response.json({}, { status: 403 }))
    expect(await listRoles(2)).toEqual([])
    fetcher.mockResolvedValueOnce(Response.json({ data: [{ name: 'owner' }, { name: 'viewer' }] }))
    expect(await listRoles(2)).toEqual([{ name: 'viewer' }])
    fetcher.mockResolvedValueOnce(Response.json({ data: { id: 3, projectId: 4 } }))
    await expect(editMember(2, 3, 5)).rejects.toMatchObject({ status: 500 })
    expect(String(fetcher.mock.calls[2]?.[0])).toMatch(/membership\/3\/role$/)
    fetcher.mockResolvedValueOnce(Response.json({}, { status: 422 }))
    await expect(acceptInvite(2, 'invalid')).rejects.toMatchObject({ status: 422 })
})

test('BF09 preserves invitation throttling without automatic resend', async () => {
    fetcher.mockResolvedValueOnce(Response.json({ code: 'RATE_LIMIT', description: '' }, { status: 429 }))
    await expect(inviteMember(2, 'guest@example.invalid')).rejects.toMatchObject({ status: 429 })
    expect(fetcher).toHaveBeenCalledTimes(1)
    fetcher.mockResolvedValueOnce(Response.json(true))
    await expect(inviteMember(2, 'guest@example.invalid')).resolves.toBeUndefined()
})

test('BF10 handles missing bot and sends confirmation only in DELETE body', async () => {
    fetcher.mockResolvedValueOnce(Response.json({ data: { linked: true, botUsername: null } }))
    expect((await telegramStatus()).botUsername).toBeNull()
    fetcher.mockResolvedValueOnce(Response.json({ data: { token: 'bad' } }))
    await expect(telegramLink(true)).rejects.toMatchObject({ status: 500 })
    fetcher.mockResolvedValueOnce(Response.json({ data: { linked: false } }))
    await unlinkTelegram()
    expect(fetcher.mock.calls[2]?.[1]?.method).toBe('DELETE')
    expect(JSON.parse(String(fetcher.mock.calls[2]?.[1]?.body))).toEqual({ confirm: true })
})
