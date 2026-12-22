<template>
    <div class="CashboxField">
        <p v-if="!isEditable || !edit" class="CashboxField__label">
            {{ t(`cashbox.item.${name}`) }}: 
            <span class="CashboxField__value">{{ value ?? cashbox[name] }}</span>
        </p>

        <UFormField v-else-if="name !== 'balance'" class="CashboxField__label" :label="t(`cashbox.item.${name}`)" :name="name" size="sm">
            <Input size="sm" variant="none" class="CashboxField__input" v-model="data[name]" @click.stop/>
        </UFormField>
    </div>
</template>

<script setup lang="ts">
import Input from '~/components/shared/ui/input/index.vue';
import type { Cashbox } from '../model/types';

const { t } = useI18n();

const data = defineModel<Pick<Cashbox, 'title' | 'description'>>({ required: true });

const props = defineProps<{
    isEditable: boolean,
    edit?: boolean,
    value?: string,

    cashbox: Cashbox,
    name: 'title' | 'description' | 'balance'
}>()
</script>
