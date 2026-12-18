import * as z from 'zod'

export function useForm() {
    
    const schema = z.object({
        login: z.email('auth.form.validation.invalid_email'),
        password: z.string('auth.form.validation.pass_required').min(8, 'auth.form.validation.pass_min_char'),
    })

    type Schema = z.output<typeof schema>

    const state = reactive<Schema>({
        login: '',
        password: '',
    })

    return {
        schema,
        state
    }
}
