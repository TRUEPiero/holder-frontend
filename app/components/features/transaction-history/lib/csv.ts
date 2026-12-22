import { getByCashbox, type HistoryFilter } from '~/components/entities/transaction'
import { ApiFailure } from '~/composables/api'
import { instant } from '~/utils/instant'

type Entry = Awaited<ReturnType<typeof getByCashbox>>['data'][number]
export type ExportFilter = Omit<HistoryFilter, 'cursor'>
const header = 'id,createdAt,direction,amount,tag,description,status\r\n'

function textCell(text: string | null | undefined) {
    const value = text ?? ''
    // CSV quotes alone do not stop spreadsheet applications evaluating formulas.
    const unsafe = /^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(value)
    return '"' + (unsafe ? "'" : '') + value.replaceAll('"', '""') + '"'
}

function line(row: Entry) {
    if (!Number.isSafeInteger(row.id) || row.id <= 0 || !['income', 'expense'].includes(row.type)) {
        throw new ApiFailure(500)
    }
    const timestamp = new Date(instant(row.createdAt)).toISOString().replace('Z', '+00:00')
    return [
        row.id, timestamp, row.type, row.amount, textCell(row.tag?.title),
        textCell(row.description), row.cancellationStatus
    ].join(',') + '\r\n'
}

export async function exportHistory(pid: number, cid: number, filter: ExportFilter,
    signal: AbortSignal, progress: (count: number) => void) {
    const snapshot = {
        ...(filter.start && { start: new Date(filter.start.getTime()) }),
        ...(filter.end && { end: new Date(filter.end.getTime()) }),
        ...(filter.tag && { tag: filter.tag })
    }
    const cursors = new Set<string>()
    const ids = new Set<number>()
    const parts: BlobPart[] = ['\uFEFF', header]
    let cursor: string | undefined
    do {
        signal.throwIfAborted()
        const page = await getByCashbox(cid, pid, { ...snapshot, ...(cursor && { cursor }) }, signal)
        signal.throwIfAborted()
        const next = page.nextCursor
        if (next !== null) {
            if (typeof next !== 'string' || !next || !page.data.length || cursors.has(next)) {
                throw new ApiFailure(500, 'INVALID_HISTORY_CURSOR')
            }
            cursors.add(next)
        }
        let chunk = ''
        for (const row of page.data) {
            if (ids.has(row.id)) continue
            chunk += line(row)
            ids.add(row.id)
        }
        if (!chunk && next !== null) throw new ApiFailure(500, 'INVALID_HISTORY_CURSOR')
        parts.push(chunk)
        progress(ids.size)
        cursor = next ?? undefined
    } while (cursor)
    signal.throwIfAborted()
    return new Blob(parts, { type: 'text/csv;charset=utf-8' })
}

export function downloadHistory(file: Blob, pid: number, cid: number) {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = `holder-${pid}-${cid}-${new Date().toISOString().slice(0, 10)}.csv`
    try {
        document.body.append(link)
        link.click()
    } finally {
        link.remove()
        setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    }
}
