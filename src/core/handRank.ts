import { rankLabel, rankOf, suitOf, type Card } from './cardEngine'

export const HAND_NAMES = [
  'Mậu thầu', 'Đôi', 'Thú (hai đôi)', 'Sám cô', 'Sảnh', 'Thùng', 'Cù lũ', 'Tứ quý', 'Thùng phá sảnh',
] as const

/** [loại bài, các số phân định thắng thua...]. So sánh từ trái qua phải. */
export type HandRank = number[]

export function compareRank(a: HandRank, b: HandRank): number {
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}

/** Xếp hạng 3 lá (chỉ mậu thầu, đôi, sám) hoặc 5 lá. */
export function evaluate(cards: readonly Card[]): HandRank {
  const counts = new Map<number, number>()
  for (const c of cards) counts.set(rankOf(c), (counts.get(rankOf(c)) ?? 0) + 1)
  const groups = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])
  const ranks = groups.map((g) => g[0])
  const [first, second] = groups.map((g) => g[1])

  if (cards.length === 5 && ranks.length === 5) {
    const flush = cards.every((c) => suitOf(c) === suitOf(cards[0]))
    let high = ranks[0] - ranks[4] === 4 ? ranks[0] : 0
    if (ranks[0] === 14 && ranks[1] === 5) high = 5 // A-2-3-4-5
    if (high) return [flush ? 8 : 4, high]
    return [flush ? 5 : 0, ...ranks]
  }
  if (first === 4) return [7, ...ranks]
  if (first === 3) return [second === 2 ? 6 : 3, ...ranks]
  if (first === 2) return [second === 2 ? 2 : 1, ...ranks]
  return [0, ...ranks]
}

/** 5 lá mạnh nhất trong 5 đến 7 lá. */
export function bestOf(cards: readonly Card[]): { rank: HandRank; cards: Card[] } {
  let best: { rank: HandRank; cards: Card[] } | null = null
  for (const combo of combinations(cards, 5)) {
    const rank = evaluate(combo)
    if (!best || compareRank(rank, best.rank) > 0) best = { rank, cards: combo }
  }
  if (!best) throw new Error('Cần ít nhất 5 lá')
  return best
}

export function* combinations<T>(items: readonly T[], k: number, start = 0): Generator<T[]> {
  if (k === 0) {
    yield []
    return
  }
  for (let i = start; i <= items.length - k; i++)
    for (const rest of combinations(items, k - 1, i + 1)) yield [items[i], ...rest]
}

export function describeRank(r: HandRank): string {
  if (r[0] === 8 && r[1] === 14) return 'Thùng phá sảnh lớn'
  if (r[0] === 2) return `Thú ${rankLabel(r[1])} và ${rankLabel(r[2])}`
  const name = HAND_NAMES[r[0]]
  return r[0] === 0 || r[0] === 5 ? `${name} cao ${rankLabel(r[1])}` : `${name} ${rankLabel(r[1])}`
}
