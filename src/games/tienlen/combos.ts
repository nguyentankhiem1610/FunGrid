import { isRed, rankOf, sortTienLen, tienLenRank, tienLenValue, type Card } from '../../core/cardEngine'

export type ComboType = 'single' | 'pair' | 'triple' | 'quad' | 'straight' | 'pairs'
export interface Combo {
  type: ComboType
  /** Số lá; với đôi thông là số lá chứ không phải số đôi */
  size: number
  top: number
  cards: Card[]
}
const HEO = 15

/** Nhận diện bộ bài, trả về null nếu không hợp lệ. */
export function detect(input: readonly Card[]): Combo | null {
  const cards = sortTienLen(input)
  const n = cards.length
  if (!n || new Set(cards).size !== n) return null
  const ranks = cards.map(tienLenRank)
  const make = (type: ComboType): Combo => ({ type, size: n, top: tienLenValue(cards[n - 1]), cards })
  if (ranks.every((r) => r === ranks[0])) return n <= 4 ? make((['single', 'pair', 'triple', 'quad'] as const)[n - 1]) : null
  if (ranks[n - 1] === HEO) return null // Heo không nằm trong sảnh
  if (n >= 3 && ranks.every((r, i) => i === 0 || r === ranks[i - 1] + 1)) return make('straight')
  if (n >= 6 && n % 2 === 0 && ranks.every((r, i) => (i % 2 ? r === ranks[i - 1] : i === 0 || r === ranks[i - 1] + 1))) return make('pairs')
  return null
}

const isHeo = (c: Combo) => tienLenRank(c.cards[0]) === HEO

/** Bộ có thể bị chặt: heo lẻ, đôi heo, hoặc hàng (tứ quý, đôi thông). */
export function isChop(prev: Combo, next: Combo): boolean {
  if (next.type === 'pairs' && next.size === 6)
    return (prev.type === 'single' && isHeo(prev)) || (prev.type === 'pairs' && prev.size === 6 && next.top > prev.top)
  if (next.type === 'quad')
    return ((prev.type === 'single' || prev.type === 'pair') && isHeo(prev)) || (prev.type === 'pairs' && prev.size === 6) || (prev.type === 'quad' && next.top > prev.top)
  if (next.type === 'pairs' && next.size >= 8)
    return (
      ((prev.type === 'single' || prev.type === 'pair') && isHeo(prev)) || prev.type === 'quad' ||
      (prev.type === 'pairs' && (prev.size < next.size || (prev.size === next.size && next.top > prev.top)))
    )
  return false
}

export const beats = (prev: Combo, next: Combo): boolean =>
  (prev.type === next.type && prev.size === next.size && next.top > prev.top) || isChop(prev, next)

/** Điểm phạt khi bị chặt. */
export function chopValue(prev: Combo): number {
  if (prev.type === 'quad') return 4
  if (prev.type === 'pairs') return prev.size === 6 ? 3 : 5
  return heoPenalty(prev.cards)
}
export const heoPenalty = (cards: readonly Card[]) =>
  cards.filter((c) => rankOf(c) === 2).reduce((sum, c) => sum + (isRed(c) ? 2 : 1), 0)

/** Bài tới trắng ngay khi chia. */
export function instantWin(hand: readonly Card[]): string | null {
  const counts = new Map<number, number>()
  for (const c of hand) counts.set(tienLenRank(c), (counts.get(tienLenRank(c)) ?? 0) + 1)
  if (counts.get(HEO) === 4) return 'Tứ quý heo'
  if (Array.from({ length: 12 }, (_, i) => i + 3).every((r) => counts.has(r))) return 'Sảnh rồng'
  let run = 0
  for (let r = 3; r <= 14; r++) {
    run = (counts.get(r) ?? 0) >= 2 ? run + 1 : 0
    if (run === 5) return 'Năm đôi thông'
  }
  if ([...counts.values()].reduce((sum, n) => sum + Math.floor(n / 2), 0) >= 6) return 'Sáu đôi'
  return null
}
