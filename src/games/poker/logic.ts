import { freshDeck, type Card } from '../../core/cardEngine'
import { bestOf, compareRank, describeRank } from '../../core/handRank'
import { rule, type Ctx, type GameLogic, type GamePlayer } from '../../core/types'

export type Street = 'preflop' | 'flop' | 'turn' | 'river'
export interface Seat extends GamePlayer {
  chips: number
  /** Đã cược trong vòng này */
  bet: number
  /** Đã bỏ vào hũ trong cả ván */
  invested: number
  folded: boolean
  allIn: boolean
  acted: boolean
  /** Ngồi ngoài ván này (hết chip) */
  out: boolean
  last: string
  gained: number
}
export interface State {
  phase: 'betting' | 'runout' | 'result'
  street: Street
  seats: Seat[]
  hole: Record<string, Card[]>
  board: Card[]
  deck: Card[]
  dealer: string
  small: string
  big: string
  turn: string
  turnStart: number
  deadline: number
  currentBet: number
  minRaise: number
  blind: number
  startChips: number
  /** Có người lật bài so hay mọi người đã bỏ */
  showdown: boolean
  winners: { uid: string; amount: number; hand: string; cards: Card[] }[]
  round: number
  moves: number
}
export interface Pub extends Omit<State, 'hole' | 'deck' | 'turnStart' | 'startChips'> {
  pot: number
  shown: Record<string, Card[]>
  total: number
}
export interface Priv { hole: Card[] }
export type Action =
  | { type: 'fold' } | { type: 'call' } | { type: 'raise'; to: number } | { type: 'next' } | { type: 'rebuy' }

const TURN_MS = 30_000
const RUNOUT_MS = 1800

const find = (s: State, uid: string) => s.seats.find((p) => p.uid === uid)
const contenders = (s: State) => s.seats.filter((p) => !p.folded && !p.out)
const canAct = (p: Seat) => !p.folded && !p.out && !p.allIn

function after(s: State, uid: string, ok: (p: Seat) => boolean): Seat | undefined {
  const at = s.seats.findIndex((p) => p.uid === uid)
  for (let i = 1; i <= s.seats.length; i++) {
    const p = s.seats[(at + i) % s.seats.length]
    if (ok(p)) return p
  }
}
function put(p: Seat, amount: number) {
  const paid = Math.min(amount, p.chips)
  p.chips -= paid
  p.bet += paid
  p.invested += paid
  if (p.chips === 0) p.allIn = true
}
function setTurn(s: State, uid: string, ctx: Ctx) {
  s.turn = uid
  s.turnStart = ctx.now
  s.deadline = ctx.now + TURN_MS
}

/** Chia hũ chính và các hũ phụ theo mức cược của từng người. */
export function splitPots(seats: Pick<Seat, 'uid' | 'invested' | 'folded' | 'out'>[]): { amount: number; eligible: string[] }[] {
  const pots: { amount: number; eligible: string[] }[] = []
  let level = 0
  for (const cap of [...new Set(seats.filter((p) => !p.folded && !p.out).map((p) => p.invested))].sort((a, b) => a - b)) {
    const amount = seats.reduce((sum, p) => sum + Math.max(0, Math.min(p.invested, cap) - level), 0)
    const eligible = seats.filter((p) => !p.folded && !p.out && p.invested >= cap).map((p) => p.uid)
    if (amount) pots.push({ amount, eligible })
    level = cap
  }
  // Tiền của người đã bỏ bài vượt quá mức cao nhất còn lại
  const rest = seats.reduce((sum, p) => sum + Math.max(0, p.invested - level), 0)
  if (rest && pots.length) pots[pots.length - 1].amount += rest
  return pots
}

