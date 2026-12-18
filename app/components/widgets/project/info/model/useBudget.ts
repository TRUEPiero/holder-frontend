import { computed, onMounted, ref, watch } from 'vue'
import { getActiveBudget, getBudgetHistory, type BudgetPeriod, type BudgetSnapshot } from '~/components/entities/budget'
import { useRequest } from '~/composables/request'

export function useBudget(pid: number, cid: number) {
    const boxes = useCashboxStore()
    const project = useProjectStore()
    const users = useUserStore()
    const generation = project.generation
    const user = users.user?.id
    const current = () => user != null && users.user?.id === user && generation === project.generation
        && project.id === pid && boxes.active?.id === cid
    const active = ref<BudgetSnapshot | null>()
    const history = ref<BudgetPeriod[]>()
    const expanded = ref(false)
    const limit = ref(5)
    const denied = ref(false)
    const read = useRequest()
    const list = useRequest()
    const uncertain = computed(() => boxes.stale.includes(cid) || !!(boxes.pending
        && [boxes.pending.from, boxes.pending.to].includes(cid) && boxes.outcome !== 'sending'))

    function forbid() {
        denied.value = true
        active.value = history.value = undefined
    }

    async function refresh() {
        if (!current() || denied.value) return
        const revision = boxes.revisions[cid]
        active.value = undefined
        const result = await read.run(() => getActiveBudget(pid, cid))
        if (!current() || denied.value || revision !== boxes.revisions[cid]) return
        if (read.failure.value?.status === 403) return forbid()
        if (result !== undefined) active.value = result
    }

    let historyVersion = 0
    async function periods(force = false) {
        if (!current() || denied.value || (!force && (history.value || list.loading.value))) return
        history.value = undefined
        const version = ++historyVersion
        const result = await list.run(() => getBudgetHistory(pid, cid))
        if (version !== historyVersion || !current() || denied.value) return
        if (list.failure.value?.status === 403) return forbid()
        if (result) history.value = result
    }

    function reconcile(showHistory = false) {
        history.value = undefined
        historyVersion++
        limit.value = 5
        if (showHistory) expanded.value = true
        if (expanded.value || list.loading.value) void periods(true)
        void refresh()
    }

    onMounted(refresh)
    // Revisions change before fetch. The account reference changes after successful refresh.
    watch(() => boxes.revisions[cid], () => { active.value = undefined }, { flush: 'sync' })
    watch(() => boxes.active, () => { if (current()) void refresh() })
    const insights = computed(() => current() && !uncertain.value ? active.value?.insights : undefined)
    return { isCurrent: current, active, insights, history, expanded, limit, denied, uncertain, refresh, periods, reconcile,
        loading: read.loading, failure: read.failure, listing: list.loading, listFailure: list.failure }
}
