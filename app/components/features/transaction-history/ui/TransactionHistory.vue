<script setup lang="ts">
import { repeatDraft, type TransferIntent } from '~/components/entities/transaction'
import { listMembers } from '~/components/entities/membership'
import HistoryExport from './HistoryExport.vue'
import { instant } from '~/utils/instant'
import { cancelTransaction, getByCashbox, getTags, type HistoryFilter } from '~/components/entities/transaction'
import CalendarField from '~/components/shared/ui/CalendarField.vue'
import { formatCurrency } from '~/utils/formatCurrency'
import { ApiFailure } from '~/composables/api'
import { dateBounds, localDay, periods, type Period } from '../lib/period'

const props = defineProps<{ projectId: number, cashboxId: number }>()
type Entry = Awaited<ReturnType<typeof getByCashbox>>['data'][number]
const { t, locale } = useI18n()
const toast = useToast()
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
const boxes = useCashboxStore()
const project = useProjectStore()
const rows = ref<Entry[]>([])
const tags = ref<{ label: string, value: number }[]>([])
const tag = ref(0)
const period = ref<Period>('anytime')
const options = computed(() => periods.map(value => ({ value, label: t('activity.' + value) })))
const today = localDay(new Date())
const start = ref(today.slice(0, 8) + '01')
const end = ref(today)
const invalid = computed(() => period.value === 'custom' && start.value > end.value)
const dateLabel = computed(() => new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'long', year: 'numeric' }))
const timeLabel = computed(() => new Intl.DateTimeFormat(locale.value, { timeStyle: 'short' }))
const days = computed(() => {
    const groups = new Map<string, Entry[]>()
    for (const row of rows.value) {
        const label = dateLabel.value.format(instant(row.createdAt))
        const entries = groups.get(label)
        if (entries) entries.push(row)
        else groups.set(label, [row])
    }
    return groups
})
const cursor = ref<string>()
const failure = ref('')
const loading = ref(false)
const details = ref<Entry>()
const emit = defineEmits<{ repeat: [draft: TransferIntent] }>()
const draft = computed(() => {
    if (!details.value || !project.canEdit || boxes.pending || project.id !== props.projectId) return
    return repeatDraft(props.projectId, details.value, boxes.cashboxes, tags.value)
})

function repeat() {
    if (!draft.value) return
    emit('repeat', draft.value)
    details.value = undefined
}

function accountName(id: number | null) {
    if (id === null) return t('look.external')
    const box = boxes.cashboxes.find(item => item.id === id)
    return box ? box.title + ' #' + id : t('plan.cashbox') + ' #' + id
}

const author = ref('')
const user = useUserStore()

async function inspect(row: Entry) {
    details.value = row
    author.value = ''
    if (user.user?.id === row.authorId) {
        author.value = user.user.name
        return
    }
    const generation = project.generation
    // Membership is optional. The history itself always supplies the author ID.
    const members = await listMembers(props.projectId).catch(() => [])
    if (alive && generation === project.generation && details.value?.id === row.id) {
        author.value = members.find(member => member.userId === row.authorId)?.name ?? ''
    }
}
const selected = ref<Entry>()
watch(() => project.isOwner, owner => { if (!owner) selected.value = undefined })
const saving = ref(false)
const cancelError = ref('')
const keys = new Map<number, string>()
const filter = shallowRef<Omit<HistoryFilter, 'cursor'>>({})
let revision = 0
let alive = true

async function load(more = false) {
    if (invalid.value) return
    const current = ++revision
    failure.value = ''
    loading.value = true
    if (!more) {
        details.value = undefined
        rows.value = []
        cursor.value = undefined
    }
    try {
        const page = await getByCashbox(props.cashboxId, props.projectId, {
            ...filter.value, ...(more && cursor.value ? { cursor: cursor.value } : {})
        })
        if (current !== revision || !alive) return
        const seen = new Set(rows.value.map(row => row.id))
        rows.value.push(...page.data.filter(row => !seen.has(row.id)))
        cursor.value = page.nextCursor ?? undefined
    } catch (error) {
        if (current === revision) failure.value = failureKey(error)
    } finally {
        if (current === revision) loading.value = false
    }
}

function apply() {
    const bounds = dateBounds(period.value, start.value, end.value, new Date())
    if (!bounds) {
        revision++
        loading.value = false
        rows.value = []
        cursor.value = undefined
        failure.value = ''
        return
    }
    filter.value = { ...bounds, ...(tag.value ? { tag: tag.value } : {}) }
    void load()
}

