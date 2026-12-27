import { cardLabel, deal, freshDeck, sortTienLen, tienLenValue, type Card } from '../../core/cardEngine'
import { rule, type Ctx, type GameLogic, type GamePlayer } from '../../core/types'
import { beats, chopValue, detect, heoPenalty, instantWin, isChop, type Combo } from './combos'

export interface Seat extends GamePlayer { score: number; gained: number }
interface Trick { combo: Combo; by: string }
export interface Move { uid: string; text: string }
export interface State {
  phase: 'playing' | 'result'
  seats: Seat[]
  hands: Record<string, Card[]>
  turn: string
  turnStart: number
  deadline: number
  turnTime: number
  trick: Trick | null
  passed: string[]
  /** Người về theo thứ tự */
  finished: string[]
  /** Điểm chặt đang treo, chặt chồng thì cộng dồn cho người bị chặt sau cùng */
  chop: { points: number; by: string; victim: string } | null
  mustInclude: Card | null
  lastWinner: string | null
  instant: { uid: string; name: string } | null
  round: number
  move: Move | null
  moves: number
}
export interface Pub extends Omit<State, 'hands' | 'turnStart'> {
  counts: Record<string, number>
  revealed: Record<string, Card[]> | null
}
export interface Priv { hand: Card[] }
export type Action = { type: 'play'; cards: Card[] } | { type: 'pass' } | { type: 'next' }

const PLACE_POINTS: Record<number, number[]> = { 2: [1, -1], 3: [2, 0, -2], 4: [3, 1, -1, -3] }
const INSTANT_POINTS = 6

function add(s: State, uid: string, points: number) {
  const seat = s.seats.find((p) => p.uid === uid)
  if (!seat) return
  seat.score += points
  seat.gained += points
}
const inPlay = (s: State) => s.seats.map((p) => p.uid).filter((u) => !s.finished.includes(u))

function setTurn(s: State, uid: string, ctx: Ctx) {
  s.turn = uid
  s.turnStart = ctx.now
  s.deadline = ctx.now + s.turnTime * 1000
}

/** Người kế tiếp theo vòng còn được đánh. */
function after(s: State, uid: string, ok: (u: string) => boolean): string | null {
  const order = s.seats.map((p) => p.uid)
  const start = order.indexOf(uid)
  for (let i = 1; i <= order.length; i++) {
    const u = order[(start + i) % order.length]
    if (!s.finished.includes(u) && ok(u)) return u
  }
  return null
}

function settleChop(s: State) {
  if (!s.chop) return
  add(s, s.chop.by, s.chop.points)
  add(s, s.chop.victim, -s.chop.points)
  s.chop = null
}

function advance(s: State, ctx: Ctx) {
  const next = after(s, s.turn, (u) => !s.passed.includes(u) && u !== s.trick?.by)
  if (next) return setTurn(s, next, ctx)
  // Hết người chặn: người đánh sau cùng mở vòng mới, nếu đã về thì người kế tiếp hưởng sái
  const leader = s.trick!.by
  settleChop(s)
  s.trick = null
  s.passed = []
  setTurn(s, s.finished.includes(leader) ? after(s, leader, () => true)! : leader, ctx)
}

function finishRound(s: State) {
  settleChop(s)
  const [last] = inPlay(s)
  // Thối heo: người bét trả cho người về ngay trước
  const rotten = heoPenalty(s.hands[last])
  if (rotten) {
    add(s, last, -rotten)
    add(s, s.finished.at(-1)!, rotten)
  }
  s.finished.push(last)
  s.finished.forEach((uid, i) => add(s, uid, PLACE_POINTS[s.seats.length][i]))
  s.lastWinner = s.finished[0]
  s.phase = 'result'
  s.deadline = 0
}

