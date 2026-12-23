import { nextTick, onScopeDispose, ref } from 'vue'

export function useRuleDialog(busy: Readonly<{ value: boolean }>, cancel?: () => void) {
    const element = ref<HTMLDialogElement>()
    let trigger: HTMLElement | null = null

    function dismiss() {
        if (busy.value) return
        close()
        cancel?.()
    }

    function onKey(event: KeyboardEvent) {
        if (event.key !== 'Escape' || !element.value?.open) return
        event.preventDefault()
        event.stopPropagation()
        dismiss()
    }

    function close() {
        window.removeEventListener('keydown', onKey, true)
        element.value?.close()
        if (trigger?.isConnected) trigger.focus()
        trigger = null
    }

    async function open() {
        const dialog = element.value
        if (!dialog || dialog.open || busy.value) return
        trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
        dialog.showModal()
        window.addEventListener('keydown', onKey, true)
        await nextTick()
        if (!dialog.open) return
        const input = dialog.querySelector<HTMLInputElement>('input:not([disabled])')
        const button = dialog.querySelector<HTMLButtonElement>('button:not([disabled])')
        const target = input ?? button
        target?.focus()
    }

    onScopeDispose(() => {
        if (typeof window !== 'undefined') window.removeEventListener('keydown', onKey, true)
    })
    return { element, open, close, dismiss }
}
