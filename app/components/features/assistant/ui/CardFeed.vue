<script setup lang="ts">
import { feedback, getCard, listCards, outcome, topics, useAssistantRequest, type Card,
    type CategoryOption, type Feed, type Feedback, type Filters } from '~/components/entities/assistant'
import CalendarField from '~/components/shared/ui/CalendarField.vue'
import Facts from './Facts.vue'

const props = defineProps<{ pid: number, feed: Feed, categories: CategoryOption[], initial?: string }>()
const { t, locale } = useI18n()
const { run, write, busy, error, status } = useAssistantRequest()
const advice = computed(() => props.feed === 'recommendations')
const rows = ref<Card[]>([])
const topic = ref(props.initial ?? '')
const state = ref('')
const category = ref(0)
const filterDates = ref(false)
const today = new Date().toISOString().slice(0, 10)
const from = ref(today.slice(0, 8) + '01')
const to = ref(today)
const cursor = ref<string | null>(null)
const seen = new Set<string>()
const detail = shallowRef<Card>()
const evidence = ref<Card>()
const result = ref<unknown>()
const variant = ref<number>()
const days = ref(7)
const labels = (keys: string[]) => [{ label: t('ai.any'), value: 'any' },
    ...keys.map(value => ({ value, label: t('ai.' + value) }))]
const topicIcons: Record<string, string> = {
    A01: 'i-lucide-trending-up', A02: 'i-lucide-receipt', A03: 'i-lucide-shopping-cart',
    A04: 'i-lucide-triangle-alert', A05: 'i-lucide-piggy-bank', A06: 'i-lucide-search',
    A07: 'i-lucide-calendar-days', A08: 'i-lucide-wallet', A09: 'i-lucide-chart-column',
    A10: 'i-lucide-chart-pie', D01: 'i-lucide-copy'
}
const caption = (row: Card) => t('ai.' + (row.code ?? row.topic))
const categoryName = (id?: number | null) => id ? props.categories.find(row => row.value === id)?.label ?? '#' + id : ''
let applied: Filters = {}

async function load(more = false) {
    if (busy.value) return
    if (!more) {
        rows.value = []
        seen.clear()
        cursor.value = null
        const selected = topic.value === 'any' ? '' : topic.value
        applied = {
            ...(advice.value ? { topic: selected || undefined, status: state.value === 'any' ? undefined : state.value || undefined }
                : { code: selected || undefined }),
            categoryId: category.value || undefined,
            ...(filterDates.value ? { from: from.value + 'T00:00:00.000Z', to: to.value + 'T23:59:59.999Z' } : {})
        }
    }
    const page = await run(() => listCards(props.pid, props.feed, applied, cursor.value ?? undefined))
    if (!page || page.nextCursor && seen.has(page.nextCursor)) {
        if (page) error.value = 'ai.conflict'
        if (page || [403,409].includes(status.value)) rows.value = []
        cursor.value = null
        return
    }
    const ids = new Set(rows.value.map(row => row.id))
    for (const row of page.data) {
        if (!ids.has(row.id)) rows.value.push(row)
        ids.add(row.id)
    }
    cursor.value = page.nextCursor
    if (cursor.value) seen.add(cursor.value)
}

async function react(action: Feedback['action']) {
    const row = detail.value
    if (!row?.version || busy.value || !row.actions?.includes(action)) return
    const input: Feedback = { action, version: row.version }
    if (action === 'snooze') input.days = days.value
    if (action === 'accept' && variant.value !== undefined) input.variant = variant.value
    const response = await write([row.id, input], key => feedback(props.pid, row.id, input, key))
    if (!response) {
        detail.value = undefined
        return
    }
    const merged = { ...row, version: response.version, status: response.status, outcome: response.outcome,
        actions: action === 'accept' ? ['hide'] : row.actions }
    rows.value = rows.value.map(item => item.id === row.id ? merged : item)
    detail.value = merged
    if (action === 'accept') result.value = response.outcome
    if (action === 'hide' || action === 'snooze') {
        detail.value = undefined
        rows.value = rows.value.filter(item => item.id !== row.id)
    }
}

let trigger: HTMLElement | null = null
watch(detail, async (current, previous) => {
    if (current || !previous) return
    await nextTick()
    if (trigger?.isConnected) trigger.focus({ preventScroll: true })
})

async function open(id: string, event: MouseEvent) {
    trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
    if (busy.value) return
    evidence.value = undefined
    result.value = undefined
    variant.value = undefined
    const item = await run(() => getCard(props.pid, props.feed, id))
    if (!item) return
    detail.value = item
    if (!advice.value) return
    if (item.status === 'new') await react('view')
    if (!detail.value) return
    if (item.insightId) evidence.value = await run(() => getCard(props.pid, 'insights', item.insightId ?? ''))
    if (item.status === 'accepted') result.value = await run(() => outcome(props.pid, id))
}
watch(status, code => {
    if (code === 403 || code === 401) {
        detail.value = undefined
        rows.value = []
    }
})
onMounted(() => load())
</script>

