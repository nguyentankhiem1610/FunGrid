import { rankOf, type Card } from '../../core/cardEngine'

export type HandKind = 'bust' | 'normal' | 'nguLinh' | 'xiDach' | 'xiBang'
export interface HandValue { kind: HandKind; total: number }

/**
 * Át tính 1, 10 hoặc 11 khi có tối đa 3 lá; từ 4 lá trở lên chỉ tính 1.
 * Lấy tổng lớn nhất không quá 21, nếu không có thì lấy tổng nhỏ nhất.
 */
export function valueOf(cards: readonly Card[]): HandValue {
  const aces = cards.filter((c) => rankOf(c) === 14).length
  const base = cards.reduce((sum, c) => sum + (rankOf(c) === 14 ? 0 : Math.min(10, rankOf(c))), 0)
  let totals = [base]
  for (let i = 0; i < aces; i++) totals = totals.flatMap((t) => (cards.length <= 3 ? [t + 1, t + 10, t + 11] : [t + 1]))
  const ok = totals.filter((t) => t <= 21)
  const total = ok.length ? Math.max(...ok) : Math.min(...totals)

  if (cards.length === 2 && aces === 2) return { kind: 'xiBang', total: 21 }
  if (cards.length === 2 && aces === 1 && base === 10) return { kind: 'xiDach', total: 21 }
  if (total > 21) return { kind: 'bust', total }
  if (cards.length === 5) return { kind: 'nguLinh', total }
  return { kind: 'normal', total }
}

export const MULTIPLIER: Record<HandKind, number> = { bust: 1, normal: 1, nguLinh: 2, xiDach: 2, xiBang: 3 }
const ORDER: Record<HandKind, number> = { bust: 0, normal: 1, nguLinh: 2, xiDach: 3, xiBang: 4 }

/** Hệ số tiền Nhà Con nhận: dương là thắng, âm là thua, 0 là hòa. */
export function compareToDealer(player: readonly Card[], dealer: readonly Card[]): number {
  const p = valueOf(player)
  const d = valueOf(dealer)
  if (p.kind !== d.kind) return ORDER[p.kind] > ORDER[d.kind] ? MULTIPLIER[p.kind] : -MULTIPLIER[d.kind]
  if (p.kind === 'nguLinh') return p.total === d.total ? 0 : p.total < d.total ? 2 : -2
  if (p.kind !== 'normal' || p.total === d.total) return 0
  return p.total > d.total ? 1 : -1
}

export function describe(cards: readonly Card[]): string {
  const v = valueOf(cards)
  if (v.kind === 'xiBang') return 'Xì bàng'
  if (v.kind === 'xiDach') return 'Xì dách'
  if (v.kind === 'nguLinh') return `Ngũ linh ${v.total}`
  return v.kind === 'bust' ? `Quắc ${v.total}` : `${v.total} điểm`
}
