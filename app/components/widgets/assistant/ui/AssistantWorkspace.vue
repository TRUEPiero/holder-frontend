<script setup lang="ts">
import { getById } from '~/components/entities/project'
import { getOverview, getRun, getSettings, refresh, ruleApi, topics, useAssistantRequest,
    type Settings, type Overview } from '~/components/entities/assistant'
import { ProjectPreferences, Questions, WeeklyReport, CardFeed, RulesPanel, Facts } from '~/components/features/assistant'
import { formatCurrency } from '~/utils/formatCurrency'

const props = defineProps<{ pid: number }>()
const { t, locale } = useI18n()
const project = useProjectStore()
const { run, write, busy, error, retryAfter } = useAssistantRequest()
const settings = ref<Settings>()
const overview = shallowRef<Overview>()
const managing = ref(false)
const unauthorized = ref(false)
const locked = ref(false)
const section = ref('overview')
const selected = ref('')
const saved = ref(false)
const paused = ref(false)
const tabs = computed(() => {
    const personal = settings.value?.enabled ? ['overview','insights','recommendations','questions','reports','settings'] : []
    return personal.concat(settings.value || managing.value ? ['rules'] : [])
})
const categories = computed(() => project.categoryTree.flatMap(item => [
    { label: item.title + ' #' + item.id, value: item.id },
    ...item.children.map(child => ({ label: item.title + ' / ' + child.title + ' #' + child.id, value: child.id }))
]))
const snapshot = computed(() => overview.value?.snapshot)
const highlights = computed(() => (snapshot.value?.highlights ?? []).slice(0, 3).map(item =>
    item.split('/').find(code => topics.includes(code))).filter((code): code is string => !!code))
const zone = computed(() => settings.value?.effectiveSettings.zone ?? 'UTC')
provide('assistantZone', zone)
const date = (value: Date) => value.toLocaleString(locale.value, { timeZone: zone.value, dateStyle: 'medium', timeStyle: 'short' })
const pending = (status: string) => ['queued','running'].includes(status)
let timer: ReturnType<typeof setTimeout> | undefined
let generation = 0

function stop() {
    generation++
    clearTimeout(timer)
    paused.value = false
}
function select(name: string, topic = '') {
    stop()
    saved.value = false
    selected.value = topic
    section.value = name
    if (name === 'overview' && settings.value?.enabled) void loadOverview()
}
function poll(id: string, attempts = 0) {
    if (attempts >= 45) {
        paused.value = true
        return
    }
    const version = generation
    timer = setTimeout(async () => {
        const response = await run(() => getRun(props.pid, id))
        if (version !== generation || !response || response.runId !== id) return
        if (!pending(response.status)) return loadOverview()
        overview.value = response
        poll(id, attempts + 1)
    }, 2500)
}
async function loadOverview(recalculate = false) {
    stop()
    const version = generation
    const response = recalculate
        ? await write(['refresh', props.pid], key => refresh(props.pid, key))
        : await run(() => getOverview(props.pid))
    if (generation !== version) return
    if (response) overview.value = response
    else if (error.value !== 'ai.wait') overview.value = undefined
    if (response?.runId && pending(response.status)) poll(response.runId)
    else if (response && recalculate) await loadOverview()
}

function update(value: Settings) {
    settings.value = value
    overview.value = undefined
    if (value.enabled) select('overview')
    else section.value = 'overview'
    saved.value = true
}

async function check() {
    stop()
    const version = generation
    locked.value = true
    const data = await run(async () => {
        const [preferences, rules] = await Promise.allSettled([getSettings(props.pid), ruleApi(props.pid).versions()])
        if (preferences.status === 'rejected' && rules.status === 'rejected') throw preferences.reason
        return { preferences: preferences.status === 'fulfilled' ? preferences.value : undefined,
            manager: rules.status === 'fulfilled' }
    })
    if (version !== generation) return
    locked.value = false
    if (!data) {
        unauthorized.value = true
        settings.value = overview.value = undefined
        managing.value = false
        return
    }
    const changed = settings.value?.revision !== data.preferences?.revision ||
        settings.value?.effectiveSettings.revision !== data.preferences?.effectiveSettings.revision
    unauthorized.value = false
    managing.value = data.manager
    settings.value = data.preferences
    if (!data.preferences) {
        section.value = 'rules'
        return
    }
    if (changed && section.value !== 'rules') {
        section.value = 'overview'
        overview.value = undefined
    }
    const scope = project.generation
    void getById(props.pid).then(result => project.setProject(result.data, scope)).catch(() => undefined)
    void project.loadCategories()
    if (section.value === 'overview' && data.preferences.enabled) void loadOverview()
}
function blur() {
    locked.value = true
    stop()
}
onMounted(() => {
    void check()
    window.addEventListener('focus', check)
    window.addEventListener('blur', blur)
})
onBeforeUnmount(() => {
    stop()
    window.removeEventListener('focus', check)
    window.removeEventListener('blur', blur)
})
</script>