watch([period, tag, start, end], apply)

function reset() {
    period.value = 'anytime'
    tag.value = 0
    start.value = today.slice(0, 8) + '01'
    end.value = today
}

async function reverse() {
    const row = selected.value
    if (!project.isOwner || !row || saving.value || row.cancellationStatus !== 'active') return
    saving.value = true
    const key = keys.get(row.id) ?? crypto.randomUUID()
    keys.set(row.id, key)
    cancelError.value = ''
    const scope = boxes.revisions
    try {
        const ids = await cancelTransaction(props.projectId, props.cashboxId, row.id, key)
        if (scope !== boxes.revisions) return
        selected.value = undefined
        await boxes.refresh(props.projectId, ids)
    } catch (error) {
        if (scope !== boxes.revisions) return
        if (error instanceof ApiFailure && error.status >= 400 && error.status < 500 && error.status !== 409) {
            cancelError.value = failureKey(error)
            return
        }
        selected.value = undefined
        if (alive) toast.add({ title: t('activity.verify'), color: 'warning' })
        await boxes.refresh(props.projectId, boxes.cashboxes.map(box => box.id))
    } finally {
        saving.value = false
        if (alive && !selected.value) void load()
    }
}

onMounted(async () => {
    void load()
    try {
        const result = await getTags(props.projectId)
        tags.value = result.data.flatMap(item => item.id && item.title ? [{ value: item.id, label: item.title }] : [])
    } catch (error) {
        if (alive) toast.add({ title: t(failureKey(error)), color: 'error' })
    }
})
watch(() => boxes.active, () => { if (!saving.value && boxes.activeId === props.cashboxId) void load() })
onBeforeUnmount(() => { alive = false })
</script>

