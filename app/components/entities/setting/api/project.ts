import type { Setting, Value } from '../model/type'

export async function getSettings(eid: number) {
    const { data, error } = await useApi()({ entity: 'project' }).settings({ eid }).get()
    if (error) throw new ApiFailure(error.status, error.value.code)
    return data
}

export function changedFields(original: Setting[], fields: Setting[]) {
    const values = new Map(original.map(field => [field.id, field]))
    const changes: { id: number, value: Value }[] = []
    for (const { id, value } of fields) {
        const source = values.get(id)
        if (!source || source.isDisabled || source.value === value) continue
        if ((source.type === 'boolean' && typeof value === 'boolean') ||
            (source.type === 'string' && typeof value === 'string' && (!source.isRequired || value.trim())) ||
            (source.type === 'number' && typeof value === 'number' && Number.isSafeInteger(value)) ||
            (source.type === 'float' && typeof value === 'number' && Number.isFinite(value))) {
            changes.push({ id, value })
        }
    }
    return changes
}

export async function updateSettings(eid: number, settings: ReturnType<typeof changedFields>) {
    const { data, error } = await useApi()({ entity: 'project' }).settings({ eid }).patch({ settings })
    if (error) throw new ApiFailure(error.status, error.value.code)
    return data
}
