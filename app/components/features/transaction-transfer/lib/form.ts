import { normalizeAmount } from './transfer'
import * as z from 'zod'

export function useForm() {

    
    const schema = z.object({
        amount: z.string().refine(value => !!normalizeAmount(value), 'transaction.transfer.form.validation.incorrect_amount'),
        description: z.string(),
    })

    type Schema = z.output<typeof schema>

    const state = reactive<Schema>({
        amount: '',
        description: '',
    })

    const resetForm = () => {
        state.amount = '',
        state.description = ''
    }
    
    return {
        state,
        schema,
        resetForm
    }
}
