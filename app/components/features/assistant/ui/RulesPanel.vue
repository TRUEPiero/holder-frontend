<script setup lang="ts">
import { useRuleDialog } from '../dialog'
import RuleProfiles from './RuleProfiles.vue'
import RuleDiff from './RuleDiff.vue'
import { mergeRules, type Choices } from '../merge'
import { payload as payloadSchema, type Comparison, type DraftItem } from '~/components/entities/assistant'
import { localDate, ruleApi, useAssistantRequest, type Draft, type Payload, type Catalog,
    type CategoryOption, type Preview, type RuleVersion } from '~/components/entities/assistant'
import { countLeaves, validRule, validRange } from '../rules'
import CalendarField from '~/components/shared/ui/CalendarField.vue'
import RuleCondition from './RuleCondition.vue'
import RuleCards from './RuleCards.vue'
import Facts from './Facts.vue'

const props = defineProps<{ pid: number, manager: boolean, financial: boolean, zone: string, categories: CategoryOption[] }>()
const emit = defineEmits<{ published: [] }>()
const api = ruleApi(props.pid)
const { t, te, locale } = useI18n()
const { run, write, busy, error, status } = useAssistantRequest()
const active = ref<RuleVersion>()
const catalog = ref<Catalog>()
const draft = ref<Draft>()
const payload = ref<Payload>()
const viewed = ref<RuleVersion>()
const preview = shallowRef<Preview>()
const denied = ref(false)
const editorSection = ref<'parameters' | 'rules' | 'publish'>('parameters')
const draftName = ref('')
const draftItem = ref<DraftItem>()
const conflict = ref<Comparison>()
const choices = ref<Choices>({})
const otherDraft = ref<Draft>()
const notice = ref('')
const sharedEmpty = ref(false)
const { element: confirmDelete, open: askDelete, close: closeDelete } = useRuleDialog(busy)
const { element: leave, open: askLeave, close: closeLeave } = useRuleDialog(busy, () => finish(false))
const snapshot = computed(() => viewed.value ?? active.value)
const threshold = computed(() => {
    const values = (payload.value ?? snapshot.value?.payload)?.overrides.A01
    const defaults = catalog.value?.catalog.A01
    const percent = Number(values?.growthPercent ?? defaults?.growthPercent?.initial ?? 30)
    const minimum = Number(values?.minDelta ?? defaults?.minDelta?.initial ?? 1000)
    return (10000 + Math.max(100 * percent, minimum)).toLocaleString(locale.value)
})
const sharedPreview = ref('')
const reason = ref('')
const ack = ref(false)
const published = ref(false)
const publishedVersion = ref(0)
const code = ref('A01')
const addedKey = ref('')
const template = ref('category_growth')
const from = ref(localDate(props.zone,-28))
const to = ref(localDate(props.zone,-1))
const max = localDate(props.zone,-1)
const validPeriod = computed(() => from.value <= to.value && to.value <= max && Date.parse(to.value) - Date.parse(from.value) < 90 * 86400000)
const dirty = computed(() => draftName.value !== (draft.value?.name ?? '') || JSON.stringify(payload.value) !== JSON.stringify(draft.value?.payload))
const valid = computed(() => {
    const data = payload.value
    const schema = catalog.value
    if (!data || !schema || !draftName.value.trim()) return false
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
        draftName.value = ''
        draftItem.value = undefined
        closeLeave()
        closeDelete()
        denied.value = true
        conflict.value = otherDraft.value = undefined
        invalidate()
    }
})

