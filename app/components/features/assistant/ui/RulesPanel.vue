<script setup lang="ts">
import { localDate, ruleApi, useAssistantRequest, type Draft, type Payload, type Catalog,
    type CategoryOption, type Preview, type RuleVersion } from '~/components/entities/assistant'
import { countLeaves, validRule, validRange } from '../rules'
import CalendarField from '~/components/shared/ui/CalendarField.vue'
import RuleCondition from './RuleCondition.vue'
import Facts from './Facts.vue'

const props = defineProps<{ pid: number, manager: boolean, financial: boolean, zone: string, categories: CategoryOption[] }>()
const emit = defineEmits<{ published: [] }>()
const api = ruleApi(props.pid)
const { t, te, locale } = useI18n()
const { run, write, busy, error, status } = useAssistantRequest()
const active = ref<RuleVersion>()
const versions = ref<RuleVersion[]>([])
const cursor = ref<string | null>(null)
const catalog = ref<Catalog>()
const draft = ref<Draft>()
const payload = ref<Payload>()
const viewed = ref<RuleVersion>()
const preview = shallowRef<Preview>()
const draftId = ref('')
const sharedPreview = ref('')
const reason = ref('')
const ack = ref(false)
const published = ref(false)
const code = ref('A01')
const template = ref('category_growth')
const from = ref(localDate(props.zone,-28))
const to = ref(localDate(props.zone,-1))
const max = localDate(props.zone,-1)
const validPeriod = computed(() => from.value <= to.value && to.value <= max && Date.parse(to.value) - Date.parse(from.value) < 90 * 86400000)
const dirty = computed(() => JSON.stringify(payload.value) !== JSON.stringify(draft.value?.payload))
const valid = computed(() => {
    const data = payload.value
    const schema = catalog.value
    if (!data || !schema) return false
    return data.customRules.length <= 20 && data.customRules.every(rule => validRule(rule, schema))
        && new Set(data.customRules.map(rule => rule.key)).size === data.customRules.length
        && Object.entries(data.overrides).every(([name, values]) =>
            Object.entries(schema.catalog[name] ?? {}).every(([field, range]) =>
                !(field in values) || validRange(values[field], range)))
})
const label = (name: string) => te('ai.' + name) ? t('ai.' + name) : name
const uuid = (value: string) => /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)
function invalidate() {
    preview.value = undefined
    sharedPreview.value = reason.value = ''
    ack.value = false
}
watch([payload, from, to], invalidate, { deep: true, flush: 'sync' })
watch(status, value => {
    if (value === 409) invalidate()
    if ([401,403].includes(value)) {
        draft.value = viewed.value = active.value = undefined
        payload.value = catalog.value = undefined
        versions.value = []
        invalidate()
    }
})

