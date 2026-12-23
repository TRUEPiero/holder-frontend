import { treaty } from '@elysiajs/eden'
import type { App } from '../../.nuxt/backend/src'

export class ApiFailure extends Error {
    constructor(readonly status: number, readonly code?: string) {
        super('API request failed')
    }
}

export function createClient(host: string, expire: () => void, scope = () => 0) {
    // The existing local .env supplies just the port.
    if (/^\d+$/.test(host)) host = 'localhost:' + host
    const base = (/^https?:\/\//i.test(host) ? host : 'http://' + host).replace(/\/+$/, '')
    const lists = new Map<string, Promise<Response>>()
    let tagRevision = 0
    let generation = 0
    let refreshed = 0
    let pending: Promise<Response> | undefined

    function reset() {
        lists.clear()
        generation++
        pending = undefined
    }

    async function transport(url: RequestInfo | URL, options?: RequestInit) {
        try {
            // Eden JSON-encodes Date query values. Elysia expects unquoted ISO timestamps.
            if (options?.method === 'GET' && /\/cashbox\/\d+\/transaction\?/.test(String(url))) {
                const history = new URL(String(url))
                for (const field of ['start', 'end']) {
                    const value = history.searchParams.get(field)
                    if (value?.startsWith('"') && value.endsWith('"')) history.searchParams.set(field, value.slice(1, -1))
                }
                url = history.href
            }
            return await fetch(url, { ...options, credentials: 'include' })
        } catch {
            throw new ApiFailure(0, 'NETWORK')
        }
    }

    // Share only the lifetime of a list GET. Every reader consumes its own body.
    async function request(url: RequestInfo | URL, options?: RequestInit) {
        const path = String(url).slice(base.length)
        if (options?.method !== 'GET') {
            lists.clear()
            const editsTags = /^\/project\/\d+\/tags(?:\/|$)/.test(path)
            const response = await transport(url, options)
            // A read started during a write may still contain the old list.
            if (response.ok) {
                if (editsTags) tagRevision++
                lists.clear()
            }
            return response
        }
        if (!/^\/project\/(?:\d+\/(?:cashbox|tags)|settings\/\d+(?:\/groups)?)\/?$/.test(path)) {
            return transport(url, options)
        }
        const revision = tagRevision
        const key = [generation, scope(), path].join(':')
        let result = lists.get(key)
        if (!result) {
            result = transport(url, options).finally(() => {
                if (lists.get(key) === result) lists.delete(key)
            })
            lists.set(key, result)
        }
        const response = await result
        if (revision !== tagRevision && /\/tags\/?$/.test(path)) throw new ApiFailure(0, 'STALE')
        return response.clone()
    }

    const api = treaty<App>(base, {
        async fetcher(url, options) {
            const session = generation
            const revision = refreshed
            const path = String(url).slice(base.length).split('?')[0] ?? ''
            const response = await request(url, options)
            if (session !== generation) throw new ApiFailure(0, 'STALE')
            const publicReset = /^\/user\/password\/reset\/(send|check)\/?$/.test(path)
            if (response.status !== 401 || publicReset || /^\/(auth|register)(\/|$)/.test(path)) return response

            // A late 401 from the previous token must not rotate the new cookie again.
            if (revision === refreshed) {
                pending ??= request(base + '/auth/refresh', { method: 'POST', signal: AbortSignal.timeout(15000) })
                    .finally(() => { if (session === generation) pending = undefined })
                const result = await pending
                if (session !== generation) throw new ApiFailure(0, 'STALE')
                if (!result.ok) {
                    if (result.status !== 401) throw new ApiFailure(result.status)
                    reset()
                    expire()
                    return response
                }
                refreshed = revision + 1
            }
            if (options?.method !== 'GET' && !new Headers(options?.headers).has('Idempotency-Key')) {
                return response
            }
            const retry = await request(url, options)
            if (session !== generation) throw new ApiFailure(0, 'STALE')
            if (retry.status === 401) {
                reset()
                expire()
            }
            return retry
        }
    })
    return { api, reset }
}

export function useApi(): ReturnType<typeof createClient>['api'] {
    return useNuxtApp().$holder.api
}
