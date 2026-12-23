<script setup lang="ts">
import { ruleApi, useAssistantRequest, type Catalog, type RuleProfile, type RuleVersion, type DraftItem,
    type RuleEvent, type Draft } from '~/components/entities/assistant'
import { useRuleDialog } from '../dialog'
import RuleDiff from './RuleDiff.vue'

const props = defineProps<{ pid: number, editing: boolean }>()
const emit = defineEmits<{ active: [RuleVersion], catalog: [Catalog], view: [RuleVersion | undefined], edit: [Draft, DraftItem?],
    denied: [], applied: [] }>()
const { t, locale } = useI18n()
const api = ruleApi(props.pid)
const { run, write, busy, error, status } = useAssistantRequest()
const tabs = ['profiles','drafts','history'] as const
const tab = ref<typeof tabs[number]>('profiles')
const archived = ref(false)
const filter = ref<string>()
const profiles = ref<RuleProfile[]>([])
const drafts = ref<DraftItem[]>([])
const events = ref<RuleEvent[]>([])
const active = ref<RuleVersion>()
const cursor = ref<string | null>(null)
const message = ref('')
const savedVersion = ref<number>()
const unsupported = ref(false)
const { element: dialog, open: openDialog, close: closeDialog, dismiss } = useRuleDialog(busy, () => {
    if (status.value === 409) void load()
})
type Action = 'copy' | 'rename' | 'newProfile' | 'activate' | 'revert' | 'archive' | 'restore'
const action = ref<Action>('copy')
const selected = ref<RuleProfile>()
const target = ref<RuleVersion>()
const name = ref('')
const reason = ref('')
const naming = computed(() => ['copy','rename','newProfile'].includes(action.value))
const applying = computed(() => ['activate','revert'].includes(action.value))
const format = (date: Date) => date.toLocaleString(locale.value, { dateStyle: 'medium', timeStyle: 'short' })
const display = (row: RuleProfile) => row.id === 'system' ? t('rp.system') : row.name
const choice = ref('')
const profile = computed(() => profiles.value.find(row => row.id === choice.value))
const draft = computed(() => drafts.value.find(row => row.id === choice.value))
const event = computed(() => events.value.find(row => row.id === choice.value))
const preview = ref<RuleVersion>()
const draftPreview = shallowRef<Draft>()
const filterName = ref('')
const sources = ref<RuleProfile[]>([])
const draftSourceId = ref('')
const draftSource = computed(() => sources.value.find(row => row.id === draftSourceId.value))
const menu = computed(() => {
    const row = profile.value
    if (!row) return []
    const items = [
        { label: t('rp.copy'), icon: 'i-lucide-copy', onSelect: () => request('copy',row) },
        { label: t('rp.rename'), icon: 'i-lucide-pencil', onSelect: () => request('rename',row) }
    ]
    if (row.id !== active.value?.profileId)
        items.push({ label: t('rp.archive'), icon: 'i-lucide-archive', onSelect: () => request('archive',row) })
    return items
})
function newProfile() {
    return request('newProfile', { id: 'system', version: 0, name: t('rp.system'),
        revision: 1, archived: false, updatedAt: new Date(0) })
}
const rows = computed(() => {
    if (tab.value === 'drafts') return drafts.value.map(item => ({
        id: item.id, title: item.name ?? t('ai.draft'), subtitle: item.profileName + ' · ' + format(item.updatedAt)
    }))
    if (tab.value === 'history') return events.value.map(item => ({
        id: item.id, title: item.profile.name, subtitle: t('rp.events.' + item.action) + ' · ' + format(item.createdAt)
    }))
    return profiles.value.map(item => ({
        id: item.id, title: display(item), subtitle: item.id === active.value?.profileId ? t('rp.active')
            : item.id === 'system' ? t('ai.defaultRules') : format(item.updatedAt)
    }))
})

function clearPreview() {
    preview.value = draftPreview.value = undefined
    emit('view', undefined)
}