<template>
    <section class="History">
        <header class="history-head">
            <h3 class="font-semibold">{{ t('activity.title') }}</h3>
            <div class="flex items-center gap-1">
                <HistoryExport :pid="projectId" :cid="cashboxId" :filter="filter"
                    :tag-label="tags.find(item => item.value === tag)?.label"
                    :disabled="invalid || saving || !!failure || (loading && !rows.length)" />
                <UButton icon="i-lucide-refresh-cw" variant="ghost" color="neutral" :aria-label="t('activity.refresh')"
                    :loading="loading" :disabled="invalid" @click="apply" />
            </div>
        </header>
        <div class="history-filters">
            <USelect v-model="period" icon="i-lucide-calendar-days" variant="none" :content="{ position: 'popper', sideOffset: 6, align: 'start' }" :items="options"
                :aria-label="t('activity.period')" />
            <USelect v-model="tag" icon="i-lucide-tag" variant="none" :content="{ position: 'popper', sideOffset: 6, align: 'start' }" :aria-label="t('activity.tag')"
                :items="[{ value: 0, label: t('activity.tags') }, ...tags]" />
            <UButton v-if="period !== 'anytime' || tag" class="reset" variant="link" icon="i-lucide-x" @click="reset">
                {{ t('activity.reset') }}
            </UButton>
        </div>
        <div v-if="period === 'custom'" class="history-range">
            <CalendarField v-model="start" :label="t('summary.from')" :max="today" />
            <CalendarField v-model="end" :label="t('summary.to')" :max="today" />
            <span class="text-sm text-muted">{{ zone }}</span>
        </div>
        <p v-if="invalid" role="alert">{{ t('activity.range') }}</p>
        <div v-for="[day, entries] in days" :key="day" class="history-day">
            <h4>{{ day }}</h4>
            <article v-for="row in entries" :key="row.id" class="entry" :class="[row.type, row.cancellationStatus]">
                <span class="direction" aria-hidden="true">
                    <UIcon :name="row.type === 'income' ? 'i-lucide-arrow-down-left' : 'i-lucide-arrow-up-right'" />
                </span>
                <div class="details">
                    <UButton variant="link" color="neutral" class="p-0 text-left font-semibold wrap-anywhere"
                        :aria-label="t('reuse.details') + ' #' + row.id" @click="inspect(row)">
                        {{ row.description || row.tag?.title || t('activity.' + row.type) }}
                    </UButton>
                    <div class="metadata">
                        <span v-if="row.description || row.tag?.title" class="kind">{{ t('activity.' + row.type) }}</span>
                        <time :datetime="new Date(instant(row.createdAt)).toISOString()">{{ timeLabel.format(instant(row.createdAt)) }}</time>
                        <span v-if="row.classification?.category">{{ row.classification.category.title }}</span>
                        <span v-if="row.description && row.tag?.title">{{ row.tag.title }}</span>
                        <span v-if="row.cancellationStatus !== 'active'">#{{ row.id }} · {{ t('activity.' + row.cancellationStatus) }} #{{ row.originalId ?? row.compensationId }}</span>
                    </div>
                </div>
                <strong class="amount" :class="{ wide: row.amount.length > 15 }">
                    {{ row.type === 'income' ? '+' : '−' }}{{ formatCurrency(row.amount, locale) }}
                    <small v-if="/\.\d{3,}/.test(row.amount)">({{ row.amount }} RUB)</small>
                </strong>
                <UButton v-if="project.isOwner && row.cancellationStatus === 'active'" variant="ghost" color="neutral" icon="i-lucide-undo-2"
                    class="undo" :aria-label="t('activity.undo') + ' #' + row.id" :title="t('activity.undo') + ' #' + row.id"
                    :disabled="saving" @click="selected = row; cancelError = ''" />
            </article>
        </div>
        <p v-if="failure" role="alert">{{ t(failure) }}</p>
        <p v-else-if="!rows.length && !loading && !invalid" class="py-4 text-sm text-muted">{{ t('activity.empty') }}</p>
        <UButton v-if="cursor" variant="link" :loading="loading" @click="load(true)">{{ t('activity.more') }}</UButton>
        <UModal :open="!!details" :title="t('reuse.details') + ' #' + details?.id" @update:open="details = undefined">
            <template #body>
                <div v-if="details" class="space-y-3 wrap-anywhere">
                    <p class="text-xl font-bold">
                        {{ details.type === 'income' ? '+' : '−' }}
                        {{ /\.\d{3}/.test(details.amount) ? details.amount + ' RUB' : formatCurrency(details.amount, locale) }}
                    </p>
                    <p class="text-sm text-muted">{{ dateLabel.format(instant(details.createdAt)) }} · {{ timeLabel.format(instant(details.createdAt)) }} · {{ zone }}</p>
                    <template v-if="details.operationKind && details.operationKind !== 'unknown'">
                        <p>{{ t('look.from') }} · {{ accountName(details.sourceCashboxId) }}</p>
                        <p>{{ t('look.to') }} · {{ accountName(details.destinationCashboxId) }}</p>
                    </template>
                    <p v-else>{{ t('plan.cashbox') }} · {{ boxes.active?.title }} #{{ details.cashboxId }}</p>
                    <p>{{ t('reuse.author') }} · {{ author }} #{{ details.authorId }}</p>
                    <p v-if="details.description">{{ details.description }}</p>
                    <p v-if="details.classification?.category">{{ t('catalog.label') }} · {{ details.classification.category.title }}</p>
                    <p v-if="details.classification?.tags.length || details.tag">
                        {{ t('transaction.transfer.form.tag') }} · {{ details.classification?.tags.map(tag => tag.title).join(', ') || details.tag?.title }}
                    </p>
                    <UBadge variant="soft">{{ t(details.cancellationStatus === 'active' ? 'reuse.active' : 'activity.' + details.cancellationStatus) }}
                        <span v-if="details.originalId || details.compensationId"> #{{ details.originalId ?? details.compensationId }}</span>
                    </UBadge>
                    <div v-if="draft">
                        <UButton icon="i-lucide-repeat" @click="repeat">{{ t('repeatOperation') }}</UButton>
                    </div>
                </div>
            </template>
        </UModal>
        <UModal v-if="project.isOwner" :open="!!selected" :title="t('activity.undo')" :dismissible="!saving" :close="!saving" @update:open="selected = undefined">
            <template #body>
                <p v-if="selected">#{{ selected.id }} · {{ formatCurrency(selected.amount, locale) }}</p>
                <p class="my-3">{{ t('activity.warning') }}</p>
                <p v-if="cancelError" role="alert">{{ t(cancelError) }}</p>
                <UButton color="error" :loading="saving" @click="reverse">{{ t('activity.undo') }}</UButton>
            </template>
        </UModal>
    </section>
</template>

<style scoped lang="scss" src="~/assets/css/components/feature/transaction/history.scss"></style>
