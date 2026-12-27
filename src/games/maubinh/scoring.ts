import { groupByRank, rankOf, sortByRank, suitOf, type Card } from '../../core/cardEngine'
import { combinations, compareRank, evaluate, type HandRank } from '../../core/handRank'

/** Ba chi: đầu 3 lá, giữa 5 lá, cuối 5 lá. */
export type Rows = [Card[], Card[], Card[]]
export const ROW_SIZES = [3, 5, 5] as const
export const ROW_NAMES = ['Chi đầu', 'Chi giữa', 'Chi cuối'] as const

export const toRows = (cards: readonly Card[]): Rows => [cards.slice(0, 3), cards.slice(3, 8), cards.slice(8, 13)]

/** Binh lủng: chi sau yếu hơn chi trước. */
export function isFoul(rows: Rows): boolean {
  const [a, b, c] = rows.map(evaluate)
  return compareRank(a, b) > 0 || compareRank(b, c) > 0
}

/** Điểm thắng một chi, có thưởng cho bài mạnh. */
export function rowPoints(row: number, rank: HandRank): number {
  if (row === 0) return rank[0] === 3 ? 3 : 1
  if (rank[0] === 8) return row === 1 ? 10 : 5
  if (rank[0] === 7) return row === 1 ? 8 : 4
  if (rank[0] === 6 && row === 1) return 2
  return 1
}

export interface Special { name: string; points: number }

/** Tới trắng: thắng ngay không cần so chi. */
export function specialOf(cards: readonly Card[], rows?: Rows): Special | null {
  const groups = [...groupByRank(cards).values()].map((g) => g.length)
  const oneSuit = cards.every((c) => suitOf(c) === suitOf(cards[0]))
  if (groups.length === 13) return oneSuit ? { name: 'Sảnh rồng đồng hoa', points: 26 } : { name: 'Sảnh rồng', points: 13 }
  const pairs = groups.reduce((n, g) => n + Math.floor(g / 2), 0)
  if (pairs === 6 && groups.some((g) => g === 3)) return { name: 'Năm đôi một sám', points: 6 }
  if (pairs === 6) return { name: 'Lục phé bôn', points: 6 }
  if (rows) {
    if (rows.every((r) => r.every((c) => suitOf(c) === suitOf(r[0])))) return { name: 'Ba thùng', points: 6 }
    if (rows.every(isRun)) return { name: 'Ba sảnh', points: 6 }
  }
  return null
}
function isRun(row: Card[]): boolean {
  const ranks = row.map(rankOf).sort((a, b) => a - b)
  const ok = (r: number[]) => r.every((v, i) => i === 0 || v === r[i - 1] + 1)
  return ok(ranks) || (ranks.at(-1) === 14 && ok([1, ...ranks.slice(0, -1)]))
}

export interface Duel { rows: number[]; total: number; scoop: boolean }

/** So hai người, kết quả tính theo người thứ nhất. */
export function duel(a: Rows, b: Rows): Duel {
  const sa = specialOf(a.flat(), a)
  const sb = specialOf(b.flat(), b)
  if (sa || sb) {
    const [x, y] = [sa?.points ?? 0, sb?.points ?? 0]
    return { rows: [0, 0, 0], total: x === y ? 0 : x > y ? x : -y, scoop: false }
  }
  const fa = isFoul(a)
  const fb = isFoul(b)
  if (fa || fb) {
    if (fa && fb) return { rows: [0, 0, 0], total: 0, scoop: false }
    // Binh lủng thua trắng cả ba chi, nhân đôi
    const winner = (fa ? b : a).map((r, i) => rowPoints(i, evaluate(r)) * (fa ? -1 : 1))
    return { rows: winner, total: winner.reduce((x, y) => x + y, 0) * 2, scoop: true }
  }
  const rows = a.map((r, i) => {
    const [x, y] = [evaluate(r), evaluate(b[i])]
    const d = compareRank(x, y)
    return d === 0 ? 0 : d > 0 ? rowPoints(i, x) : -rowPoints(i, y)
  })
  const scoop = rows.every((r) => r > 0) || rows.every((r) => r < 0)
  return { rows, total: rows.reduce((x, y) => x + y, 0) * (scoop ? 2 : 1), scoop }
}

// Xác suất thắng ước lượng của từng loại bài ở mỗi chi, dùng cho tự xếp
const STRENGTH = [
  [0.15, 0.6, 0, 1.6],
  [0.02, 0.15, 0.42, 0.62, 0.72, 0.82, 1.3, 3, 4],
  [0, 0.02, 0.12, 0.25, 0.42, 0.62, 0.84, 1.8, 2.4],
]
const SPAN = [
  [0.3, 0.35, 0, 0.1],
  [0.1, 0.2, 0.15, 0.08, 0.08, 0.08, 0.1, 0.1, 0.1],
  [0.02, 0.08, 0.12, 0.12, 0.18, 0.2, 0.12, 0.1, 0.1],
]
function strength(row: number, r: HandRank): number {
  return STRENGTH[row][r[0]] + (SPAN[row][r[0]] * (r[1] - 2 + (r[2] ?? 0) / 15)) / 13
}

/** Gợi ý cách xếp mạnh, không bao giờ binh lủng. */
export function autoArrange(hand: readonly Card[]): Rows {
  let best: Rows | null = null
  let bestScore = -Infinity
  for (const back of combinations(hand, 5)) {
    const backRank = evaluate(back)
    const backScore = strength(2, backRank)
    const rest = hand.filter((c) => !back.includes(c))
    for (const front of combinations(rest, 3)) {
      const middle = rest.filter((c) => !front.includes(c))
      const midRank = evaluate(middle)
      if (compareRank(midRank, backRank) > 0) continue
      const frontRank = evaluate(front)
      if (compareRank(frontRank, midRank) > 0) continue
      const score = backScore + strength(1, midRank) + strength(0, frontRank)
      if (score > bestScore) {
        bestScore = score
        best = [front, middle, back]
      }
    }
  }
  return (best ?? toRows(sortByRank(hand).reverse())).map((r) => sortByRank(r)) as Rows
}