function finish(s: State) {
  const alive = contenders(s)
  s.showdown = alive.length > 1
  const won = new Map<string, number>()
  const credited = new Map<string, number>()
  const best = new Map(s.showdown ? alive.map((p) => [p.uid, bestOf([...s.hole[p.uid], ...s.board])]) : [])
  // Thứ tự nhận chip lẻ bắt đầu từ bên trái dealer
  const order: string[] = []
  const at = s.seats.findIndex((p) => p.uid === s.dealer)
  for (let i = 1; i <= s.seats.length; i++) order.push(s.seats[(at + i) % s.seats.length].uid)
  for (const pot of splitPots(s.seats)) {
    let top = pot.eligible
    if (s.showdown) {
      const max = pot.eligible.map((u) => best.get(u)!.rank).reduce((a, b) => (compareRank(a, b) >= 0 ? a : b))
      top = order.filter((u) => pot.eligible.includes(u) && compareRank(best.get(u)!.rank, max) === 0)
    }
    const share = Math.floor(pot.amount / top.length)
    let odd = pot.amount - share * top.length
    for (const u of top) {
      const amount = share + (odd-- > 0 ? 1 : 0)
      won.set(u, (won.get(u) ?? 0) + amount)
      // Phần cược thừa không ai theo chỉ là trả lại, không tính là thắng
      if (!s.showdown || pot.eligible.length > 1) credited.set(u, (credited.get(u) ?? 0) + amount)
    }
  }
  for (const p of s.seats) {
    p.chips += won.get(p.uid) ?? 0
    p.gained = (won.get(p.uid) ?? 0) - p.invested
    p.bet = 0
  }
  s.winners = [...credited].map(([uid, amount]) => ({
    uid, amount, hand: best.has(uid) ? describeRank(best.get(uid)!.rank) : '', cards: best.get(uid)?.cards ?? [],
  }))
  s.phase = 'result'
  s.turn = ''
  s.deadline = 0
}

function nextStreet(s: State, ctx: Ctx) {
  for (const p of s.seats) {
    p.bet = 0
    p.acted = false
    if (!p.folded && !p.allIn && !p.out) p.last = ''
  }
  s.currentBet = 0
  s.minRaise = s.blind
  if (s.street === 'river') return finish(s)
  s.deck.pop() // Bỏ một lá trước khi lật
  if (s.street === 'preflop') {
    s.board.push(s.deck.pop()!, s.deck.pop()!, s.deck.pop()!)
    s.street = 'flop'
  } else {
    s.board.push(s.deck.pop()!)
    s.street = s.street === 'flop' ? 'turn' : 'river'
  }
  s.moves++
  if (s.seats.filter(canAct).length <= 1) {
    // Không còn ai để cược: lật dần các lá còn lại
    s.phase = 'runout'
    s.turn = ''
    s.deadline = ctx.now + RUNOUT_MS
    return
  }
  setTurn(s, after(s, s.dealer, canAct)!.uid, ctx)
}

function advance(s: State, uid: string, ctx: Ctx) {
  s.moves++
  if (contenders(s).length === 1) return finish(s)
  const next = after(s, uid, (p) => canAct(p) && (!p.acted || p.bet < s.currentBet))
  if (next) return setTurn(s, next.uid, ctx)
  nextStreet(s, ctx)
}

export function begin(players: GamePlayer[], blind: number, startChips: number, ctx: Ctx, prev?: State, deck = freshDeck(ctx.rng)): State {
  const seats: Seat[] = players.map((p) => {
    const chips = prev?.seats.find((x) => x.uid === p.uid)?.chips ?? startChips
    return { ...p, chips, bet: 0, invested: 0, folded: false, allIn: false, acted: false, out: chips <= 0, last: '', gained: 0 }
  })
  const inHand = (p: Seat) => !p.out
  const s: State = {
    phase: 'betting', street: 'preflop', seats, hole: {}, board: [], deck, dealer: seats.find(inHand)!.uid, small: '', big: '', turn: '',
    turnStart: 0, deadline: 0, currentBet: blind, minRaise: blind, blind, startChips, showdown: false, winners: [],
    round: (prev?.round ?? 0) + 1, moves: 0,
  }
  if (prev) {
    const order = prev.seats.map((p) => p.uid)
    const at = order.indexOf(prev.dealer)
    s.dealer = [...order.slice(at + 1), ...order.slice(0, at + 1)].find((u) => seats.some((p) => p.uid === u && !p.out)) ?? s.dealer
  }
  const active = seats.filter(inHand)
  // Hai người: dealer đặt small blind và đi trước ở preflop
  const small = active.length === 2 ? find(s, s.dealer)! : after(s, s.dealer, inHand)!
  const big = after(s, small.uid, inHand)!
  put(small, blind / 2)
  put(big, blind)
  small.last = 'Small blind'
  big.last = 'Big blind'
  s.small = small.uid
  s.big = big.uid
  for (const p of active) s.hole[p.uid] = [deck.pop()!, deck.pop()!]
  const first = after(s, big.uid, (p) => canAct(p) && (p.bet < s.currentBet || !p.acted))
  const others = seats.filter(canAct)
  if (!first || (others.length === 1 && others[0].bet >= Math.max(...active.filter((p) => p !== others[0]).map((p) => p.bet)))) nextStreet(s, ctx)
  else setTurn(s, first.uid, ctx)
  return s
}

