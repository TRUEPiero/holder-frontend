<script setup lang="ts">
import CalendarField from '~/components/shared/ui/CalendarField.vue'
import { budgetAmount, budgetDays, localDay, type CategoryInput } from '~/components/entities/budget'

const props = defineProps<{ busy: boolean }>()
const emit = defineEmits<{ submit: [input: CategoryInput], cancel: [] }>()
const project = useProjectStore()
const { t } = useI18n()
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
const now = new Date()
const draft = reactive({
    categoryId: undefined as number | undefined,
    amount: '',
    from: localDay(now),
    to: localDay(new Date(now.getFullYear(), now.getMonth() + 1, 0))
})
const options = computed(() => project.categoryTree.flatMap(root => [
    { label: root.title, value: root.id },
    ...root.children.map(row => ({ label: root.title + ' / ' + row.title, value: row.id }))
]))
const amount = computed(() => budgetAmount(draft.amount))
const days = computed(() => budgetDays(draft.from, draft.to))
function submit() {
    const categoryId = draft.categoryId
    if (props.busy || !days.value || !amount.value || !categoryId || !options.value.some(c => c.value === categoryId)) return
    emit('submit', {
        categoryId, amount: amount.value,
        startDate: days.value.startDate.toISOString(), endDate: days.value.endDate.toISOString()
    })
}
onMounted(() => project.loadCategories())
</script>

<template>
    <UForm :state="draft" class="space-y-4" @submit="submit">
        <UProgress v-if="project.categoryLoading" />
        <div v-else-if="project.categoryError !== null" role="alert">
            {{ t('errors.service') }}
            <UButton variant="link" @click="project.loadCategories()">{{ t('summary.retry') }}</UButton>
        </div>
        <p v-else-if="!options.length">{{ t('catalog.empty') }}</p>
        <template v-else>
            <UFormField :label="t('catalog.label')" required>
                <USelect v-model="draft.categoryId" :items="options" class="w-full" :disabled="busy" :placeholder="t('plan.choose')" />
            </UFormField>
            <UFormField :label="t('budget.amount')" required :error="draft.amount && !amount ? t('budget.invalid') : undefined">
                <UInput v-model="draft.amount" inputmode="decimal" :disabled="busy" class="w-full" />
            </UFormField>
            <div class="grid gap-2 sm:grid-cols-2">
                <CalendarField v-model="draft.from" :label="t('summary.from')" />
                <CalendarField v-model="draft.to" :label="t('summary.to')" />
            </div>
            <p class="text-xs text-muted">{{ t('budget.zone', { zone }) }}</p>
            <p v-if="!days" role="alert" class="text-error">{{ t('budget.dates') }}</p>
        </template>
        <div class="flex flex-wrap justify-end gap-2">
            <UButton variant="ghost" color="neutral" :disabled="busy" @click="emit('cancel')">{{ t('look.cancel') }}</UButton>
            <UButton type="submit" :loading="busy" :disabled="!days || !amount || !draft.categoryId || !options.length">
                {{ t('budget.create') }}
            </UButton>
        </div>
    </UForm>
</template>
