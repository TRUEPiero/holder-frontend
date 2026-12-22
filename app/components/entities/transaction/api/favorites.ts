import { ApiFailure, useApi } from '~/composables/api'

const favorites = (pid: number) => useApi().project({ pid }).favorites
const timeout = () => ({ signal: AbortSignal.timeout(30000) })
const keyed = (key: string) => ({ headers: { 'Idempotency-Key': key }, fetch: timeout() })

export async function listFavorites(pid: number, afterId?: number) {
    const { data, error } = await favorites(pid).get({
        query: { limit: 50, ...(afterId ? { afterId } : {}) }, fetch: timeout()
    })
    if (error) throw new ApiFailure(error.status)
    return data
}

export type Favorite = Awaited<ReturnType<typeof listFavorites>>['data'][number]
export type FavoriteFields = Omit<Favorite, 'id' | 'version' | 'available'>

export async function readFavorite(pid: number, fid: number) {
    const { data, error } = await favorites(pid)({ fid }).get({ fetch: timeout() })
    if (error) throw new ApiFailure(error.status)
    if (data.data.id !== fid) throw new ApiFailure(500)
    return data.data
}

export async function createFavorite(pid: number, input: FavoriteFields, key: string) {
    const { data, error } = await favorites(pid).post(input, keyed(key))
    if (error) throw new ApiFailure(error.status)
    return data.data
}

export async function updateFavorite(pid: number, row: Favorite, fields: FavoriteFields) {
    const { data, error } = await favorites(pid)({ fid: row.id }).patch(
        { ...fields, version: row.version }, { fetch: timeout() })
    if (error) throw new ApiFailure(error.status)
    return data.data
}

export async function deleteFavorite(pid: number, row: Favorite) {
    const { error } = await favorites(pid)({ fid: row.id }).delete(undefined, {
        query: { version: row.version }, fetch: timeout()
    })
    if (error) throw new ApiFailure(error.status)
}

export async function applyFavorite(pid: number, fid: number, version: number, amount: string, key: string) {
    const { data, error } = await favorites(pid)({ fid }).apply.post({ version, amount }, keyed(key))
    if (error) throw new ApiFailure(error.status, error.value.code)
    return data
}