async function history(more = false) {
    const page = await run(() => api.versions(more ? cursor.value ?? undefined : undefined))
    if (!page) return
    versions.value = more ? [...versions.value, ...page.data] : page.data
    cursor.value = page.nextCursor
}
async function load() {
    if (props.financial) {
        const data = await run(() => Promise.all([api.catalog(), api.active()]))
        if (!data) return
        catalog.value = data[0]
        active.value = data[1]
    }
    if (props.manager) await history()
}
function edit(value?: Draft) {
    if (!value) return
    draft.value = value
    draftId.value = value.id
    payload.value = structuredClone(value.payload)
    viewed.value = undefined
    published.value = false
}
async function create(version?: number) {
    edit(await write(['create', version], key => version === undefined ? api.create(key) : api.restore(version, key)))
}
async function reload() {
    if (uuid(draftId.value)) edit(await run(() => api.load(draftId.value)))
}
async function remove() {
    const item = draft.value
    if (!item) return
    if (await write(['remove', item.id, item.revision], key => api.remove(item.id, item.revision, key))) {
        draft.value = payload.value = undefined
        draftId.value = ''
    }
}
function override(field: string, value: number | boolean | undefined) {
    const data = payload.value
    if (!data) return
    const values = data.overrides[code.value] ??= {}
    if (value === undefined) delete values[field]
    else values[field] = value
    if (!Object.keys(values).length) delete data.overrides[code.value]
}
function addRule() {
    const data = payload.value
    const scope = catalog.value?.templates[template.value]
    if (!data || !scope || data.customRules.length >= 20) return
    const metric = Object.keys(catalog.value?.metrics[scope] ?? {})[0]
    if (!metric) return
    data.customRules.push({
        key: 'rule-' + crypto.randomUUID().slice(0,8), enabled: true, scope, template: template.value,
        period: scope === 'budget' ? 'currentBudget' : 'month', priority: 50, cooldownDays: 7, categoryIds: [],
        condition: { metric, op: 'gt', value: catalog.value?.metrics[scope]?.[metric] === 'integer' ? 0 : '0' }
    })
}
async function save() {
    if (!draft.value || !payload.value || !valid.value) return
    const { id, revision } = draft.value
    const body = { ...structuredClone(toRaw(payload.value)), revision }
    edit(await write(['save',id,body], key => api.save(id, body, key)))
}
async function check() {
    if (!draft.value || dirty.value || !validPeriod.value || !props.financial) return
    invalidate()
    const { id, revision } = draft.value
    const body = { revision, zone: props.zone, from: from.value, to: to.value }
    preview.value = await write(['preview',id,body], key => api.preview(id, body, key))
}
async function publish() {
    const item = draft.value
    const proof = preview.value
    const previewId = proof?.previewId ?? sharedPreview.value
    if (!item || dirty.value || !uuid(previewId) || !reason.value.trim() || (!proof || proof.noData) && !ack.value) return
    if (proof && +proof.expiresAt <= Date.now()) {
        invalidate()
        error.value = 'ai.conflict'
        return
    }
    const body = { revision: item.revision, expectedActiveVersion: item.baseVersion, reason: reason.value.trim(),
        previewId, acknowledgeNoData: ack.value }
    const result = await write(['publish',item.id,body], key => api.publish(item.id, body, key))
    if (result) {
        draft.value = payload.value = undefined
        draftId.value = ''
        published.value = true
        emit('published')
        await load()
    }
}
onMounted(load)
</script>

