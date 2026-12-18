<template>
    <UCarousel 
        v-slot="{ item }" 
        :items="items" 
        arrows 
        class="CashboxSlider" 
        :start-index="index"
        @select="select"
        :key="items.map(item => item.id).join(',')"
        :ui="{viewport: 'CashboxSlider__viewport', item: 'CashboxSlider__item', arrows: 'CashboxSlider__arrows'}"
    >
        <p>{{ item.title }}</p>
    </UCarousel>
</template>

<script setup lang="ts">
const props = defineProps<{
    items: { id: number, title: string }[],
    index: number
}>();
const emits = defineEmits<{ select: [id: number] }>()
function select(index: number) {
    const item = props.items[index]
    if (item) emits('select', item.id)
}
</script>

<style src="~/assets/css/components/entities/transaction/cashboxSelect.scss"></style>