function revoke() {
    status.value = 403
}
async function load() {
    if (!props.financial) return
    const data = await run(() => Promise.all([api.catalog(), api.active()]))
    if (!data) return
    catalog.value = data[0]
    active.value = data[1]
}
function edit(value: Draft, item?: DraftItem) {
    invalidate()
    if (draft.value?.id !== value.id) editorSection.value = 'parameters'
    draft.value = value
    draftName.value = value.name ?? ''
    draftItem.value = item
    payload.value = structuredClone(toRaw(value.payload))
    viewed.value = conflict.value = otherDraft.value = undefined
    sharedPreview.value = item?.revision === value.revision ? item.previewId ?? '' : ''
    sharedEmpty.value = item?.proofStatus === 'no_data'
    published.value = false
    notice.value = ''
    error.value = ''
}
function close() {
    invalidate()
    draft.value = payload.value = draftItem.value = undefined
    draftName.value = ''
    conflict.value = otherDraft.value = undefined
    error.value = ''
    closeLeave()
}
async function remove() {
    const item = draft.value
    if (!item) return
    closeDelete()
    if (await write(['remove',item.id,item.revision],key => api.remove(item.id,item.revision,key))) close()
}
async function compare() {
    const item = draft.value
    if (!item) return
    choices.value = {}
    if (dirty.value) {
        const latest = await run(() => api.load(item.id))
        if (!latest || !payload.value) return
        otherDraft.value = latest
        const base = item.payload
        const mine = payload.value
        const current = latest.payload
        const { conflicts } = mergeRules(base,mine,current)
        if (item.name !== latest.name && draftName.value !== item.name && draftName.value !== latest.name) conflicts.push('name')
        conflict.value = { base, mine, current, conflicts, revision: latest.revision,
            profileRevision: latest.profileRevision ?? 1, activeRevision: latest.activeRevision ?? 0 }
        return
    }
    otherDraft.value = undefined
    conflict.value = await run(() => api.compare(item.id))
}
function field(side: 'base' | 'mine' | 'current', path: string) {
    if (path === 'name') return { base: draft.value?.name, mine: draftName.value, current: otherDraft.value?.name }[side]
    const value = conflict.value?.[side]
    if (!value) return
    const [kind,key,prop] = path.split('.')
    if (!key) return
    const row = kind === 'overrides' ? value.overrides[key] : value.customRules.find(rule => rule.key === key)
    return JSON.stringify(prop && row ? Object.entries(row).find(([name]) => name === prop)?.[1] : row) ?? t('rp.reset')
}
async function resolve() {
    const change = conflict.value
    const item = draft.value
    if (!change || !item) return
    if (otherDraft.value) {
        const merged = mergeRules(change.base,change.mine,change.current,choices.value)
        const title = draftName.value === item.name || choices.value.name === 'current' ? otherDraft.value.name : draftName.value
        edit(otherDraft.value)
        payload.value = payloadSchema.parse(merged.merged)
        draftName.value = title ?? ''
        return
    }
    const body = { revision: change.revision, profileRevision: change.profileRevision,
        expectedActiveRevision: change.activeRevision, resolutions: choices.value }
    const result = await write(['merge',item.id,body],key => api.rebase(item.id,body,key))
    if (result) {
        edit(result)
        if (result.profileId) {
            const id = result.profileId
            const profile = await run(() => api.profile(id))
            if (profile) active.value = profile.active
        }
    }
}
async function recover() {
    const id = draft.value?.profileId
    if (!id || !payload.value) return
    const input = payload.value
    const item = await write(['recover',id,draftName.value],key => api.start(id,draftName.value,key))
    if (item) {
        edit(item)
        payload.value = input
    }
}
let navigate: ((allowed: boolean) => void) | undefined
function finish(allowed: boolean) {
    if (allowed) close()
    closeLeave()
    navigate?.(allowed)
    navigate = undefined
}
function guardNavigation() {
    if (!dirty.value) return true
    void askLeave()
    return new Promise<boolean>(resolve => { navigate = resolve })
}
onBeforeRouteLeave(guardNavigation)
onBeforeRouteUpdate(guardNavigation)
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
    addedKey.value = 'rule-' + crypto.randomUUID().slice(0,8)
    data.customRules.push({
        key: addedKey.value, enabled: true, scope, template: template.value,
        period: scope === 'budget' ? 'currentBudget' : 'month', priority: 50, cooldownDays: 7, categoryIds: [],
        condition: { metric, op: 'gt', value: catalog.value?.metrics[scope]?.[metric] === 'integer' ? 0 : '0' }
    })
}
async function save() {
    if (!draft.value || !payload.value || !valid.value) return
    const { id, revision } = draft.value
    const body = { ...structuredClone(toRaw(payload.value)), revision, name: draftName.value.trim() }
    const saved = await write(['save',id,body], key => api.save(id, body, key))
    if (saved) {
        edit(saved, draftItem.value?.stale ? draftItem.value : undefined)
        if (leave.value?.open) finish(true)
    } else finish(false)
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
    if (!item || dirty.value || !uuid(previewId) || !reason.value.trim() || (proof?.noData ?? sharedEmpty.value) && !ack.value) return
    if (proof && +proof.expiresAt <= Date.now()) {
        invalidate()
        error.value = 'ai.conflict'
        return
    }
    const body = { revision: item.revision, expectedActiveVersion: active.value?.version ?? item.baseVersion,
        expectedActiveRevision: item.activeRevision, profileRevision: item.profileRevision, reason: reason.value.trim(),
        previewId, acknowledgeNoData: ack.value }
    const result = await write(['publish',item.id,body], key => api.publish(item.id, body, key))
    if (result) {
        notice.value = item.profileId !== active.value?.profileId && item.profileId !== 'system' ? 'saved' : result.outcome ?? 'created'
        close()
        publishedVersion.value = result.version
        published.value = true
        emit('published')
        await load()
    }
}
onMounted(load)
</script>

