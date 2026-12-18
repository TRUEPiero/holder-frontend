<template>
    <UFormField class="field" :orientation="setting.type === 'boolean' ? 'horizontal' : 'vertical'" :label="setting.title" :name="setting.code"
        :description="setting.description" :required="setting.isRequired">
        <USwitch v-if="setting.type === 'boolean'" :model-value="setting.value === true"
            :disabled="disabled || setting.isDisabled" :aria-label="setting.title"
            @update:model-value="value => emit('change', value === true)" />
        <UInput class="w-full" v-else-if="['string', 'number', 'float'].includes(setting.type)"
            :type="setting.type === 'string' ? 'text' : 'number'"
            :model-value="typeof setting.value === 'number' || typeof setting.value === 'string' ? String(setting.value) : ''"
            :disabled="disabled || setting.isDisabled" @update:model-value="update" />
        <span v-else>{{ setting.value }}</span>
    </UFormField>
</template>

<script setup lang="ts">
import type { Setting, Value } from '../model/type'

const props = defineProps<{ setting: Setting, disabled: boolean }>()
const emit = defineEmits<{ change: [value: Value] }>()
function update(value: string | number) {
    emit('change', props.setting.type === 'string' || value === '' ? value : Number(value))
}
</script>

<style src="~/assets/css/components/entities/setting/index.scss"></style>
