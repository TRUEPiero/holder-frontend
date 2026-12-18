<script setup lang="ts">
import { telegramStatus, telegramLink, unlinkTelegram } from '~/components/entities/user'
import { ApiFailure } from '~/composables/api'

const { t } = useI18n()
const status = ref<Awaited<ReturnType<typeof telegramStatus>>>()
const bot = computed(() => status.value?.botUsername?.replace(/^@/, ''))
const ready = computed(() => /^[a-zA-Z0-9_]{5,32}$/.test(bot.value ?? ''))
const confirm = ref<'replace' | 'unlink'>()
const busy = ref(false)
const error = ref('')
const issued = ref(false)
let token = ''
let active = true

async function run(action: 'status' | 'link' | 'replace' | 'unlink') {
    if (busy.value) return
    busy.value = true
    error.value = token = ''
    issued.value = false
    confirm.value = undefined
    try {
        if (action === 'status' || action === 'unlink') {
            status.value = undefined
            if (action === 'unlink') await unlinkTelegram()
            status.value = await telegramStatus()
        } else if (ready.value) {
            const result = await telegramLink(action === 'replace')
            if (!active) return
            token = result
            issued.value = true
        }
    } catch (reason) {
        error.value = reason instanceof ApiFailure && reason.status === 429 ? 'recovery.limit' : failureKey(reason)
    } finally {
        busy.value = false
    }
}

function openBot() {
    if (ready.value && token) window.open('https://t.me/' + bot.value + '?start=' + token, '_blank', 'noopener,noreferrer')
    window.addEventListener('focus', refresh, { once: true })
    token = ''
    issued.value = false
}

function refresh() {
    if (!issued.value && !confirm.value) void run('status')
}

onMounted(refresh)
onBeforeUnmount(() => {
    window.removeEventListener('focus', refresh)
    active = false
    token = ''
})
</script>

<template>
    <UCard class="mx-auto mt-5 max-w-xl">
        <div class="flex items-center justify-between">
            <h2 class="text-lg font-semibold">Telegram</h2>
            <UButton icon="i-lucide-refresh-cw" variant="ghost" :aria-label="t('activity.refresh')" :loading="busy" @click="run('status')" />
        </div>
        <p v-if="error" role="alert">{{ t(error) }}</p>
        <template v-if="status">
            <p class="mb-3 text-sm text-muted" role="status">{{ t(status.linked ? 'tg.linked' : 'tg.off') }}</p>
            <p v-if="!ready" class="text-sm">{{ t('tg.unavailable') }}</p>
            <div v-if="confirm" class="space-y-3">
                <p>{{ t(confirm === 'unlink' ? 'tg.warning' : 'tg.replaceWarning') }}</p>
                <UButton variant="ghost" @click="confirm = undefined">{{ t('team.back') }}</UButton>
                <UButton color="error" @click="run(confirm)">{{ t('team.confirm') }}</UButton>
            </div>
            <div v-else-if="issued">
                <p class="mb-2 text-sm">{{ t('tg.instructions') }}</p>
                <UButton @click="openBot">{{ t('tg.open') }} @{{ bot }}</UButton>
            </div>
            <div v-else class="flex flex-wrap gap-2">
                <UButton v-if="ready" variant="soft" :disabled="busy" @click="status.linked ? confirm = 'replace' : run('link')">
                    {{ t(status.linked ? 'tg.replace' : 'tg.link') }}
                </UButton>
                <UButton v-if="status.linked" variant="ghost" color="error" :disabled="busy" @click="confirm = 'unlink'">{{ t('tg.unlink') }}</UButton>
            </div>
        </template>
    </UCard>
</template>
