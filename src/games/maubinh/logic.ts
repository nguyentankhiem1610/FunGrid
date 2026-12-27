import { deal, freshDeck, sortByRank, type Card } from '../../core/cardEngine'
import { describeRank, evaluate } from '../../core/handRank'
import { rule, type Ctx, type GameLogic, type GamePlayer } from '../../core/types'
import { autoArrange, duel, isFoul, specialOf, toRows, type Rows } from './scoring'

export interface Seat extends GamePlayer { score: number; gained: number; done: boolean }
export interface Report {
  rows: Rows
  labels: string[]
  foul: boolean
  special: string | null
  /** Tổng điểm từng chi so với cả bàn */
  rowTotals: number[]
  scoops: number
}
export interface State {
  phase: 'arranging' | 'result'
  seats: Seat[]
  hands: Record<string, Card[]>
  rows: Record<string, Card[]>
  deadline: number
  time: number
  resultAt: number
  reports: Record<string, Report> | null
  round: number
}
export interface Pub {
  phase: State['phase']
  seats: Seat[]
  deadline: number
  total: number
  resultAt: number
  reports: State['reports']
  round: number
}
export interface Priv { hand: Card[]; rows: Card[] | null; special: string | null }
export type Action = { type: 'submit'; cards: Card[] } | { type: 'edit' } | { type: 'next' }

function begin(players: GamePlayer[], time: number, ctx: Ctx, prev?: State): State {
  const hands = deal(freshDeck(ctx.rng), players.length, 13)
  return {
    phase: 'arranging',
    seats: players.map((p) => ({ ...p, score: prev?.seats.find((x) => x.uid === p.uid)?.score ?? 0, gained: 0, done: false })),
    hands: Object.fromEntries(players.map((p, i) => [p.uid, sortByRank(hands[i])])),
    rows: {}, deadline: ctx.now + time * 1000, time, resultAt: 0, reports: null, round: (prev?.round ?? 0) + 1,
  }
}

function finish(s: State, ctx: Ctx) {
  const rows = Object.fromEntries(s.seats.map((p) => [p.uid, s.rows[p.uid] ? toRows(s.rows[p.uid]) : autoArrange(s.hands[p.uid])]))
  const reports: Record<string, Report> = {}
  for (const p of s.seats) {
    const mine = rows[p.uid]
    const special = specialOf(mine.flat(), mine)
    reports[p.uid] = {
      rows: mine, labels: mine.map((r) => describeRank(evaluate(r))), foul: !special && isFoul(mine),
      special: special?.name ?? null, rowTotals: [0, 0, 0], scoops: 0,
    }
  }
  for (let i = 0; i < s.seats.length; i++)
    for (let j = i + 1; j < s.seats.length; j++) {
      const [a, b] = [s.seats[i], s.seats[j]]
      const d = duel(rows[a.uid], rows[b.uid])
      a.gained += d.total
      b.gained -= d.total
      d.rows.forEach((v, k) => {
        reports[a.uid].rowTotals[k] += v
        reports[b.uid].rowTotals[k] -= v
      })
      if (d.scoop) reports[d.total > 0 ? a.uid : b.uid].scoops++
    }
  for (const p of s.seats) p.score += p.gained
  s.reports = reports
  s.phase = 'result'
  s.deadline = 0
  s.resultAt = ctx.now
}

export const logic: GameLogic<State, Pub, Priv, Action> = {
  init: (players, settings, ctx) => begin(players, settings.time, ctx),
  act(s, uid, a, ctx) {
    if (a.type === 'next') {
      rule(s.phase === 'result' && uid === ctx.hostUid && ctx.roomPlayers.length >= 2, 'Chưa chia ván mới được')
      Object.assign(s, begin(ctx.roomPlayers, s.time, ctx, s))
      return
    }
    const seat = s.seats.find((p) => p.uid === uid)
    rule(seat && s.phase === 'arranging', 'Đã hết giờ xếp bài')
    if (a.type === 'edit') {
      seat.done = false
      return
    }
    const hand = s.hands[uid]
    rule(Array.isArray(a.cards) && a.cards.length === 13 && new Set(a.cards).size === 13 && a.cards.every((c) => hand.includes(c)), 'Bài xếp không hợp lệ')
    s.rows[uid] = a.cards
    seat.done = true
    if (s.seats.every((p) => p.done || !ctx.isOnline(p.uid))) finish(s, ctx)
  },
  tick(s, ctx) {
    if (s.phase !== 'arranging' || ctx.now < s.deadline) return false
    finish(s, ctx)
    return true
  },
  publicView: (s) => ({ phase: s.phase, seats: s.seats, deadline: s.deadline, total: s.time, resultAt: s.resultAt, reports: s.reports, round: s.round }),
  privateView: (s, uid) => (s.hands[uid] ? { hand: s.hands[uid], rows: s.rows[uid] ?? null, special: specialOf(s.hands[uid])?.name ?? null } : null),
}
