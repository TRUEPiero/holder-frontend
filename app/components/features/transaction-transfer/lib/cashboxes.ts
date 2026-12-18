import { type Cashbox, type ExternalCashbox } from '~/components/entities/cashbox'
import { type TransferType } from '~/components/entities/transaction'

export function validPair(boxes: Cashbox[], from: number, to: number) {
    return from !== to && [from, to].every(id => id === 0 || boxes.some(box => box.id === id))
}

export function useCashboxes(cashboxes: () => Cashbox[]) {
    const { t } = useI18n();

    const fromId = ref<number>(0);
    const toId = ref<number>(0);

    const all = computed<(Cashbox | ExternalCashbox)[]>(() => {
        return [
            { id: 0, title: t('transaction.transfer.form.external_cashbox') },
            ...cashboxes()
        ]
    })

    const fromItems = computed(() => all.value.filter((i) => i.id !== toId.value))
    const fromIndex = computed(() => fromItems.value.findIndex(i => i.id === fromId.value))

    const toItems = computed(() => all.value.filter((i) => i.id !== fromId.value))
    const toIndex = computed(() => toItems.value.findIndex(i => i.id === toId.value))

    const setActiveIds = (mode: TransferType, cashboxId: number) => {
        fromId.value = mode === 'expense' ? cashboxId : 0;
        toId.value = mode === 'income' ? cashboxId : 0;
    }

    const setFromId = (id: number) => { fromId.value = id }
    const setToId = (id: number) => { toId.value = id }

    return {
        fromId,
        toId,
        fromItems,
        toItems,
        fromIndex,
        toIndex,
        setActiveIds,
        setFromId,
        setToId
    } 
}