<template>
    <main class="mx-auto max-w-5xl space-y-5 wrap-anywhere">
        <UButton :to="'/project/' + pid" icon="i-lucide-arrow-left" variant="link" class="px-0">{{ t('ai.back') }}</UButton>
        <div class="flex flex-wrap items-baseline gap-3">
            <h1 class="text-2xl font-bold">{{ t('ai.profile') }}</h1>
            <span class="text-muted">{{ project.title || '#' + pid }}</span>
        </div>
        <p v-if="busy || locked" role="status">{{ t('ai.loading') }}</p>
        <p v-if="error" role="alert">{{ t(error) }} {{ retryAfter || (error === 'ai.wait' ? t('ai.analyzeWait') : '') }}
            <UButton variant="link" @click="check">{{ t('ai.retry') }}</UButton>
        </p>
        <div v-if="!unauthorized && (settings || managing)" v-show="!locked" class="space-y-4">
            <nav class="flex flex-wrap gap-1" :aria-label="t('ai.title')">
                <UButton v-for="name in tabs" :key="name" :aria-pressed="section === name" :disabled="busy"
                    :variant="section === name ? 'soft' : 'ghost'" @click="select(name)">{{ t('ai.' + name) }}</UButton>
                <UButton v-if="settings && !settings.enabled" variant="ghost" @click="select('overview')">{{ t('ai.settings') }}</UButton>
            </nav>
            <section class="space-y-4 rounded-2xl bg-default p-4 sm:p-6">
                <p v-if="saved" role="status">{{ t('ai.saved') }}</p>
                <RulesPanel v-if="section === 'rules'" :pid="pid" :categories="categories" :manager="managing"
                    :financial="!!settings" :zone="zone" @published="check" />
                <template v-else-if="settings">
                    <ProjectPreferences v-if="!settings.enabled || section === 'settings'" :key="settings.revision + ':' + settings.capabilities.telegram"
                        @reload="check"
                        :pid="pid" :value="settings" :categories="categories" @saved="update" />
                    <template v-else-if="section === 'overview'">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="text-sm text-muted">{{ t('ai.scope') }} · {{ zone }}</span>
                            <UButton v-if="overview" icon="i-lucide-refresh-cw" variant="soft"
                                :disabled="busy || pending(overview.status) && !paused"
                                @click="loadOverview(!paused)">{{ t(paused ? 'ai.retry' : 'ai.refresh') }}</UButton>
                        </div>
                        <p v-if="overview" role="status">{{ t(paused ? 'ai.paused' : 'ai.' + overview.status) }}
                            <span v-if="overview.asOf"> · {{ date(overview.asOf) }}</span>
                        </p>
                        <template v-if="overview && snapshot">
                            <div class="grid gap-3 sm:grid-cols-2">
                                <div v-for="row in snapshot.weeks.slice(0, 2)" :key="row.period.from.toISOString()" class="space-y-2 rounded-xl bg-muted p-4">
                                    <small>{{ date(row.period.from) }} – {{ date(row.period.to) }}</small>
                                    <p v-for="key in (['income','expense'] as const)" :key="key" class="flex flex-wrap justify-between gap-2">
                                        {{ t('ai.' + key) }} <strong>{{ formatCurrency(row[key], locale) }}</strong>
                                    </p>
                                    <small v-if="!row.complete">{{ t('ai.partial') }}</small>
                                </div>
                            </div>
                            <p v-if="overview.dataThrough" class="text-sm text-muted">{{ t('ai.dataThrough') }} {{ date(overview.dataThrough) }}
                                · {{ t('ai.ruleVersion') }} {{ snapshot.ruleVersion }}</p>
                            <p v-if="overview.nextRefresh" class="text-sm text-muted">{{ t('ai.nextRefresh') }} {{ date(overview.nextRefresh) }}</p>
                            <h2 class="text-lg font-semibold">{{ t('ai.highlights') }}</h2>
                            <p v-if="!highlights.length">{{ t('ai.empty') }}</p>
                            <UButton v-for="(code, i) of highlights" :key="i" variant="ghost" class="w-full justify-between"
                                trailing-icon="i-lucide-chevron-right" @click="select('insights', code)">{{ t('ai.' + code) }}</UButton>
                            <Facts :value="snapshot.reasons" />
                            <details><summary class="cursor-pointer">{{ t('ai.report') }}</summary><Facts :value="snapshot.report" /></details>
                        </template>
                    </template>
                    <Questions v-else-if="section === 'questions'" :pid="pid" :categories="categories" />
                    <WeeklyReport v-else-if="section === 'reports'" :pid="pid" :zone="zone" />
                    <CardFeed v-else-if="section === 'insights' || section === 'recommendations'" :key="section + selected"
                        :pid="pid" :initial="selected" :feed="section" :categories="categories" />
                </template>
            </section>
        </div>
    </main>
</template>