async function select(id: string) {
    const item = drafts.value.find(row => row.id === id)
    if (tab.value === 'drafts' && item) {
        clearPreview()
        choice.value = id
        const data = await run(() => api.load(item.id))
        if (!data || id !== choice.value) return
        draftPreview.value = data
        preview.value = { payload: data.payload, version: data.baseVersion, engineVersion: 1 }
    } else {
        const entries = tab.value === 'history' ? events.value : profiles.value
        const entry = entries.find(row => row.id === id)
        if (!entry) return
        // Keep the current detail mounted so the page cannot collapse during loading.
        const next = active.value?.version === entry.version
            ? active.value
            : await run(() => api.version(entry.version))
        if (!next || entries !== (tab.value === 'history' ? events.value : profiles.value)) return
        choice.value = id
        preview.value = next
    }
    emit('view',preview.value)
}

function showHistory(row: RuleProfile) {
    filterName.value = display(row)
    void switchTab('history',row.id)
}

function revert(item: RuleEvent) {
    return request('revert', { ...item.profile, id: item.profileId, updatedAt: item.createdAt },item.version)
}

const differs = computed(() => action.value === 'activate' || action.value === 'revert' && selected.value?.id === active.value?.profileId)
watch(status, code => {
    if (code === 401 || code === 403) {
        closeDialog()
        emit('denied')
    }
})
function setActive(value: RuleVersion) {
    active.value = value
    emit('active',value)
}
async function load(more = false) {
    const next = more ? cursor.value ?? undefined : undefined
    if (!more) {
        cursor.value = null
        profiles.value = []
        drafts.value = []
        events.value = []
        clearPreview()
    }
    if (tab.value === 'profiles') {
        const page = await run(() => api.profiles(archived.value,next))
        if (!page) {
            unsupported.value = status.value === 404
            return
        }
        unsupported.value = false
        setActive(page.active)
        if (page.ruleCatalog) emit('catalog',page.ruleCatalog)
        profiles.value.push(...page.data.filter(item => !profiles.value.some(p => p.id === item.id)))
        const id = page.active.profileId
        if (!archived.value && id && !profiles.value.some(p => p.id === id)) {
            const current = await run(() => api.profile(id))
            if (current) profiles.value.unshift(current)
        }
        profiles.value.sort((a,b) => Number(b.id === id) - Number(a.id === id))
        if (!archived.value) {
            sources.value = profiles.value.filter(row => row.id !== 'system')
            draftSourceId.value = sources.value.find(row => row.id === id)?.id ?? sources.value[0]?.id ?? ''
        }
        cursor.value = page.nextCursor
    } else if (tab.value === 'drafts') {
        const page = await run(() => api.drafts(next))
        if (!page) return
        setActive(page.active)
        drafts.value.push(...page.data)
        cursor.value = page.nextCursor
    } else {
        const page = await run(() => api.history(filter.value,next))
        if (!page) return
        events.value.push(...page.data)
        cursor.value = page.nextCursor
    }
    if (!more) {
        const previous = rows.value.find(row => row.id === choice.value)
        await select(previous?.id ?? rows.value[0]?.id ?? '')
    }
}
async function switchTab(value: typeof tab.value, id?: string) {
    if (value === 'drafts' && profile.value && !profile.value.archived && profile.value.id !== 'system')
        draftSourceId.value = profile.value.id
    choice.value = ''
    tab.value = value
    message.value = ''
    filter.value = id
    await load()
}
async function request(kind: Action, row: RuleProfile, version = row.version) {
    selected.value = row
    action.value = kind
    target.value = undefined
    name.value = kind === 'rename' ? row.name : ''
    reason.value = ''
    if (applying.value) {
        const snapshot = await run(() => api.version(version))
        if (!snapshot) return
        target.value = snapshot
    }
    await openDialog()
}
async function start(row: RuleProfile) {
    const id = row.id
    const title = row.name
    const item = await write(['start',id,title], key => api.start(id,title,key))
    if (item) {
        message.value = ''
        if (tab.value === 'drafts') choice.value = item.id
        emit('edit',item)
    }
}
async function submit() {
    const row = selected.value
    const expectedActiveRevision = active.value?.activeRevision
    if (!row || expectedActiveRevision === undefined || busy.value) return
    const { id, revision, version } = row
    const body = { revision, expectedActiveRevision, confirmed: true as const }
    const kind = action.value
    const title = name.value.trim()
    if (kind === 'newProfile' || kind === 'copy') {
        const copy = await write([kind,version,title], key => api.copy(title,version,key))
        if (!copy) return
        message.value = kind === 'copy' ? 'copied' : 'profileCreated'
        savedVersion.value = undefined
        choice.value = copy.id
        tab.value = 'profiles'
        closeDialog()
        archived.value = false
        await load()
        return
    }
    if (kind === 'rename') {
        if (!await write([kind,id,title,revision],key => api.rename(id,title,revision,key))) return
    } else if (kind === 'activate' || kind === 'revert') {
        const command = { ...body, version: target.value?.version ?? version, reason: reason.value.trim() }
        const result = await write([kind,id,command],key => api.apply(id,kind,command,key))
        if (!result) return
        savedVersion.value = result.version
        message.value = differs.value ? result.outcome ?? 'activated' : 'saved'
        if (differs.value) {
            setActive({ ...result, profileId: id, name: row.name })
            emit('applied')
        }
    } else if (!await write([kind,id,body],key => api.archive(id,kind,body,key))) return
    closeDialog()
    await load()
}
watch(() => props.editing, editing => {
    if (!editing) void load()
})
onMounted(() => load())
</script>

