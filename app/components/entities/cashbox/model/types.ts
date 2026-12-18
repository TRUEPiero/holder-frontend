type Cashbox = {
    id: number
    title: string
    description: string
    balance: string
}

type ExternalCashbox = {
    id: number
    title: string
}

type CreateData = {
    title: string,
    description?: string
}

type UpdateData = {
    title?: string,
    description?: string
}

export type {
    Cashbox,
    ExternalCashbox,
    CreateData,
    UpdateData
}
