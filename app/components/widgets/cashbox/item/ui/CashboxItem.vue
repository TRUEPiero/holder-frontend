<template>
    <p v-if="failure" role="alert">{{ $t(failureKey(failure)) }}</p>
        <div class="CashboxItem"
             v-if="cashbox"    
        >
            <UCard
                class="CashboxItem__card"
                :ui="{body: 'CashboxCard__root'}"
            >               
                <CashboxField v-model="editData"
                    :edit="edit"
                    :is-editable="true"
                    :cashbox="cashbox"
                    name="title"
                />

                <CashboxField v-model="editData"
                    :edit="edit"
                    :is-editable="true"
                    :cashbox="cashbox"
                    name="description"
                />
                
                <CashboxField v-model="editData"
                    :value="formatCurrency(cashbox.balance, $i18n.locale)"
                    :is-editable="false"
                    :cashbox="cashbox"
                    name="balance"
                />
            </UCard>

            <Button v-if="cashboxStore.stale.includes(cashboxId)" :label="$t('ledger.stale')"
                @click.stop="cashboxStore.refresh(projectId, [cashboxId])" />
            <div class="CashboxItem__actions">
                <EditCashbox :editing="edit" :changed="isChanged" :loading="loading"
                    @start="startEdit"
                    @cancel="stopEdit"
                    @save="editCashbox"
                />
                
                <DeleteCashbox 
                    :project-id="projectId"
                    :cashbox-id="cashboxId"
                />
            </div>
        </div>
</template>

<script setup lang="ts">
import Button from '~/components/shared/ui/button/index.vue'
import { CashboxField, updateCashbox, type Cashbox } from '~/components/entities/cashbox'

import { EditCashbox } from '~/components/features/cashbox-edit'
import { DeleteCashbox } from '~/components/features/cashbox-delete'

import { useEdit } from '../lib/edit';

const props = defineProps<{
    projectId: number
    cashboxId: number
}>()
const emits = defineEmits(['setActive'])

const cashboxStore = useCashboxStore();

const { loading, run, failure } = useRequest();
const cashbox = computed(() => cashboxStore.cashboxes.find(box => box.id === props.cashboxId))

const { edit, editData, isChanged, startEdit, stopEdit } = useEdit(cashbox);

const editCashbox = async () => {
    if (!isChanged.value) {
        stopEdit();
        return
    }

    const res = await run(() => updateCashbox(props.projectId, props.cashboxId, editData));
    if(!res) return;

    stopEdit();

    await cashboxStore.refresh(props.projectId, [props.cashboxId])
}
</script>

<style src="~/assets/css/components/widgets/cashbox/item.scss"></style>