<template>
    <div class="max-w-[900px] space-y-4">
        <p v-if="busy" role="status">{{ t('ai.loading') }}</p>
        <p v-if="error" role="alert">{{ t(error) }} <UButton variant="link" @click="load">{{ t('ai.retry') }}</UButton></p>
        <p v-if="published" role="status">{{ t('ai.published') }}</p>
        <fieldset :disabled="busy" class="min-w-0 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 v-if="active" class="flex items-center gap-2 font-semibold">
                        {{ t('ai.active') }} <UBadge variant="soft">v{{ active.version }}</UBadge>
                    </h3>
                    <p class="mt-1 text-sm text-muted">{{ t('ai.rulesHint') }}</p>
                </div>
                <UButton v-if="manager && !draft" icon="i-lucide-plus" @click="create()">{{ t('ai.create') }}</UButton>
            </div>
            <template v-if="manager && !draft">
                <p v-if="!financial">{{ t('ai.sharedDraft') }}</p>
                <details class="AssistantDisclosure">
                    <summary><UIcon name="i-lucide-folder-open" />{{ t('ai.openDraft') }}<UIcon name="i-lucide-chevron-down" /></summary>
                    <div class="mt-2 flex flex-wrap items-end gap-2">
                        <UFormField class="min-w-0 grow" :label="t('ai.draftId')">
                            <UInput v-model="draftId" class="w-full" variant="subtle" />
                        </UFormField>
                        <UButton variant="soft" :disabled="!uuid(draftId)" @click="reload">{{ t('ai.load') }}</UButton>
                    </div>
                </details>
                <details class="AssistantDisclosure">
                    <summary><UIcon name="i-lucide-history" />{{ t('ai.versions') }}<UIcon name="i-lucide-chevron-down" /></summary>
                    <div class="flex flex-wrap gap-2 py-2">
                        <UButton v-for="number in [0,...versions.map(row => row.version)]" :key="number" variant="soft"
                            @click="async () => { viewed = await run(() => api.version(number)) }">v{{ number }}</UButton>
                        <UButton v-if="cursor" @click="history(true)">{{ t('ai.more') }}</UButton>
                    </div>
                    <div v-if="viewed" class="space-y-2">
                        <p v-if="viewed.reason">{{ viewed.reason }}</p>
                        <Facts v-if="Object.keys(viewed.payload.overrides).length || viewed.payload.customRules.length" :value="viewed.payload" />
                        <p v-else class="text-sm text-muted">{{ t('ai.defaultRules') }}</p>
                        <UButton variant="soft" icon="i-lucide-rotate-ccw" @click="create(viewed.version)">{{ t('ai.restore') }} · v{{ viewed.version }}</UButton>
                    </div>
                </details>
            </template>
            <div v-if="draft" class="flex flex-wrap items-center gap-2 rounded-xl bg-muted p-3">
                <div class="min-w-0 grow">
                    <strong>{{ t('ai.draft') }} #{{ draft.revision }}</strong>
                    <span class="ms-2 text-sm text-muted">v{{ draft.baseVersion }}</span>
                    <details class="AssistantDisclosure">
                        <summary>{{ t('ai.draftId') }}<UIcon name="i-lucide-chevron-down" /></summary>
                        <code class="select-all text-sm wrap-anywhere">{{ draft.id }}</code>
                    </details>
                </div>
                <UButton variant="ghost" icon="i-lucide-refresh-cw" @click="reload">{{ t('ai.retry') }}</UButton>
                <UButton variant="ghost" color="error" icon="i-lucide-trash-2" @click="remove">{{ t('ai.remove') }}</UButton>
            </div>
            <template v-if="catalog">
                <div class="flex flex-wrap items-center justify-between gap-3 border-t border-default pt-5">
                    <h3 class="font-semibold">{{ t('ai.ruleParameters') }}</h3>
                    <USelect v-model="code" class="w-full sm:w-80" :aria-label="t('ai.topic')" :items="Object.keys(catalog.catalog).map(value => ({ value, label: label(value) }))" />
                </div>
                <p v-if="['A01', 'A02', 'A03', 'A08'].includes(code)" class="max-w-3xl text-sm text-muted">
                    {{ t('ai.growthRuleHint') }}
                    <span v-if="code === 'A01'">{{ t('ai.growthThresholdHint') }}</span>
                </p>
                <div v-for="(limits,name) in catalog.catalog[code]" :key="name" class="RuleParameter">
                    <div>{{ label(name) }}<small v-if="payload" class="block text-muted">{{ limits.min }} – {{ limits.max }} · {{ t('ai.step') }} {{ limits.step }}</small></div>
                    <template v-if="payload">
                        <UInputNumber class="w-full min-w-0" variant="subtle" :aria-label="label(name)" :min="limits.min" :max="limits.max" :step="limits.step"
                            :model-value="Number(payload.overrides[code]?.[name] ?? limits.initial)" @update:model-value="override(name,$event)" />
                        <UButton variant="ghost" @click="override(name,undefined)">{{ t('ai.reset') }}</UButton>
                    </template>
                    <b v-else class="text-end tabular-nums">{{ active?.payload.overrides[code]?.[name] ?? limits.initial }}</b>
                </div>
                <template v-if="payload">
                    <UCheckbox :model-value="payload.overrides[code]?.enabled !== false" :label="t('ai.enabled')"
                        @update:model-value="override('enabled',$event === true)" />
                    <UFormField :label="t('ai.priority')"><UInputNumber :min="0" :max="100" :model-value="Number(payload.overrides[code]?.priority ?? 50)"
                        @update:model-value="override('priority',$event)" /></UFormField>
                    <h3 class="border-t border-default pt-5 font-semibold">{{ t('ai.customRules') }}</h3>
                    <div class="flex flex-wrap items-end gap-2">
                        <UFormField :label="t('ai.template')"><USelect v-model="template"
                            :items="Object.keys(catalog.templates).map(value => ({ value,label:label(value) }))" /></UFormField>
                        <UButton variant="soft" :disabled="payload.customRules.length >= 20" @click="addRule">{{ t('ai.addRule') }}</UButton>
                    </div>
                    <div v-for="(rule,i) in payload.customRules" :key="i" class="space-y-3 rounded-xl bg-muted p-3">
                        <h3>{{ label(rule.template) }}</h3>
                        <small>{{ t('ai.conditionHint') }}</small>
                        <div class="flex flex-wrap items-end gap-2">
                            <UFormField :label="t('ai.key')"><UInput v-model="rule.key" maxlength="48" /></UFormField>
                            <UFormField :label="t('ai.priority')"><UInputNumber v-model="rule.priority" :min="0" :max="100" /></UFormField>
                            <UFormField :label="t('ai.cooldown')"><UInputNumber v-model="rule.cooldownDays" :min="1" :max="90" /></UFormField>
                            <USelect v-if="rule.scope !== 'budget'" v-model="rule.period" :aria-label="t('ai.period')"
                                :items="['week','month'].map(value => ({ value, label:label(value) }))" />
                            <UCheckbox v-model="rule.enabled" :label="t('ai.enabled')" />
                        </div>
                        <USelectMenu v-if="rule.scope === 'category'" v-model="rule.categoryIds" :aria-label="t('ai.category')" multiple value-key="value" :items="categories" />
                        <RuleCondition v-model="rule.condition" :metrics="catalog.metrics[rule.scope] ?? {}" :catalog="catalog" :depth="0" :full="countLeaves(rule.condition) >= 10" />
                        <p v-if="!validRule(rule,catalog)" role="alert">{{ t('ai.invalid') }}</p>
                        <UButton variant="ghost" color="error" @click="payload.customRules.splice(i,1)">{{ t('ai.delete') }}</UButton>
                    </div>
                    <p v-if="!valid" role="alert">{{ t('ai.invalid') }}</p>
                    <UButton :disabled="!dirty || !valid" @click="save">{{ t('ai.saveButton') }}</UButton>
                </template>
                <Facts v-else-if="active?.payload.customRules.length" :value="active.payload.customRules" />
            </template>
            <template v-if="draft && !dirty">
                <h3 class="border-t border-default pt-5 font-semibold">{{ t('ai.checkDraft') }}</h3>
                <div v-if="financial" class="flex flex-wrap items-end gap-2">
                    <CalendarField v-model="from" :label="t('ai.from')" :max="max" />
                    <CalendarField v-model="to" :label="t('ai.to')" :max="max" />
                    <UButton :disabled="!validPeriod" @click="check">{{ t('ai.preview') }}</UButton>
                    <p class="w-full text-sm text-muted">{{ zone }} · {{ t('ai.limitRange') }}</p>
                </div>
                <Facts v-if="preview" :value="preview" />
                <UFormField v-if="!financial" :label="t('ai.previewId')"><UInput v-model="sharedPreview" /></UFormField>
                <template v-if="preview || !financial && uuid(sharedPreview)">
                    <UFormField :label="t('ai.reasonPublish')"><UInput v-model="reason" maxlength="240" class="w-full" /></UFormField>
                    <UCheckbox v-if="!preview || preview.noData" v-model="ack" :label="t('ai.ack')" />
                    <UButton :disabled="!reason.trim() || (!preview || preview.noData) && !ack" @click="publish">{{ t('ai.publish') }}</UButton>
                </template>
            </template>
        </fieldset>
    </div>
</template>

<style scoped>
.RuleParameter {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px 16px;
}
.RuleParameter:has(input) { grid-template-columns: minmax(0, 1fr) minmax(160px, 220px) auto; }
@media (max-width: 767px) {
    .RuleParameter:has(input) { grid-template-columns: minmax(0, 1fr) auto; }
    .RuleParameter:has(input) > div:first-child { grid-column: 1 / -1; }
}
</style>
