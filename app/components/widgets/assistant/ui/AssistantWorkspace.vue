<script setup lang="ts">
import { getOverview, getRun, getSettings, refresh, ruleApi, topics, useAssistantRequest,
    type Settings, type Overview } from '~/components/entities/assistant'
import { ProjectPreferences, Questions, WeeklyReport, CardFeed, RulesPanel, Facts } from '~/components/features/assistant'
import AnalysisReport from './AnalysisReport.vue'
import { formatCurrency } from '~/utils/formatCurrency'

const props = defineProps<{ pid: number, mode?: 'rules' | 'preferences' }>()
const { t, locale } = useI18n()
const project = useProjectStore()
const { run, write, busy, error, retryAfter } = useAssistantRequest()
const settings = ref<Settings>()
const overview = shallowRef<Overview>()
const managing = ref(false)
const unauthorized = ref(false)
const locked = ref(false)
const access = useAssistantRequest()
const ruleAccess = useAssistantRequest()
const section = ref('overview')
const selected = ref('')
const saved = ref(false)
const paused = ref(false)
const tabs = ['overview', 'insights', 'recommendations', 'questions', 'reports']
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
    saved.value = true
}

async function check() {
    access.error.value = ''
    ruleAccess.error.value = ''
    stop()
    const version = generation
    locked.value = true
    const data = await run(async () => {
        if (props.mode !== 'rules') return { preferences: await getSettings(props.pid), manager: false }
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
    if (!data.preferences) return
    if (changed) {
        section.value = 'overview'
        overview.value = undefined
    }
    void project.loadCategories()
    if (!props.mode && section.value === 'overview' && data.preferences.enabled) void loadOverview()
}
const denied = (status: number) => [401, 403, 404].includes(status)

// Rule management and financial data have independent permissions.
async function revalidateRules() {
    const scope = project.generation
    const version = generation
    const [preferences, versions] = await Promise.all([
        access.run(() => getSettings(props.pid)),
        ruleAccess.run(() => ruleApi(props.pid).versions())
    ])
    if (scope !== project.generation || project.id !== props.pid || version !== generation) return
    const hadFinancialAccess = !!settings.value
    if (preferences) settings.value = preferences
    else if (denied(access.status.value)) settings.value = undefined
    if (versions) managing.value = true
    else if (denied(ruleAccess.status.value)) managing.value = false
    if (!hadFinancialAccess && preferences) void project.loadCategories()
    // A user with just one permission can still use the corresponding controls.
    if (settings.value || managing.value) {
        if (denied(access.status.value)) access.error.value = ''
        if (denied(ruleAccess.status.value)) ruleAccess.error.value = ''
    }
}

// Access checks must not cancel an in-flight analysis or replace a mounted form.
async function revalidate() {
    if (locked.value || access.busy.value || ruleAccess.busy.value) return
    if (props.mode === 'rules' && !unauthorized.value) return revalidateRules()
    if (!settings.value) return check()
    const scope = project.generation
    const previous = settings.value
    const next = await access.run(() => getSettings(props.pid))
    if (scope !== project.generation || project.id !== props.pid || locked.value) return
    if (!next) {
        if (denied(access.status.value)) {
            stop()
            unauthorized.value = true
            settings.value = overview.value = undefined
        }
        return
    }
    if (settings.value !== previous) return
    if (props.mode === 'preferences') {
        settings.value = next
        return
    }
    if (previous?.enabled === next.enabled && previous.revision === next.revision &&
        previous.effectiveSettings.revision === next.effectiveSettings.revision) return
    stop()
    settings.value = next
    overview.value = undefined
    section.value = 'overview'
    if (next.enabled) {
        void project.loadCategories()
        void loadOverview()
    }
}
watch(() => project.focusRevision, revalidate)

onMounted(check)
onBeforeUnmount(stop)
</script>

<template>
    <div class="space-y-4 wrap-anywhere">
        <p v-if="access.error.value || ruleAccess.error.value" role="alert">
            {{ t(access.error.value || ruleAccess.error.value) }}
            <UButton variant="link" @click="revalidate">{{ t('ai.retry') }}</UButton>
        </p>
        <p v-if="busy || locked" role="status">{{ t('ai.loading') }}</p>
        <p v-if="error" role="alert">{{ t(error) }} {{ retryAfter || (error === 'ai.wait' ? t('ai.analyzeWait') : '') }}
            <UButton variant="link" @click="check">{{ t('ai.retry') }}</UButton>
        </p>
        <div v-if="!unauthorized && (settings || managing)" v-show="!locked" class="space-y-4">
            <nav v-if="!mode && settings?.enabled" class="flex flex-wrap gap-1" :aria-label="t('ai.title')">
                <UButton v-for="name in tabs" :key="name" :aria-pressed="section === name" :disabled="busy"
                    :variant="section === name ? 'soft' : 'ghost'" @click="select(name)">{{ t('ai.' + name) }}</UButton>
            </nav>
            <section class="space-y-4" :class="{ 'AssistantPanel rounded-2xl bg-default p-4 sm:p-6': !mode }">
                <p v-if="saved" role="status">{{ t('ai.saved') }}</p>
                <RulesPanel v-if="mode === 'rules'" :key="String(managing) + ':' + !!settings"
                    :pid="pid" :categories="categories" :manager="managing"
                    :financial="!!settings" :zone="zone" @published="check" />
                <template v-else-if="settings">
                    <ProjectPreferences v-if="mode === 'preferences'" :key="settings.revision + ':' + settings.capabilities.telegram"
                        @reload="check"
                        :pid="pid" :value="settings" :categories="categories" @saved="update" />
                    <UButton v-else-if="!settings.enabled" :to="'/project/' + pid + '/settings/assistant?from=assistant'">
                        {{ t('workspace.manage') }}
                    </UButton>
                    <template v-else-if="section === 'overview'">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="text-sm text-muted">{{ t('ai.scope') }}<template v-if="zone !== 'UTC'"> · {{ zone }}</template></span>
                            <UButton v-if="overview" icon="i-lucide-refresh-cw" variant="soft"
                                :disabled="busy || pending(overview.status) && !paused"
                                @click="loadOverview(!paused)">{{ t(paused ? 'ai.retry' : 'ai.refresh') }}</UButton>
                        </div>
                        <p v-if="overview" class="text-sm text-muted" role="status">{{ t(paused ? 'ai.paused' : 'ai.' + overview.status) }}
                            <span v-if="overview.asOf"> · {{ date(overview.asOf) }}</span>
                        </p>
                        <template v-if="overview && snapshot">
                            <div class="grid gap-3 sm:grid-cols-2">
                                <div v-for="row in snapshot.weeks.slice(0, 2)" :key="row.period.from.toISOString()" class="AssistantWeek">
                                    <div class="flex items-center gap-2 text-sm font-medium">
                                        <UIcon name="i-lucide-calendar-days" class="text-primary" />
                                        {{ new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: row.period.zone }).formatRange(row.period.from, new Date(+row.period.to - 1)) }}
                                        <small class="text-muted">{{ row.period.zone }}</small>
                                    </div>
                                    <p v-for="key in (['income','expense'] as const)" :key="key" :class="key">
                                        <span><UIcon :name="key === 'income' ? 'i-lucide-arrow-down-left' : 'i-lucide-arrow-up-right'" /> {{ t('ai.' + key) }}</span> <strong>{{ formatCurrency(row[key], locale) }}</strong>
                                    </p>
                                    <small v-if="!row.complete">{{ t('ai.partial') }}</small>
                                </div>
                            </div>
                            <h2 class="text-lg font-semibold">{{ t('ai.highlights') }}</h2>
                            <p v-if="!highlights.length">{{ t('ai.empty') }}</p>
                            <div class="grid gap-2 lg:grid-cols-3">
                                <UButton v-for="(code, i) of highlights" :key="i" variant="ghost" color="neutral"
                                    class="AssistantRow" icon="i-lucide-lightbulb" trailing-icon="i-lucide-chevron-right"
                                    @click="select('insights', code)">{{ t('ai.' + code) }}</UButton>
                            </div>
                            <Facts :value="snapshot.reasons" />
                            <details class="AssistantDisclosure">
                                <summary><UIcon name="i-lucide-chart-column" />{{ t('ai.report') }}<UIcon name="i-lucide-chevron-down" /></summary>
                                <div class="my-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                                    <span v-if="overview.dataThrough">{{ t('ai.dataThrough') }} {{ date(overview.dataThrough) }}</span>
                                    <span>{{ t('ai.ruleVersion') }} {{ snapshot.ruleVersion }}</span>
                                    <span v-if="overview.nextRefresh">{{ t('ai.nextRefresh') }} {{ date(overview.nextRefresh) }}</span>
                                </div>
                                <AnalysisReport :report="snapshot.report" :categories="categories" />
                            </details>
                        </template>
                    </template>
                    <Questions v-else-if="section === 'questions'" :pid="pid" :categories="categories" />
                    <WeeklyReport v-else-if="section === 'reports'" :pid="pid" :zone="zone" />
                    <CardFeed v-else-if="section === 'insights' || section === 'recommendations'" :key="section + selected"
                        :pid="pid" :initial="selected" :feed="section" :categories="categories" />
                </template>
            </section>
        </div>
    </div>
</template>


<style src="~/assets/css/components/widgets/assistant.scss"></style>
