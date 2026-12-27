import { deal, freshDeck, type Card } from '../../core/cardEngine'
import { rule, type Ctx, type GameLogic, type GamePlayer } from '../../core/types'
import { compareToDealer, describe, valueOf } from './hand'

export const MIN_PLAYER = 16
export const MIN_DEALER = 15
export const BETS = [10, 20, 50, 100, 200]
const START_CHIPS = 1000
const BET_MS = 20_000
const TURN_MS = 25_000
const DEALER_MS = 60_000

export interface Seat extends GamePlayer {
  chips: number
  gained: number
  bet: number
  /** Đã được xét bài */
  settled: boolean
  done: boolean
}
export interface State {
  phase: 'betting' | 'players' | 'dealer' | 'result'
  seats: Seat[]
  dealer: string
  turn: string
  turnStart: number
  deadline: number
  deck: Card[]
  hands: Record<string, Card[]>
  round: number
  events: number
}
export interface Pub {
  phase: State['phase']
  seats: Seat[]
  dealer: string
  turn: string
  deadline: number
  total: number
  counts: Record<string, number>
  /** Bài đã lật cho cả bàn xem */
  shown: Record<string, Card[]>
  labels: Record<string, string>
  round: number
  events: number
}
export interface Priv { hand: Card[]; dealerHand: Card[] | null }
export type Action =
  | { type: 'bet'; amount: number } | { type: 'draw' } | { type: 'stand' }
  | { type: 'check'; uid: string } | { type: 'checkAll' } | { type: 'next' }

const seatOf = (s: State, uid: string) => s.seats.find((p) => p.uid === uid)
const sons = (s: State) => s.seats.filter((p) => p.uid !== s.dealer)

function settle(s: State, seat: Seat) {
  if (seat.settled) return
  const amount = compareToDealer(s.hands[seat.uid], s.hands[s.dealer]) * seat.bet
  const dealer = seatOf(s, s.dealer)!
  seat.gained += amount
  seat.chips += amount
  dealer.gained -= amount
  dealer.chips -= amount
  seat.settled = seat.done = true
  s.events++
}
function finish(s: State) {
  sons(s).forEach((p) => settle(s, p))
  s.phase = 'result'
  s.turn = ''
  s.deadline = 0
}
function setTurn(s: State, uid: string, ms: number, ctx: Ctx) {
  s.turn = uid
  s.turnStart = ctx.now
  s.deadline = ctx.now + ms
}
function nextPlayer(s: State, ctx: Ctx) {
  const next = sons(s).find((p) => !p.done)
  if (next) return setTurn(s, next.uid, TURN_MS, ctx)
  if (sons(s).every((p) => p.settled)) return finish(s)
  s.phase = 'dealer'
  setTurn(s, s.dealer, DEALER_MS, ctx)
}

export function dealCards(s: State, ctx: Ctx, deck = freshDeck(ctx.rng)) {
  const hands = deal(deck, s.seats.length, 2)
  s.deck = deck
  s.hands = Object.fromEntries(s.seats.map((p, i) => [p.uid, hands[i]]))
  s.phase = 'players'
  s.events++
  const special = (uid: string) => ['xiBang', 'xiDach'].includes(valueOf(s.hands[uid]).kind)
  // Nhà cái có xì bàng hoặc xì dách thì xét cả làng ngay
  if (special(s.dealer)) return finish(s)
  sons(s).filter((p) => special(p.uid)).forEach((p) => settle(s, p))
  nextPlayer(s, ctx)
}

function begin(players: GamePlayer[], ctx: Ctx, prev?: State): State {
  const seats = players.map((p) => ({
    ...p, chips: prev?.seats.find((x) => x.uid === p.uid)?.chips ?? START_CHIPS, gained: 0, bet: 0, settled: false, done: false,
  }))
  let dealer = players[0].uid
  if (prev) {
    // Xoay cái: người kế tiếp nhà cái cũ mà vẫn còn trong phòng
    const order = prev.seats.map((p) => p.uid)
    const at = order.indexOf(prev.dealer)
    const next = [...order.slice(at + 1), ...order.slice(0, at + 1)].find((u) => u !== prev.dealer && players.some((p) => p.uid === u))
    dealer = next ?? players.find((p) => p.uid !== prev.dealer)?.uid ?? dealer
  }
  return {
    phase: 'betting', seats, dealer, turn: '', turnStart: ctx.now, deadline: ctx.now + BET_MS, deck: [], hands: {},
    round: (prev?.round ?? 0) + 1, events: 0,
  }
}

