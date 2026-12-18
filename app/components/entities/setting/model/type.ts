type Entities = 'project' |  'cashbox';

type Group = {
    id: number
    code: string
    title: string
    description: string
}

export type Value = string | number | boolean

type Setting = {
    groupId: number
    id: number
    code: string
    title: string
    description: string
    type: string
    values: unknown[] | null
    value: unknown
    isRequired: boolean
    isDisabled: boolean
}

export type {
    Entities,
    Group,
    Setting
}
