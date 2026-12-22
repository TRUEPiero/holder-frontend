<script setup lang="ts">
import type { Cashbox } from '~/components/entities/cashbox'
import { TransactionHistory } from '~/components/features/transaction-history'
import { TransferModal as Transfer } from '~/components/features/transaction-transfer'
import BudgetPlanning from './BudgetPlanning.vue'
import ProjectSummary from './ProjectSummary.vue'
import CashboxBudgetPanel from './CashboxBudgetPanel.vue'

const props = defineProps<{ projectId: number, section: 'overview' | 'operations' | 'budgets', cashbox?: Cashbox }>()
const emit = defineEmits<{ select: [] }>()
const transfer = ref<InstanceType<typeof Transfer>>()
const projectStore = useProjectStore()
const cashboxStore = useCashboxStore()

function showFavoriteAccount(id: number) {
    const target = cashboxStore.cashboxes.find(box => box.id === id)
    if (target && target.id !== props.cashbox?.id) {
        cashboxStore.setActive(target)
        emit('select')
    }
}
</script>

<template>
    <div class="ProjectInfo space-y-6">
        <ProjectSummary v-if="section === 'overview'" :project-id="projectId" />
        <template v-else>
            <div v-if="cashbox" class="CashboxInfo__main">
                <div class="AccountHero">
                    <div class="AccountBalance">
                        <h2>{{ cashbox.title }}</h2>
                        <strong><span class="sr-only">{{ $t('look.current') }} </span>{{ formatCurrency(cashbox.balance, $i18n.locale) }}</strong>
                        <p v-if="cashboxStore.stale.includes(cashbox.id)">{{ $t('ledger.stale') }}</p>
                    </div>
                    <Transfer ref="transfer" v-if="section === 'operations' && projectStore.canEdit" @posted="showFavoriteAccount" :key="cashbox.id" :project-id="projectId" :cashbox-id="cashbox.id" />
                </div>

                <CashboxBudgetPanel v-if="section === 'budgets'"
                    :key="projectStore.generation + '-' + cashbox.id"
                    :project-id="projectId" :cashbox-id="cashbox.id" />
                <TransactionHistory @repeat="transfer?.openRepeat($event)" v-else :key="'history-' + projectStore.generation + '-' + cashbox.id"
                    :project-id="projectId" :cashbox-id="cashbox.id" />
            </div>
            <p v-else class="text-muted">{{ $t('workspace.choose') }}</p>
            <BudgetPlanning v-if="section === 'budgets'" :pid="projectId" />
        </template>
    </div>
</template>

<style src="~/assets/css/components/widgets/project/info.scss"></style>