<template>
    <div class="w-full min-w-0 space-y-4">
        <p v-if="busy" role="status">{{ t('ai.loading') }}</p>
        <p v-if="error" role="alert">{{ t(error) }} <UButton variant="link" @click="load">{{ t('ai.retry') }}</UButton></p>
        <p v-if="published" role="status">{{ t('rp.'+notice) }} · v{{ publishedVersion }}</p>
        <fieldset v-if="!denied" :disabled="busy" class="min-w-0 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 v-if="active" class="flex items-center gap-2 font-semibold">
                        {{ t('ai.active') }} <UBadge variant="soft">{{ active.profileId === 'system' ? t('rp.system') : active.name ?? `v${active.version}` }}</UBadge>
                    </h3>
                    <p v-if="!manager" class="mt-1 text-sm text-muted">{{ t('ai.rulesHint') }}</p>
                </div>
            </div>
            <RuleProfiles v-if="manager" v-show="!draft" :editing="!!draft" :pid="pid"
                @active="active = $event" @view="viewed = $event" @catalog="catalog = $event"
                @edit="edit" @denied="revoke" @applied="emit('published')">
                <template v-if="snapshot && catalog && (snapshot.engineVersion ?? 1) === 1">
                    <div class="space-y-3 border-t border-default pt-3">
                        <UFormField :label="t('ai.ruleParameters')">
                            <USelect v-model="code" class="w-full" :aria-label="t('ai.topic')"
                                :items="Object.keys(catalog.catalog).map(value => ({ value, label: label(value) }))" />
                        </UFormField>
                        <dl class="space-y-2 text-sm">
                            <div v-for="(limits,name) in catalog.catalog[code]" :key="name" class="flex justify-between gap-2">
                                <dt>{{ label(name) }}</dt>
                                <dd class="font-semibold tabular-nums">{{ snapshot.payload.overrides[code]?.[name] ?? limits.initial }}</dd>
                            </div>
                            <div class="flex items-center justify-between gap-2">
                                <dt>{{ t('ai.priority') }}</dt>
                                <dd>{{ snapshot.payload.overrides[code]?.priority ?? 50 }}</dd>
                            </div>
                        </dl>
                        <p v-if="snapshot.payload.overrides[code]?.enabled === false" class="text-sm">{{ t('rp.disabled') }}</p>
                        <p v-else-if="code === 'A01'" class="rounded-lg bg-muted p-3 text-sm">{{ t('rp.example') }} <strong>{{ threshold }} ₽</strong></p>
                        <details class="text-sm text-muted">
                            <summary class="cursor-pointer">{{ t('rp.explain') }}</summary>
                            <p v-if="code === 'A01'" class="mt-2">{{ t('ai.growthThresholdHint') }}</p>
                            <p class="mt-2">{{ t('rp.hint') }}</p>
                        </details>
                        <RuleCards v-if="snapshot.payload.customRules.length" :rules="snapshot.payload.customRules"
                            :categories="categories" :metrics="catalog.metrics" />
                    </div>
                </template>
                <template v-else-if="snapshot">
                    <p>{{ t('rp.unknown') }}</p>
                    <Facts :value="snapshot.payload" />
                </template>
            </RuleProfiles>
            <template v-if="draft">
                <p v-if="draftItem?.stale">{{ t('rp.stale') }}</p>
                <p v-if="draftItem?.archived">{{ t('rp.archived') }}</p>
                <div class="flex flex-wrap items-end gap-2 rounded-xl bg-muted p-3">
                    <UFormField :label="t('ai.draft')"><UInput v-model="draftName" maxlength="80" /></UFormField>
                    <UButton v-if="!draftItem?.archived" :disabled="!dirty || !valid || !!conflict" @click="save">{{ t('rp.saveDraft') }}</UButton>
                    <UButton variant="soft" @click="dirty ? askLeave() : close()">{{ t('rp.close') }}</UButton>
                    <UButton variant="ghost" color="error" icon="i-lucide-trash-2" :aria-label="t('rp.remove')" :title="t('rp.remove')" @click="askDelete()" />
                </div>
                <dialog ref="confirmDelete" class="m-auto rounded-xl bg-default p-5 text-default backdrop:bg-black/50">
                    <p class="mb-3">{{ t('rp.remove') }} · {{ draft.name }} · {{ t('rp.editor') }} #{{ draft.editorId }}?</p>
                    <UButton variant="soft" @click="closeDelete()">{{ t('rp.cancel') }}</UButton>
                    <UButton color="error" @click="remove">{{ t('rp.confirm') }}</UButton>
                </dialog>
                <dialog ref="leave" class="m-auto rounded-xl bg-default p-5 text-default backdrop:bg-black/50" @cancel="finish(false)">
                    <p class="mb-3">{{ t('rp.leave') }}</p>
                    <UButton @click="save" :disabled="!valid">{{ t('ai.saveButton') }}</UButton>
                    <UButton variant="soft" @click="finish(true)">{{ t('rp.discard') }}</UButton>
                    <UButton variant="ghost" @click="finish(false)">{{ t('rp.cancel') }}</UButton>
                </dialog>
                <UButton v-if="status === 404 && dirty" @click="recover">{{ t('rp.expired') }}</UButton>
                <UButton v-if="!draftItem?.archived && (draftItem?.stale || status === 409)" variant="soft" @click="compare">{{ t('rp.compare') }}</UButton>
                <div v-if="conflict" class="space-y-3">
                    <div v-for="path in conflict.conflicts" :key="path" class="space-y-2 wrap-anywhere">
                        <strong>{{ path }}</strong>
                        <p>{{ t('rp.base') }} · {{ field('base',path) }}</p>
                        <label v-for="side in (['mine','current'] as const)" :key="side" class="block">
                            <input v-model="choices[path]" type="radio" :name="path" :value="side" />
                            {{ t('rp.'+side) }} · {{ field(side,path) }}
                        </label>
                    </div>
                    <RuleDiff :before="conflict.base" :after="conflict.current" />
                    <UButton :disabled="conflict.conflicts.some(path => !choices[path])" @click="resolve">{{ t('rp.merge') }}</UButton>
                    <UButton variant="soft" @click="conflict = undefined">{{ t('rp.cancel') }}</UButton>
                </div>
            </template>
            <div v-if="draft && !conflict && !draftItem?.archived" class="flex flex-wrap gap-1">
                <UButton v-for="section in (['parameters','rules','publish'] as const)" :key="section"
                    :variant="editorSection === section ? 'soft' : 'ghost'" :aria-pressed="editorSection === section"
                    @click="editorSection = section">{{ t('rp.sections.'+section) }}</UButton>
            </div>
            <template v-if="catalog && (draft || !manager) && !conflict && !draftItem?.archived">
                <template v-if="!draft || editorSection === 'parameters'">
                    <div class="flex flex-wrap items-center justify-between gap-3 border-t border-default pt-5">
                        <h3 class="font-semibold">{{ t('ai.ruleParameters') }}</h3>
                        <USelect v-model="code" class="w-full sm:w-80" :aria-label="t('ai.topic')" :items="Object.keys(catalog.catalog).map(value => ({ value, label: label(value) }))" />
                    </div>
                    <p v-if="['A01', 'A02', 'A03', 'A08'].includes(code)" class="text-sm text-muted">
                        {{ t('ai.growthRuleHint') }}
                        <span v-if="code === 'A01'">{{ t('ai.growthThresholdHint') }}</span>
                    </p>
                    <dl v-if="!payload && Object.keys(catalog.catalog[code] ?? {}).length" class="grid gap-3 sm:grid-cols-2">
                        <div v-for="(limits,name) in catalog.catalog[code]" :key="name" class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <dt class="text-sm text-muted">{{ label(name) }}</dt>
                            <dd class="font-semibold tabular-nums">{{ snapshot?.payload.overrides[code]?.[name] ?? limits.initial }}</dd>
                        </div>
                    </dl>
                </template>
                <template v-if="payload && editorSection === 'parameters'">
                    <div v-for="(limits,name) in catalog.catalog[code]" :key="name" class="RuleParameter">
                        <div>{{ label(name) }}<small class="block text-muted">{{ limits.min }} – {{ limits.max }} · {{ t('ai.step') }} {{ limits.step }}</small></div>
                        <UInputNumber class="w-full min-w-0" variant="subtle" :aria-label="label(name)" :min="limits.min" :max="limits.max" :step="limits.step"
                            :model-value="Number(payload.overrides[code]?.[name] ?? limits.initial)" @update:model-value="override(name,$event)" />
                        <UButton variant="ghost" @click="override(name,undefined)">{{ t('ai.reset') }}</UButton>
                    </div>
                    <UCheckbox :model-value="payload.overrides[code]?.enabled !== false" :label="t('ai.enabled')"
                        @update:model-value="override('enabled',$event === true)" />
                    <UFormField :label="t('ai.priority')"><UInputNumber :min="0" :max="100" :model-value="Number(payload.overrides[code]?.priority ?? 50)"
                        @update:model-value="override('priority',$event)" /></UFormField>
                    <p v-if="code === 'A01'" class="text-sm">{{ t('rp.example') }} {{ threshold }} ₽</p>
                    <p class="text-sm text-muted">{{ t('rp.hint') }}</p>
                </template>
                <template v-if="payload && editorSection === 'rules'">
                    <div class="flex flex-wrap items-end gap-2">
                        <UFormField :label="t('ai.template')"><USelect v-model="template"
                            :items="Object.keys(catalog.templates).map(value => ({ value,label:label(value) }))" /></UFormField>
                        <UButton variant="soft" :disabled="payload.customRules.length >= 20" @click="addRule">{{ t('ai.addRule') }}</UButton>
                    </div>
                    <details v-for="(rule,i) in payload.customRules" :key="i" class="space-y-3 rounded-xl bg-muted p-3"
                        :open="addedKey === rule.key || !validRule(rule,catalog)">
                        <summary class="cursor-pointer font-medium">{{ label(rule.template) }} · {{ rule.key }}</summary>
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
                    </details>
                    <p v-if="!valid" role="alert">{{ t('ai.invalid') }}</p>

                </template>
                <RuleCards v-else-if="!draft && snapshot?.payload.customRules.length" :rules="snapshot.payload.customRules"
                    :categories="categories" :metrics="catalog.metrics" />
            </template>
            <p v-if="draft && dirty && editorSection === 'publish' && !conflict" class="text-sm text-muted">{{ t('rp.saveFirst') }}</p>
            <template v-if="draft && editorSection === 'publish' && !dirty && !conflict && !draftItem?.archived && !draftItem?.stale">
                <h3 class="border-t border-default pt-5 font-semibold">{{ t('ai.checkDraft') }}</h3>
                <div v-if="financial" class="flex flex-wrap items-end gap-2">
                    <CalendarField v-model="from" :label="t('ai.from')" :max="max" />
                    <CalendarField v-model="to" :label="t('ai.to')" :max="max" />
                    <UButton :disabled="!validPeriod" @click="check">{{ t('ai.preview') }}</UButton>
                    <p class="w-full text-sm text-muted">{{ zone }} · {{ t('ai.limitRange') }}</p>
                </div>
                <Facts v-if="preview" :value="preview" />
                <p v-if="!financial">{{ t('rp.'+(draftItem?.proofStatus ?? 'missing')) }}</p>
                <p>{{ draft.profileId === active?.profileId ? t('rp.impact') : t('rp.independent') }}</p>
                <template v-if="preview || uuid(sharedPreview)">
                    <UFormField :label="t('ai.reasonPublish')"><UInput v-model="reason" maxlength="240" class="w-full" /></UFormField>
                    <UCheckbox v-if="preview?.noData ?? sharedEmpty" v-model="ack" :label="t('ai.ack')" />
                    <UButton :disabled="!reason.trim() || (preview?.noData ?? sharedEmpty) && !ack" @click="publish">{{ t('ai.publish') }}</UButton>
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
