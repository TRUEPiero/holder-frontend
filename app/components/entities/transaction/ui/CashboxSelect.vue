<template>
    <label class="AccountChoice">
        <span>{{ label }}</span>
        <select :value="items[index]?.id ?? ''" required @change="select">
            <option value="" disabled>—</option>
            <option v-for="item in items" :key="item.id" :value="item.id">{{ item.title }}</option>
        </select>
        <small v-if="(items[index]?.title.length ?? 0) > 24">{{ items[index]?.title }}</small>
    </label>
</template>

<script setup lang="ts">
const props = defineProps<{
    label: string
    items: { id: number, title: string }[]
    index: number
}>()
const emit = defineEmits<{ select: [id: number] }>()
function select(event: Event) {
    const target = event.target
    if (!(target instanceof HTMLSelectElement)) return
    const item = props.items.find(option => String(option.id) === target.value)
    if (item) emit('select', item.id)
}
</script>

<style src="~/assets/css/components/entities/transaction/cashboxSelect.scss"></style>
