<template>
    <div class="GroupSetting">
        <ProjectSetting v-for="field in settings" :key="field.id" :setting="field"
            :disabled="disabled" @change="value => emit('change', field.id, value)" />
    </div>
</template>

<script setup lang="ts">
import { ProjectSetting, type Setting, type Value } from '~/components/entities/setting'

defineProps<{ settings: Setting[], disabled: boolean }>()
const emit = defineEmits<{ change: [id: number, value: Value] }>()
</script>
