/**
 * Bộ bài 52 lá dùng chung. Mỗi lá là một số 0..51:
 *   chất = card % 4  (0 ♠ bích, 1 ♣ chuồn, 2 ♦ rô, 3 ♥ cơ: đúng thứ tự Tiến Lên)
 *   số   = floor(card / 4) + 2  (2..14, với 11 J, 12 Q, 13 K, 14 A)
 */
export type Card = number
export type Rng = () => number

export const SUIT_SYMBOLS = ['♠', '♣', '♦', '♥'] as const
export const SUIT_NAMES = ['bích', 'chuồn', 'rô', 'cơ'] as const

export const suitOf = (c: Card) => c % 4
export const rankOf = (c: Card) => Math.floor(c / 4) + 2
export const isRed = (c: Card) => suitOf(c) >= 2
export const makeCard = (rank: number, suit: number): Card => (rank - 2) * 4 + suit

const FACE: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }
export const rankLabel = (rank: number) => FACE[rank] ?? String(rank)
export const cardLabel = (c: Card) => rankLabel(rankOf(c)) + SUIT_SYMBOLS[suitOf(c)]

/** Đọc "10♥", "Ah", "3s"... Tiện cho kiểm thử. */
export function parseCard(text: string): Card {
  const suitChar = text.slice(-1)
  const suit = Math.max('scdh'.indexOf(suitChar), SUIT_SYMBOLS.indexOf(suitChar as never))
  const label = text.slice(0, -1).toUpperCase()
  const rank = { J: 11, Q: 12, K: 13, A: 14 }[label] ?? Number(label)
  if (suit < 0 || !(rank >= 2 && rank <= 14)) throw new Error(`Lá bài không hợp lệ: ${text}`)
  return makeCard(rank, suit)
}
export const parseCards = (text: string) => text.trim().split(/\s+/).map(parseCard)

export const createDeck = (): Card[] => Array.from({ length: 52 }, (_, i) => i)

/** Số ngẫu nhiên [0, 1) từ nguồn mật mã của trình duyệt, khó đoán hơn Math.random. */
export const secureRandom: Rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32

/** Xáo Fisher-Yates, trả về mảng mới. */
export function shuffle<T>(items: readonly T[], rng: Rng = secureRandom): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export const freshDeck = (rng: Rng = secureRandom) => shuffle(createDeck(), rng)

/** Chia vòng tròn từng lá; các lá đã chia bị lấy khỏi deck. */
export function deal(deck: Card[], players: number, each: number): Card[][] {
  if (deck.length < players * each) throw new Error('Không đủ bài để chia')
  const hands: Card[][] = Array.from({ length: players }, () => [])
  for (let i = 0; i < each; i++) for (const hand of hands) hand.push(deck.pop()!)
  return hands
}

/** Giá trị theo Tiến Lên: 3 nhỏ nhất, 2 (heo) lớn nhất, sau đó xét chất. */
export const tienLenRank = (c: Card) => (rankOf(c) === 2 ? 15 : rankOf(c))
export const tienLenValue = (c: Card) => tienLenRank(c) * 4 + suitOf(c)

export const sortTienLen = (cards: readonly Card[]) => cards.slice().sort((a, b) => tienLenValue(a) - tienLenValue(b))
export const sortByRank = (cards: readonly Card[]) => cards.slice().sort((a, b) => b - a)
export const sortBySuit = (cards: readonly Card[]) => cards.slice().sort((a, b) => suitOf(b) - suitOf(a) || b - a)

export function groupByRank(cards: readonly Card[]): Map<number, Card[]> {
  const map = new Map<number, Card[]>()
  for (const c of cards) map.set(rankOf(c), [...(map.get(rankOf(c)) ?? []), c])
  return map
}

export const pick = <T,>(items: readonly T[], rng: Rng = secureRandom): T => items[Math.floor(rng() * items.length)]
