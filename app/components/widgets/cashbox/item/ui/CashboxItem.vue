<template>
    <p v-if="failure" role="alert">{{ $t(failureKey(failure)) }}</p>
        <div class="CashboxItem"
             v-if="cashbox"    
        >
            <UButton v-if="!edit || !project.canEdit" class="FavoriteToggle" icon="i-lucide-star"
                :aria-pressed="favorite" :aria-label="$t('guide.favorite') + ' · ' + cashbox.title + ' #' + cashboxId"
                :title="$t(favorite ? 'guide.unpin' : 'guide.pin')" variant="ghost"
                :color="favorite ? 'primary' : 'neutral'" @click="toggleFavorite" />
            <button v-if="!edit || !project.canEdit" type="button" class="AccountLink"
                :aria-pressed="cashboxStore.activeId === cashboxId" @click="cashboxStore.setActive(cashbox); emit('selected')">
                <span>{{ cashbox.title }}</span>
                <small v-if="cashbox.description">{{ cashbox.description }}</small>
                <strong>{{ formatCurrency(cashbox.balance, $i18n.locale) }}</strong>
            </button>
            <div v-else>
                <CashboxField v-model="editData" edit is-editable :cashbox="cashbox" name="title" />
                <CashboxField v-model="editData" edit is-editable :cashbox="cashbox" name="description" />
            </div>

            <Button v-if="cashboxStore.stale.includes(cashboxId)" :label="$t('ledger.stale')"
                @click.stop="cashboxStore.refresh(projectId, [cashboxId])" />
            <div v-if="project.canEdit" class="CashboxItem__actions">
                <EditCashbox :editing="edit" :changed="isChanged" :loading="loading"
                    @start="startEdit"
                    @cancel="stopEdit"
                    @save="editCashbox"
                />
                
                <DeleteCashbox v-if="project.isOwner" :title="cashbox.title"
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

const emit = defineEmits<{ selected: [], favorite: [] }>()
const props = defineProps<{
    projectId: number
    cashboxId: number
    favorite: boolean
}>()


async function toggleFavorite(event: MouseEvent) {
    const button = event.currentTarget
    emit('favorite')
    // Moving the keyed card can detach its focused button.
    await nextTick()
    if (button instanceof HTMLElement && button.isConnected) button.focus({ preventScroll: event.detail > 0 })
}

const cashboxStore = useCashboxStore();
const project = useProjectStore()

const { loading, run, failure } = useRequest();
const cashbox = computed(() => cashboxStore.cashboxes.find(box => box.id === props.cashboxId))

const { edit, editData, isChanged, startEdit, stopEdit } = useEdit(cashbox);
watch(() => project.canEdit, allowed => { if (!allowed && edit.value) stopEdit() })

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