<template>
    <section class="RuleBrowser space-y-3">
        <p v-if="message" role="status" class="text-sm text-primary">
            {{ t('rp.'+message) }} <span v-if="savedVersion !== undefined && message !== 'copied'">· v{{ savedVersion }}</span>
        </p>
        <p v-if="error" role="alert">{{ t(error) }} <UButton variant="link" @click="load()">{{ t('ai.retry') }}</UButton></p>
        <p v-if="unsupported">{{ t('rp.legacy') }}</p>
        <slot v-if="unsupported" />
        <fieldset v-else :disabled="busy" class="min-w-0 space-y-3" :aria-busy="busy">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
                    <UButton v-for="item in tabs" :key="item" :aria-pressed="tab === item"
                        :variant="tab === item ? 'solid' : 'ghost'" size="sm" @click="switchTab(item)">
                        {{ t('rp.'+item) }}
                    </UButton>
                </div>
                <div v-if="tab === 'profiles'" class="flex items-center gap-2">
                    <UButton size="sm" icon="i-lucide-archive" :variant="archived ? 'soft' : 'ghost'" :aria-pressed="archived"
                        @click="archived = !archived; switchTab('profiles')">{{ t('rp.archived') }}</UButton>
                    <UButton v-if="active?.profileId && !archived" size="sm" icon="i-lucide-plus"
                        @click="newProfile">
                        {{ t('rp.newProfile') }}
                    </UButton>
                </div>
                <div v-if="tab === 'drafts' && sources.length" class="flex flex-wrap items-center gap-2">
                    <USelect v-model="draftSourceId" :aria-label="t('rp.source')" class="w-48 max-w-full"
                        :items="sources.map(row => ({ value: row.id, label: row.name }))" />
                    <UButton v-if="draftSource" icon="i-lucide-plus" @click="start(draftSource)">{{ t('rp.edit') }}</UButton>
                </div>
                <UButton v-if="tab === 'history' && filter" variant="soft" trailing-icon="i-lucide-x"
                    @click="switchTab('history')">{{ filterName }} · {{ t('rp.all') }}</UButton>
            </div>
            <div v-if="tab === 'drafts' && !busy" class="text-sm text-muted">
                <p v-if="sources.length">{{ t('rp.draftsHint') }}</p>
                <template v-else>
                    <p>{{ t('rp.firstProfile') }}</p>
                    <UButton variant="soft" class="mt-2" icon="i-lucide-plus" @click="newProfile">{{ t('rp.newProfile') }}</UButton>
                </template>
            </div>
            <div v-if="rows.length" class="RuleLayout">
                <div class="RuleList" :key="tab" :style="{ minHeight: `min(60dvh, ${Math.min(rows.length * 4.5, 30)}rem)` }">
                    <button v-for="item in rows" :key="item.id" type="button" class="RuleRow"
                        :aria-pressed="choice === item.id" @click="select(item.id)">
                        <span class="flex items-center justify-between gap-2">
                            <strong class="truncate">{{ item.title }}</strong>
                            <UIcon v-if="choice === item.id" name="i-lucide-chevron-right" class="shrink-0" />
                        </span>
                        <small class="block text-muted">{{ item.subtitle }}</small>
                    </button>
                    <UButton v-if="cursor" variant="ghost" @click="load(true)">{{ t('ai.more') }}</UButton>
                </div>
                <div class="RulePicker">
                    <USelect :model-value="choice" :aria-label="t('rp.'+tab)" class="w-full"
                        :items="rows.map(item => ({ label: item.title + ' · ' + item.subtitle, value: item.id }))"
                        @update:model-value="select($event)" />
                    <UButton v-if="cursor" variant="link" @click="load(true)">{{ t('ai.more') }}</UButton>
                </div>
                <div class="RuleDetail min-w-0 space-y-3 wrap-anywhere" aria-live="polite">
                    <template v-if="profile">
                        <div class="flex flex-wrap items-center gap-2">
                            <h3 class="font-semibold">{{ display(profile) }}</h3>
                            <UBadge v-if="profile.id === active?.profileId" variant="soft">{{ t('rp.active') }}</UBadge>
                            <UBadge v-else-if="archived" color="neutral" variant="soft">{{ t('rp.archived') }}</UBadge>
                            <UBadge v-else color="neutral" variant="soft">{{ t('rp.inactive') }}</UBadge>
                        </div>
                        <p v-if="profile.blockedReason && !archived" class="text-sm">{{ t('rp.blocked') }}</p>
                        <div class="flex flex-wrap items-center gap-2">
                            <UButton v-if="archived" @click="request('restore',profile)">{{ t('rp.restore') }}</UButton>
                            <template v-else>
                                <UButton v-if="profile.id !== active?.profileId && !profile.blockedReason"
                                    @click="request('activate',profile)">{{ t('rp.activate') }}</UButton>
                                <UButton v-if="profile.id !== 'system'" variant="soft" icon="i-lucide-pencil"
                                    @click="start(profile)">{{ t('rp.edit') }}</UButton>
                                <UButton v-else variant="soft" @click="request('copy',profile)">{{ t('rp.copy') }}</UButton>
                            </template>
                            <UButton variant="ghost" icon="i-lucide-history" @click="showHistory(profile)">{{ t('rp.history') }}</UButton>
                            <UDropdownMenu v-if="profile.id !== 'system' && !archived" :items="menu" :content="{ align: 'end' }">
                                <UButton color="neutral" variant="ghost" icon="i-lucide-ellipsis" square
                                    :aria-label="t('rp.actions')" :title="t('rp.actions')" />
                            </UDropdownMenu>
                        </div>
                    </template>
                    <template v-else-if="draft">
                        <h3 class="font-semibold">{{ draft.name }} · {{ draft.profileName }}</h3>
                        <UBadge variant="soft">{{ t('rp.'+(draft.archived ? 'archived' : draft.stale ? 'stale' : draft.proofStatus)) }}</UBadge>
                        <p class="text-sm text-muted">{{ t('rp.editor') }} #{{ draft.editorId }} · {{ t('rp.expires') }} {{ format(draft.expiresAt) }}</p>
                        <UButton v-if="draftPreview" @click="emit('edit',draftPreview,draft)">{{ t('rp.open') }}</UButton>
                    </template>
                    <template v-else-if="event">
                        <h3 class="font-semibold">{{ event.profile.name }} · {{ t('rp.events.'+event.action) }}</h3>
                        <p class="text-sm text-muted">{{ format(event.createdAt) }} · {{ t('rp.editor') }} #{{ event.authorId }} · v{{ event.fromVersion }} → v{{ event.version }}</p>
                        <p v-if="event.reason !== event.profile.name">{{ event.reason }}</p>
                        <UButton v-if="event.profileId !== 'system' && !event.profile.archived && event.version !== event.profile.version"
                            variant="soft" @click="revert(event)">{{ t('rp.revert') }}</UButton>
                    </template>
                    <p v-if="busy" :class="{ 'sr-only': preview }" role="status">{{ t('ai.loading') }}</p>
                    <template v-if="active && preview">
                        <details v-if="profile?.id !== active.profileId" class="text-sm" :key="tab === 'history' ? tab : choice" open>
                            <summary class="cursor-pointer font-medium">{{ t('rp.comparison') }}</summary>
                            <div class="mt-2 rounded-lg bg-muted p-3">
                                <RuleDiff :before="active.payload" :after="preview.payload" />
                            </div>
                        </details>
                        <slot />
                    </template>
                </div>
            </div>
            <p v-else-if="busy" role="status">{{ t('ai.loading') }}</p>
            <p v-else-if="!error && (tab !== 'drafts' || sources.length)" class="py-4 text-sm text-muted">
                {{ tab === 'drafts' ? t('rp.noDrafts') : t('rp.empty') }}
            </p>
        </fieldset>
        <dialog ref="dialog" @cancel.prevent="dismiss" class="fixed inset-0 m-auto w-md max-h-[90dvh] max-w-[94vw] rounded-xl bg-default p-5 text-default backdrop:bg-black/50" aria-labelledby="rule-action">
            <form class="space-y-4 wrap-anywhere" @submit.prevent="submit">
                <h3 id="rule-action" class="font-semibold">{{ t('rp.'+action) }}<span v-if="selected && action !== 'newProfile'"> · {{ display(selected) }}</span></h3>
                <p>{{ action === 'newProfile' ? t('rp.newHint') : differs ? t('rp.impact') : t('rp.independent') }}</p>
                <UFormField v-if="naming" :label="t('rp.name')"><UInput v-model="name" class="w-full" required maxlength="80" /></UFormField>
                <template v-if="applying && target && active">
                    <p>{{ active.profileId === 'system' ? t('rp.system') : active.name }} → {{ selected ? display(selected) : "" }} · v{{ target.version }}</p>
                    <RuleDiff :before="active.payload" :after="target.payload" />
                    <UFormField :label="t('ai.reasonPublish')"><UInput v-model="reason" required maxlength="240" /></UFormField>
                </template>
                <p v-if="error" role="alert">{{ t(error) }}</p>
                <div class="flex flex-wrap gap-2">
                    <UButton variant="soft" :disabled="busy" @click="dismiss()">{{ t('rp.cancel') }}</UButton>
                    <UButton type="submit" :disabled="busy || naming && !name.trim() || applying && !reason.trim()">{{ action === 'newProfile' ? t('rp.create') : naming ? t('rp.'+action) : t('rp.confirm') }}</UButton>
                </div>
            </form>
        </dialog>
    </section>
</template>

<style scoped>
.RuleBrowser { container-type: inline-size; }
.RuleLayout { display: grid; grid-template-columns: minmax(13rem, 29%) minmax(0, 1fr); }
.RuleList {
    contain: size;
    overflow-y: auto;
    scrollbar-width: thin;
    padding-inline-end: .75rem;
    border-inline-end: 1px solid var(--ui-border);
}
.RuleDetail { padding-inline-start: 1.25rem; }
.RuleLayout summary { cursor: pointer; }
.RuleLayout summary:focus:not(:focus-visible) { outline: none; }
.RuleRow { width: 100%; padding: .65rem .75rem; text-align: start; font-size: .875rem; border-radius: .5rem; cursor: pointer; }
.RuleRow:hover { background: var(--ui-bg-muted); }
.RuleRow[aria-pressed=true] { color: var(--ui-primary); background: color-mix(in srgb, var(--ui-primary) 10%, transparent); }
.RuleRow small { margin-top: .2rem; overflow-wrap: anywhere; }
.RulePicker { display: none; }
@container (max-width: 43rem) {
    .RuleLayout { display: block; }
    .RuleList { display: none; }
    .RuleDetail { padding: .75rem 0 0; }
    .RulePicker { display: block; }
}
</style>