function doAction(s: State, uid: string, a: Action, ctx: Ctx) {
  rule(s.phase === 'betting' && s.turn === uid, 'Chưa tới lượt bạn')
  const p = find(s, uid)!
  p.acted = true
  if (a.type === 'fold') {
    p.folded = true
    p.last = 'Fold'
  } else if (a.type === 'call') {
    const need = s.currentBet - p.bet
    put(p, need)
    p.last = p.allIn ? 'All in' : need > 0 ? 'Call' : 'Check'
  } else if (a.type === 'raise') {
    const max = p.bet + p.chips
    const to = Math.floor(a.to)
    rule(Number.isFinite(to) && to > s.currentBet && to <= max, 'Mức raise không hợp lệ')
    rule(to >= s.currentBet + s.minRaise || to === max, `Phải raise ít nhất ${s.currentBet + s.minRaise}`)
    const step = to - s.currentBet
    const verb = s.currentBet > 0 ? 'Raise' : 'Bet'
    if (step >= s.minRaise) s.minRaise = step
    s.currentBet = to
    put(p, to - p.bet)
    p.last = p.allIn ? `All in ${to}` : `${verb} ${to}`
    // Mọi người phải phản hồi mức cược mới
    for (const q of s.seats) if (q !== p) q.acted = false
  }
  advance(s, uid, ctx)
}

export const logic: GameLogic<State, Pub, Priv, Action> = {
  init: (players, settings, ctx) => begin(players, settings.blind, settings.chips, ctx),
  act(s, uid, a, ctx) {
    if (a.type === 'rebuy') {
      const p = find(s, uid)
      rule(s.phase === 'result' && p && p.chips <= 0, 'Bạn vẫn còn chip')
      p.chips = s.startChips
      return
    }
    if (a.type === 'next') {
      rule(s.phase === 'result' && uid === ctx.hostUid, 'Chỉ chủ phòng được chia ván mới')
      const ready = ctx.roomPlayers.filter((p) => (find(s, p.uid)?.chips ?? s.startChips) > 0)
      rule(ready.length >= 2, 'Cần ít nhất 2 người còn chip')
      Object.assign(s, begin(ctx.roomPlayers, s.blind, s.startChips, ctx, s))
      return
    }
    doAction(s, uid, a, ctx)
  },
  tick(s, ctx) {
    if (s.phase === 'result') return false
    if (s.phase === 'runout') {
      if (ctx.now < s.deadline) return false
      nextStreet(s, ctx)
      return true
    }
    const limit = ctx.isOnline(s.turn) ? s.deadline : Math.min(s.deadline, s.turnStart + 6000)
    if (ctx.now < limit) return false
    doAction(s, s.turn, find(s, s.turn)!.bet >= s.currentBet ? { type: 'call' } : { type: 'fold' }, ctx)
    return true
  },
  publicView({ hole, deck: _d, turnStart: _t, startChips: _s, ...rest }) {
    // Lật bài khi so hoặc khi tất tay không còn ai cược được
    const open = rest.phase === 'runout' || (rest.phase === 'result' && rest.showdown)
    return {
      ...rest,
      pot: rest.seats.reduce((sum, p) => sum + p.invested, 0),
      shown: open ? Object.fromEntries(rest.seats.filter((p) => !p.folded && !p.out).map((p) => [p.uid, hole[p.uid]])) : {},
      total: TURN_MS / 1000,
    }
  },
  privateView: (s, uid) => (s.hole[uid] ? { hole: s.hole[uid] } : null),
}