function draw(s: State, uid: string, ctx: Ctx) {
  const hand = s.hands[uid]
  rule(hand.length < 5, 'Đã đủ 5 lá')
  rule(valueOf(hand).kind !== 'bust', 'Bạn đã quắc')
  hand.push(s.deck.pop()!)
  s.events++
  const over = hand.length === 5 || valueOf(hand).kind === 'bust'
  if (uid === s.dealer) {
    if (over) finish(s)
    else setTurn(s, uid, DEALER_MS, ctx)
  } else if (over) {
    seatOf(s, uid)!.done = true
    nextPlayer(s, ctx)
  } else setTurn(s, uid, TURN_MS, ctx)
}

export const logic: GameLogic<State, Pub, Priv, Action> = {
  init: (players, _settings, ctx) => begin(players, ctx),
  act(s, uid, a, ctx) {
    if (a.type === 'next') {
      rule(s.phase === 'result' && uid === ctx.hostUid && ctx.roomPlayers.length >= 2, 'Chưa mở ván mới được')
      Object.assign(s, begin(ctx.roomPlayers, ctx, s))
      return
    }
    const seat = seatOf(s, uid)
    rule(seat, 'Bạn không ở trong ván này')
    if (a.type === 'bet') {
      rule(s.phase === 'betting' && uid !== s.dealer && !seat.bet && BETS.includes(a.amount), 'Không đặt cược được lúc này')
      seat.bet = a.amount
      s.events++
      if (sons(s).every((p) => p.bet)) dealCards(s, ctx)
      return
    }
    rule((s.phase === 'players' || s.phase === 'dealer') && s.turn === uid, 'Chưa tới lượt bạn')
    const isDealer = uid === s.dealer
    if (a.type === 'draw') return draw(s, uid, ctx)
    const { total } = valueOf(s.hands[uid])
    if (a.type === 'stand') {
      rule(!isDealer && total >= MIN_PLAYER, `Chưa đủ tuổi: cần ít nhất ${MIN_PLAYER} điểm`)
      seat.done = true
      nextPlayer(s, ctx)
      return
    }
    rule(isDealer && total >= MIN_DEALER, `Nhà cái cần ít nhất ${MIN_DEALER} điểm mới được xét`)
    if (a.type === 'checkAll') return finish(s)
    if (a.type === 'check') {
      const target = sons(s).find((p) => p.uid === a.uid && !p.settled)
      rule(target, 'Người này đã xét rồi')
      settle(s, target)
      if (sons(s).every((p) => p.settled)) finish(s)
    }
  },
  tick(s, ctx) {
    if (s.phase === 'result') return false
    if (s.phase === 'betting') {
      if (ctx.now < s.deadline) return false
      sons(s).forEach((p) => (p.bet ||= BETS[0]))
      dealCards(s, ctx)
      return true
    }
    const limit = ctx.isOnline(s.turn) ? s.deadline : Math.min(s.deadline, s.turnStart + 6000)
    if (ctx.now < limit) return false
    // Hết giờ: chưa đủ tuổi thì rút, đủ rồi thì dằn hoặc xét cả làng
    const isDealer = s.turn === s.dealer
    if (valueOf(s.hands[s.turn]).total < (isDealer ? MIN_DEALER : MIN_PLAYER)) draw(s, s.turn, ctx)
    else if (isDealer) finish(s)
    else {
      seatOf(s, s.turn)!.done = true
      nextPlayer(s, ctx)
    }
    return true
  },
  publicView(s) {
    const shown = Object.fromEntries(
      Object.entries(s.hands).filter(([uid]) => s.phase === 'result' || (uid !== s.dealer && seatOf(s, uid)?.settled)),
    )
    return {
      phase: s.phase, seats: s.seats, dealer: s.dealer, turn: s.turn, deadline: s.deadline,
      total: (s.phase === 'betting' ? BET_MS : s.phase === 'dealer' ? DEALER_MS : TURN_MS) / 1000,
      counts: Object.fromEntries(Object.entries(s.hands).map(([u, h]) => [u, h.length])),
      shown, labels: Object.fromEntries(Object.entries(shown).map(([u, h]) => [u, describe(h)])),
      round: s.round, events: s.events,
    }
  },
  privateView(s, uid) {
    if (!s.hands[uid]) return null
    // Người đã được xét thì thấy bài nhà cái tại thời điểm đó trở đi
    return { hand: s.hands[uid], dealerHand: uid !== s.dealer && seatOf(s, uid)?.settled ? s.hands[s.dealer] : null }
  },
}
