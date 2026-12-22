<script setup lang="ts">
import { tagPage, createTag } from '~/components/entities/transaction'

const props = defineProps<{ pid: number }>()
const project = useProjectStore()
const { t } = useI18n()
const { loading, failure, run } = useRequest()
const tags = ref<Awaited<ReturnType<typeof tagPage>>['data']>([])
const cursor = ref<number | null>(null)
const title = ref('')
const denied = ref(false)
const created = ref(false)

async function load(after?: number) {
    if (loading.value) return
    const page = await run(() => tagPage(props.pid, after))
    if (!page) {
        if (failure.value?.status === 403) {
            denied.value = true
            tags.value = []
            cursor.value = null
        }
        return
    }
    const items = after ? [...tags.value, ...page.data] : page.data
    tags.value = [...new Map(items.map(tag => [tag.id, tag])).values()]
    cursor.value = page.nextAfterId
}

async function submit() {
    if (loading.value || !title.value.trim() || !project.canEdit || denied.value) return
    const tag = await run(() => createTag(props.pid, title.value.trim()))
    if (failure.value?.status === 403) {
        denied.value = true
        tags.value = []
        cursor.value = null
    }
    if (!tag) return
    tags.value = [tag, ...tags.value.filter(item => item.id !== tag.id)]
    title.value = ''
    created.value = true
}
onMounted(() => load())
</script>

<template>
    <div class="space-y-4">
        <form v-if="project.canEdit && !denied" class="flex flex-wrap gap-2" @submit.prevent="submit">
            <UInput v-model="title" class="min-w-0 flex-auto" :disabled="loading"
                :aria-label="t('workspace.tag')" :placeholder="t('workspace.tag')" @input="created = false" />
            <UButton type="submit" :disabled="loading || !title.trim()">{{ t('workspace.create') }}</UButton>
        </form>
        <p v-if="failure" role="alert" class="text-error">
            {{ t(failureKey(failure)) }}
            <span v-if="title && (!failure.status || failure.status >= 500)">{{ t('workspace.check') }}</span>
            <UButton variant="link" @click="load()">{{ t('summary.refresh') }}</UButton>
        </p>
        <p v-else-if="created" role="status">{{ t('ai.saved') }}</p>
        <UProgress v-if="loading" />
        <p v-else-if="!tags.length && !failure">{{ t('workspace.none') }}</p>
        <ul class="flex flex-wrap gap-2">
            <li v-for="tag in tags" :key="tag.id" class="rounded-md bg-muted px-3 py-2">{{ tag.title }}</li>
        </ul>
        <UButton v-if="cursor" variant="link" :disabled="loading" @click="load(cursor)">{{ t('workspace.more') }}</UButton>
    </div>
</template>
