<script setup lang="ts">
import { parseDate, type DateValue } from '@internationalized/date'
import { ref, computed } from 'vue'

const props = defineProps<{ label: string, max?: string }>()
const date = defineModel<string>({ required: true })
const { locale } = useI18n()
const open = ref(false)
const value = computed(() => parseDate(date.value))
const display = computed(() => new Intl.DateTimeFormat(locale.value, {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC'
}).format(value.value.toDate('UTC')))

function select(day: DateValue) {
    if (!props.max || day.compare(parseDate(props.max)) <= 0) {
        date.value = day.toString()
        open.value = false
    }
}
</script>

<template>
    <div class="grid min-w-0 gap-1">
        <span class="text-sm font-medium">{{ label }}</span>
        <UPopover v-model:open="open" :content="{ align: 'start', collisionPadding: 8 }">
            <UButton type="button" variant="outline" color="neutral" icon="i-lucide-calendar-days"
                :aria-label="label + ' ' + display" :label="display" />
            <template #content>
                <UCalendar class="SummaryCalendar" :model-value="value" :max-value="max ? parseDate(max) : undefined"
                    :locale="locale" :aria-label="label" prevent-deselect
                    @update:model-value="day => day && 'compare' in day && select(day)" />
            </template>
        </UPopover>
    </div>
</template>

<style>
.SummaryCalendar { padding: 12px; max-width: calc(100vw - 16px); max-height: 80dvh; overflow: auto; }
.SummaryCalendar button { min-height: 32px; }
</style>