function play(s: State, uid: string, cards: Card[], ctx: Ctx) {
  const hand = s.hands[uid]
  rule(Array.isArray(cards) && cards.every((c) => hand?.includes(c)), 'Bạn không có lá bài này')
  const combo = detect(cards)
  rule(combo, 'Bộ bài không hợp lệ')
  const prev = s.trick?.combo
  const fourPairs = combo.type === 'pairs' && combo.size >= 8
  const outOfTurn = s.turn !== uid || s.passed.includes(uid)
  // Bốn đôi thông được chặt không cần đợi lượt
  rule(!outOfTurn || (fourPairs && prev && isChop(prev, combo) && s.trick!.by !== uid), 'Chưa tới lượt bạn')
  if (prev) rule(beats(prev, combo), 'Bài không đủ lớn')
  else if (s.mustInclude !== null) rule(cards.includes(s.mustInclude), `Lượt đầu phải có lá ${cardLabel(s.mustInclude)}`)

  const chopped = prev && isChop(prev, combo)
  if (chopped) s.chop = { points: (s.chop?.points ?? 0) + chopValue(prev), by: uid, victim: s.trick!.by }
  s.mustInclude = null
  s.hands[uid] = hand.filter((c) => !cards.includes(c))
  s.trick = { combo, by: uid }
  s.passed = s.passed.filter((u) => u !== uid)
  s.move = { uid, text: chopped ? 'Chặt!' : '' }
  s.moves++
  s.turn = uid
  if (!s.hands[uid].length) {
    s.finished.push(uid)
    s.move.text = ['Về nhất!', 'Về nhì', 'Về ba'][s.finished.length - 1]
    if (inPlay(s).length === 1) return finishRound(s)
  }
  advance(s, ctx)
}

function pass(s: State, uid: string, ctx: Ctx) {
  rule(s.turn === uid, 'Chưa tới lượt bạn')
  rule(s.trick, 'Bạn đang mở vòng, phải đánh bài')
  s.passed.push(uid)
  s.move = { uid, text: 'Bỏ lượt' }
  s.moves++
  advance(s, ctx)
}

export function startRound(players: GamePlayer[], turnTime: number, ctx: Ctx, prev?: State, hands?: Card[][]): State {
  const dealt = hands ?? deal(freshDeck(ctx.rng), players.length, 13)
  const seats = players.map((p) => ({ ...p, score: prev?.seats.find((x) => x.uid === p.uid)?.score ?? 0, gained: 0 }))
  const s: State = {
    phase: 'playing', seats, hands: Object.fromEntries(players.map((p, i) => [p.uid, sortTienLen(dealt[i])])),
    turn: '', turnStart: 0, deadline: 0, turnTime, trick: null, passed: [], finished: [], chop: null, mustInclude: null,
    lastWinner: null, instant: null, round: (prev?.round ?? 0) + 1, move: null, moves: 0,
  }
  for (const p of seats) {
    const name = instantWin(s.hands[p.uid])
    if (!name) continue
    s.instant = { uid: p.uid, name }
    s.phase = 'result'
    s.lastWinner = p.uid
    s.finished = [p.uid]
    for (const q of seats) add(s, q.uid, q.uid === p.uid ? INSTANT_POINTS * (seats.length - 1) : -INSTANT_POINTS)
    return s
  }
  const winner = prev?.lastWinner
  if (winner && s.hands[winner]) setTurn(s, winner, ctx)
  else {
    // Ván đầu: ai giữ lá nhỏ nhất (thường là 3 bích) đi trước và phải đánh lá đó
    const lowest = seats.map((p) => s.hands[p.uid][0]).sort((a, b) => tienLenValue(a) - tienLenValue(b))[0]
    s.mustInclude = lowest
    setTurn(s, seats.find((p) => s.hands[p.uid][0] === lowest)!.uid, ctx)
  }
  return s
}

export const logic: GameLogic<State, Pub, Priv, Action> = {
  init: (players, settings, ctx) => startRound(players, settings.turnTime, ctx),
  act(s, uid, a, ctx) {
    if (a.type === 'next') {
      rule(s.phase === 'result' && uid === ctx.hostUid, 'Chỉ chủ phòng được chia ván mới')
      rule(ctx.roomPlayers.length >= 2, 'Cần ít nhất 2 người')
      Object.assign(s, startRound(ctx.roomPlayers, s.turnTime, ctx, s))
      return
    }
    rule(s.phase === 'playing' && s.hands[uid], 'Ván đã kết thúc')
    if (a.type === 'play') play(s, uid, a.cards, ctx)
    else if (a.type === 'pass') pass(s, uid, ctx)
  },
  tick(s, ctx) {
    if (s.phase !== 'playing') return false
    const limit = ctx.isOnline(s.turn) ? s.deadline : Math.min(s.deadline, s.turnStart + 6000)
    if (ctx.now < limit) return false
    if (s.trick) pass(s, s.turn, ctx)
    else play(s, s.turn, [s.hands[s.turn][0]], ctx)
    return true
  },
  publicView({ hands, turnStart: _, ...rest }) {
    return {
      ...rest,
      counts: Object.fromEntries(Object.entries(hands).map(([u, h]) => [u, h.length])),
      revealed: rest.phase === 'result' ? hands : null,
    }
  },
  privateView: (s, uid) => (s.hands[uid] ? { hand: s.hands[uid] } : null),
}
