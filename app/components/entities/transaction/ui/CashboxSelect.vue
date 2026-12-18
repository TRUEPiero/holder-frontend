<template>
    <UFormField class="AccountChoice" :label="label">
        <USelect class="w-full" :items="items" label-key="title" value-key="id"
            :model-value="items[index]?.id" :aria-label="label" placeholder="—" required
            :ui="{ itemLabel: 'whitespace-normal break-words' }" @update:model-value="select" />
        <template v-if="(items[index]?.title.length ?? 0) > 24" #help>{{ items[index]?.title }}</template>
    </UFormField>
</template>

<script setup lang="ts">
const props = defineProps<{
    label: string
    items: { id: number, title: string }[]
    index: number
}>()
const emit = defineEmits<{ select: [id: number] }>()
function select(id: unknown) {
    if (typeof id === 'number' && props.items.some(item => item.id === id)) emit('select', id)
}
</script>

<style src="~/assets/css/components/entities/transaction/cashboxSelect.scss"></style>
