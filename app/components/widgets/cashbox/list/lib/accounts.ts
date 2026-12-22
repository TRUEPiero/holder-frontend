import type { Cashbox } from '~/components/entities/cashbox'
import type { AccountOrder } from '~/stores/accountPreferences'

// Decimal may serialize very large or very small balances in exponential notation.
function decimal(value: string) {
    const parts = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d{1,3}))?$/i.exec(value)
    if (!parts) return null
    const [, sign = '', whole = '0', fraction = '', exponent = '0'] = parts
    return {
        units: BigInt(sign + whole + fraction),
        power: BigInt(exponent) - BigInt(fraction.length)
    }
}

function compareBalances(a: ReturnType<typeof decimal>, b: ReturnType<typeof decimal>) {
    if (!a || !b) return 0
    const power = a.power < b.power ? a.power : b.power
    const left = a.units * 10n ** (a.power - power)
    const right = b.units * 10n ** (b.power - power)
    return left < right ? -1 : left > right ? 1 : 0
}

export function visibleAccounts(accounts: readonly Cashbox[], query: string, locale: string,
    order: AccountOrder, favorites: ReadonlySet<number>) {
    const term = query.trim().toLocaleLowerCase(locale)
    const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true })
    const byBalance = order === 'balanceAsc' || order === 'balanceDesc'
    const direction = order === 'balanceDesc' || order === 'nameDesc' ? -1 : 1

    return accounts
        .filter(box => box.title.toLocaleLowerCase(locale).includes(term))
        .map(box => ({ box, favorite: favorites.has(box.id), balance: byBalance ? decimal(box.balance) : null }))
        .sort((a, b) => {
            if (a.favorite !== b.favorite) return a.favorite ? -1 : 1
            if (byBalance && !!a.balance !== !!b.balance) return a.balance ? -1 : 1
            const comparison = byBalance
                ? compareBalances(a.balance, b.balance)
                : collator.compare(a.box.title, b.box.title)
            return direction * comparison || a.box.id - b.box.id
        })
        .map(item => item.box)
}