<template>
    <section class="space-y-4">
        <details class="AssistantDisclosure" :open="!!initial">
            <summary>
                <UIcon name="i-lucide-sliders-horizontal" />{{ t('ai.filters') }}
                <UIcon name="i-lucide-chevron-down" />
            </summary>
            <fieldset :disabled="busy" class="AssistantFilters">
                <UFormField :label="t('ai.topic')">
                    <USelect :model-value="topic || 'any'" :items="labels(topics)" @update:model-value="topic = $event" />
                </UFormField>
                <UFormField v-if="advice" :label="t('ai.status')">
                    <USelect :model-value="state || 'any'" :items="labels(['new','viewed','accepted','snoozed','hidden'])" @update:model-value="state = $event" />
                </UFormField>
                <UFormField :label="t('ai.category')" class="min-w-0">
                    <USelectMenu variant="none" v-model="category" value-key="value" :items="[{ label: t('ai.any'), value: 0 }, ...categories]" class="AssistantSelect w-full" />
                </UFormField>
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <UCheckbox v-model="filterDates" :label="t('ai.period') + ' UTC'" />
                    <UButton :disabled="filterDates && from > to" @click="load()">{{ t('summary.apply') }}</UButton>
                </div>
                <template v-if="filterDates">
                    <CalendarField v-model="from" :label="t('ai.from')" :max="today" />
                    <CalendarField v-model="to" :label="t('ai.to')" :max="today" />
                </template>
            </fieldset>
        </details>
        <p v-if="busy" role="status">{{ t('ai.loading') }}</p>
        <p v-if="error" role="alert">{{ t(error) }} <UButton variant="link" @click="load()">{{ t('ai.retry') }}</UButton></p>
        <p v-else-if="!rows.length && !busy" class="text-muted">{{ t('ai.empty') }}</p>
        <div v-if="rows.length" class="AssistantFeed">
            <button v-for="row in rows" :key="row.id" type="button" class="AssistantRow" aria-haspopup="dialog"
                :disabled="busy" @click="open(row.id, $event)">
                <UIcon :name="topicIcons[row.code ?? row.topic ?? ''] ?? 'i-lucide-lightbulb'" />
                <span class="min-w-0 flex-1">
                    <strong class="block font-semibold">{{ caption(row) }}</strong>
                    <small v-if="row.categoryId" class="block text-muted">{{ categoryName(row.categoryId) }}</small>
                </span>
                <span v-if="row.status" class="text-right">
                    <UBadge variant="soft">{{ t('ai.' + row.status) }}</UBadge>
                    <small v-if="row.score != null" class="block text-muted">{{ t('ai.score') }} {{ row.score }}</small>
                </span>
                <UIcon class="shrink-0" name="i-lucide-chevron-right" />
            </button>
        </div>
        <UButton v-if="cursor" :loading="busy" variant="soft" @click="load(true)">{{ t('ai.more') }}</UButton>
        <UModal v-if="detail" open :title="caption(detail)" :dismissible="!busy" :close="!busy" @update:open="detail = undefined">
            <template #body>
                <div class="space-y-4 wrap-anywhere">
                    <p v-if="error" role="alert">{{ t(error) }}</p>
                    <p v-if="detail.status">{{ t('ai.' + detail.status) }} · {{ t('ai.expiresAt') }} {{ detail.expiresAt?.toLocaleDateString(locale) }}</p>
                    <p v-if="['D01','A06'].includes(detail.topic ?? detail.code ?? '')">{{ t('ai.caution') }}</p>
                    <p v-if="['A01','A02','A03'].includes(detail.topic ?? detail.code ?? '')" class="text-sm text-muted">{{ t('ai.withoutPrice') }}</p>
                    <Facts v-if="detail.snapshot" :value="detail.snapshot" />
                    <Facts v-if="detail.evidence || evidence" :value="detail.evidence ?? evidence?.evidence" />
                    <details v-if="detail.scoreParts" class="AssistantDisclosure"><summary><UIcon name="i-lucide-chart-column" />{{ t('ai.scoreParts') }}<UIcon name="i-lucide-chevron-down" /></summary><p>{{ t('ai.scoreHelp') }}</p><Facts :value="detail.scoreParts" /></details>
                    <template v-if="detail.variants?.length">
                        <button v-for="(item, i) in detail.variants" :key="i" :aria-pressed="variant === i"
                            class="w-full rounded-xl bg-muted p-3 text-left aria-pressed:ring-2 aria-pressed:ring-primary"
                            :disabled="busy || detail.status === 'accepted'" @click="variant = i">
                            {{ t('ai.variant') }} {{ i + 1 }}<Facts :value="item" />
                        </button>
                    </template>
                    <div v-if="result"><p class="text-sm text-muted">{{ t('ai.beforeAfter') }}</p><h3>{{ t('ai.outcome') }}</h3><Facts :value="result" /></div>
                    <div class="flex flex-wrap items-center justify-end gap-2">
                        <UButton v-if="detail.actions?.includes('accept')" :disabled="busy || detail.topic === 'A05' && variant === undefined"
                            @click="react('accept')">{{ t('ai.accept') }}</UButton>
                        <template v-if="detail.actions?.includes('snooze')">
                            <USelect v-model="days" :disabled="busy" :items="[1,7,30].map(value => ({ value, label: t('ai.days') + ': ' + value }))" :aria-label="t('ai.snoozeFor')" />
                            <UButton variant="soft" :disabled="busy" @click="react('snooze')">{{ t('ai.snooze') }}</UButton>
                        </template>
                        <UButton v-if="detail.actions?.includes('hide')" variant="ghost" :disabled="busy" @click="react('hide')">{{ t('ai.hide') }}</UButton>
                    </div>
                </div>
            </template>
        </UModal>
    </section>
</template>
