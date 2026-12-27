import { pick, shuffle } from '../../core/cardEngine'
import { rule, type ChatMessage, type Ctx, type GameLogic, type GamePlayer } from '../../core/types'

export type Role = 'wolf' | 'villager' | 'seer' | 'guard' | 'witch' | 'hunter'
export type Phase = 'roles' | 'night' | 'witch' | 'dawn' | 'hunter' | 'day' | 'vote' | 'verdict' | 'over'
export const SKIP = 'skip'

interface Message extends ChatMessage { to?: 'wolves' | 'dead' }
export interface Villager extends GamePlayer { alive: boolean }
export interface State {
  phase: Phase
  players: Villager[]
  roles: Record<string, Role>
  day: number
  deadline: number
  total: number
  talkTime: number
  wolfVotes: Record<string, string>
  seerPick: string | null
  seerLog: { uid: string; wolf: boolean }[]
  guardPick: string | null
  guardLast: string | null
  victim: string | null
  heal: boolean
  poison: boolean
  healed: boolean
  poisoned: string | null
  witchDone: boolean
  votes: Record<string, string>
  /** Những người chết trong lần công bố gần nhất */
  deaths: string[]
  hunter: string | null
  /** Pha tiếp theo sau khi thợ săn bắn */
  afterHunter: 'day' | 'night'
  winner: 'wolves' | 'village' | null
  messages: Message[]
  seq: number
}
export interface Pub {
  phase: Phase
  players: Villager[]
  day: number
  deadline: number
  total: number
  votes: Record<string, string>
  deaths: string[]
  hunter: string | null
  winner: State['winner']
  /** Vai của người đã chết, hoặc của tất cả khi hết ván */
  revealed: Record<string, Role>
  roleCounts: Partial<Record<Role, number>>
  messages: ChatMessage[]
}
export interface Priv {
  role: Role
  wolves: string[]
  wolfVotes: Record<string, string>
  pick: string | null
  seerLog: State['seerLog']
  guardLast: string | null
  witch: { victim: string | null; heal: boolean; poison: boolean; healed: boolean; done: boolean } | null
  messages: ChatMessage[]
  chat: 'all' | 'wolves' | 'dead' | null
}
export type Action =
  | { type: 'target'; uid: string } | { type: 'heal' } | { type: 'poison'; uid: string } | { type: 'witchDone' }
  | { type: 'vote'; uid: string } | { type: 'shoot'; uid: string } | { type: 'chat'; text: string } | { type: 'skipTalk' } | { type: 'again' }

const NIGHT_S = 35
const WITCH_S = 25
const VOTE_S = 30

/** Bộ vai theo số người chơi. */
export function rolesFor(n: number): Role[] {
  const wolves = n <= 6 ? 1 : n <= 9 ? 2 : n <= 12 ? 3 : 4
  const roles: Role[] = [...Array<Role>(wolves).fill('wolf'), 'seer']
  if (n >= 5) roles.push('guard')
  if (n >= 6) roles.push('witch')
  if (n >= 8) roles.push('hunter')
  while (roles.length < n) roles.push('villager')
  return roles
}

const nameOf = (s: State, uid: string) => s.players.find((p) => p.uid === uid)?.name ?? '?'
const alive = (s: State, uid: string | null | undefined) => s.players.some((p) => p.uid === uid && p.alive)
const living = (s: State, role?: Role) => s.players.filter((p) => p.alive && (!role || s.roles[p.uid] === role)).map((p) => p.uid)

function say(s: State, m: Omit<Message, 'id'>) {
  s.messages.push({ id: String(++s.seq), ...m })
  if (s.messages.length > 200) s.messages.shift()
}
const tell = (s: State, text: string, kind: ChatMessage['kind'] = 'system') => say(s, { text, kind })

function enter(s: State, phase: Phase, seconds: number, ctx: Ctx) {
  s.phase = phase
  s.total = seconds
  s.deadline = ctx.now + seconds * 1000
}

function startNight(s: State, ctx: Ctx) {
  s.day++
  s.wolfVotes = {}
  s.seerPick = s.guardPick = s.victim = s.poisoned = null
  s.healed = s.witchDone = false
  s.votes = {}
  s.deaths = []
  tell(s, `Đêm ${s.day}: cả làng đi ngủ.`)
  enter(s, 'night', NIGHT_S, ctx)
}

function nightDone(s: State, ctx: Ctx): boolean {
  const here = (uid: string) => ctx.isOnline(uid)
  return (
    living(s, 'wolf').filter(here).every((u) => s.wolfVotes[u]) &&
    (s.seerPick !== null || !living(s, 'seer').some(here)) &&
    (s.guardPick !== null || !living(s, 'guard').some(here))
  )
}

/** Người nhiều phiếu nhất; hòa thì trả về danh sách. */
function leaders(votes: Record<string, string>): string[] {
  const tally = new Map<string, number>()
  for (const t of Object.values(votes)) tally.set(t, (tally.get(t) ?? 0) + 1)
  const max = Math.max(0, ...tally.values())
  return [...tally].filter(([, n]) => n === max).map(([u]) => u)
}

function endNight(s: State, ctx: Ctx) {
  const top = leaders(s.wolfVotes)
  s.victim = top.length ? pick(top, ctx.rng) : null
  if (s.seerPick) s.seerLog.push({ uid: s.seerPick, wolf: s.roles[s.seerPick] === 'wolf' })
  if (Object.values(s.roles).includes('witch')) {
    // Phù thủy chết hoặc hết thuốc vẫn chờ một khoảng ngẫu nhiên để không lộ thông tin
    const active = living(s, 'witch').some(ctx.isOnline) && (s.heal || s.poison)
    enter(s, 'witch', active ? WITCH_S : 6 + Math.floor(ctx.rng() * 8), ctx)
  } else dawn(s, ctx)
}

function kill(s: State, uids: string[]) {
  s.deaths = [...new Set(uids)].filter((u) => alive(s, u))
  for (const p of s.players) if (s.deaths.includes(p.uid)) p.alive = false
}

function dawn(s: State, ctx: Ctx) {
  const dead: string[] = []
  if (s.victim && s.guardPick !== s.victim && !s.healed) dead.push(s.victim)
  if (s.poisoned) dead.push(s.poisoned)
  s.guardLast = s.guardPick
  kill(s, dead)
  tell(s, s.deaths.length ? `Trời sáng. ${s.deaths.map((u) => nameOf(s, u)).join(' và ')} đã chết trong đêm.` : 'Trời sáng. Đêm qua bình yên, không ai chết.')
  enter(s, 'dawn', 6, ctx)
}

function checkWin(s: State): boolean {
  const wolves = living(s, 'wolf').length
  const others = living(s).length - wolves
  s.winner = wolves === 0 ? 'village' : wolves >= others ? 'wolves' : null
  if (!s.winner) return false
  s.phase = 'over'
  s.deadline = 0
  tell(s, s.winner === 'wolves' ? 'Sói đã chiếm làng!' : 'Dân làng đã diệt hết sói!', 'good')
  return true
}

/** Sau khi có người chết: thợ săn bắn trước, rồi xét thắng thua, rồi sang pha mới. */
function proceed(s: State, next: 'day' | 'night', ctx: Ctx) {
  const hunter = s.deaths.find((u) => s.roles[u] === 'hunter')
  if (hunter && ctx.isOnline(hunter)) {
    s.hunter = hunter
    s.afterHunter = next
    tell(s, `${nameOf(s, hunter)} là Thợ Săn và được bắn một phát cuối.`)
    return enter(s, 'hunter', 20, ctx)
  }
  resume(s, next, ctx)
}
function resume(s: State, next: 'day' | 'night', ctx: Ctx) {
  s.hunter = null
  if (checkWin(s)) return
  if (next === 'night') return startNight(s, ctx)
  s.votes = {}
  tell(s, `Ngày ${s.day}: cả làng thảo luận.`)
  enter(s, 'day', s.talkTime, ctx)
}

function startVote(s: State, ctx: Ctx) {
  s.votes = {}
  tell(s, 'Bắt đầu bỏ phiếu treo cổ.')
  enter(s, 'vote', VOTE_S, ctx)
}
function endVote(s: State, ctx: Ctx) {
  const top = leaders(s.votes)
  const target = top.length === 1 && top[0] !== SKIP ? top[0] : null
  s.deaths = []
  if (target) {
    kill(s, [target])
    tell(s, `Cả làng treo cổ ${nameOf(s, target)}.`)
  } else tell(s, top.length > 1 ? 'Phiếu hòa, không ai bị treo cổ.' : 'Làng quyết định không treo cổ ai.')
  enter(s, 'verdict', 6, ctx)
}

function begin(players: GamePlayer[], talkTime: number, ctx: Ctx): State {
  const deck = shuffle(rolesFor(players.length), ctx.rng)
  const s: State = {
    phase: 'roles', players: players.map((p) => ({ ...p, alive: true })), roles: Object.fromEntries(players.map((p, i) => [p.uid, deck[i]])),
    day: 0, deadline: 0, total: 0, talkTime, wolfVotes: {}, seerPick: null, seerLog: [], guardPick: null, guardLast: null,
    victim: null, heal: true, poison: true, healed: false, poisoned: null, witchDone: false, votes: {}, deaths: [],
    hunter: null, afterHunter: 'day', winner: null, messages: [], seq: ctx.now,
  }
  tell(s, 'Mỗi người hãy xem vai của mình và giữ bí mật.')
  enter(s, 'roles', 10, ctx)
  return s
}

function chatChannel(s: State, uid: string): Priv['chat'] {
  if (s.phase === 'over') return 'all'
  if (!alive(s, uid)) return 'dead'
  if (s.phase === 'night' || s.phase === 'witch') return s.roles[uid] === 'wolf' ? 'wolves' : null
  return 'all'
}
const strip = ({ to: _, ...m }: Message): ChatMessage => m

export const logic: GameLogic<State, Pub, Priv, Action> = {
  init: (players, settings, ctx) => begin(players, settings.talkTime, ctx),

  act(s, uid, a, ctx) {
    if (a.type === 'again') {
      rule(s.phase === 'over' && uid === ctx.hostUid && ctx.roomPlayers.length >= 4, 'Chưa mở ván mới được')
      Object.assign(s, begin(ctx.roomPlayers, s.talkTime, ctx))
      return
    }
    const role = s.roles[uid]
    rule(role, 'Bạn không ở trong ván này')
    if (a.type === 'chat') {
      const channel = chatChannel(s, uid)
      const text = String(a.text).trim().slice(0, 200)
      rule(channel && text, 'Bây giờ không nói chuyện được')
      return say(s, { uid, name: nameOf(s, uid), text, ...(channel === 'all' ? {} : { to: channel, kind: 'secret' as const }) })
    }
    if (a.type === 'shoot') {
      rule(s.phase === 'hunter' && s.hunter === uid && (a.uid === SKIP || alive(s, a.uid)), 'Không bắn được')
      if (a.uid !== SKIP) {
        kill(s, [a.uid])
        tell(s, `${nameOf(s, uid)} đã bắn ${nameOf(s, a.uid)}.`)
      }
      return resume(s, s.afterHunter, ctx)
    }
    rule(alive(s, uid), 'Bạn đã chết')
    switch (a.type) {
      case 'target':
        rule(s.phase === 'night' && alive(s, a.uid), 'Không chọn được lúc này')
        if (role === 'wolf') {
          rule(s.roles[a.uid] !== 'wolf', 'Không cắn đồng loại')
          s.wolfVotes[uid] = a.uid
        } else if (role === 'seer') {
          rule(s.seerPick === null && a.uid !== uid, 'Mỗi đêm soi một người khác')
          s.seerPick = a.uid
        } else if (role === 'guard') {
          rule(a.uid !== s.guardLast, 'Không bảo vệ một người hai đêm liền')
          s.guardPick = a.uid
        } else rule(false, 'Vai của bạn không hành động ban đêm')
        if (nightDone(s, ctx)) s.deadline = Math.min(s.deadline, ctx.now + 3000)
        return
      case 'heal':
        rule(s.phase === 'witch' && role === 'witch' && s.heal && s.victim, 'Không dùng được thuốc cứu')
        s.heal = false
        s.healed = true
        return
      case 'poison':
        rule(s.phase === 'witch' && role === 'witch' && s.poison && a.uid !== uid && alive(s, a.uid), 'Không dùng được thuốc độc')
        s.poison = false
        s.poisoned = a.uid
        return
      case 'witchDone':
        rule(s.phase === 'witch' && role === 'witch', 'Chưa tới lượt')
        s.witchDone = true
        s.deadline = Math.min(s.deadline, ctx.now + 1500)
        return
      case 'vote':
        rule(s.phase === 'vote' && (a.uid === SKIP || alive(s, a.uid)), 'Chưa tới giờ bỏ phiếu')
        s.votes[uid] = a.uid
        if (living(s).filter(ctx.isOnline).every((u) => s.votes[u])) s.deadline = Math.min(s.deadline, ctx.now + 3000)
        return
      case 'skipTalk': {
        rule(s.phase === 'day', 'Chưa tới giờ thảo luận')
        s.votes[uid] = SKIP
        const here = living(s).filter(ctx.isOnline)
        if (here.filter((u) => s.votes[u]).length > here.length / 2) startVote(s, ctx)
        return
      }
    }
  },

  tick(s, ctx) {
    if (s.phase === 'over' || ctx.now < s.deadline) return false
    switch (s.phase) {
      case 'roles': startNight(s, ctx); break
      case 'night': endNight(s, ctx); break
      case 'witch': dawn(s, ctx); break
      case 'dawn': proceed(s, 'day', ctx); break
      case 'hunter': resume(s, s.afterHunter, ctx); break
      case 'day': startVote(s, ctx); break
      case 'vote': endVote(s, ctx); break
      case 'verdict': proceed(s, 'night', ctx); break
    }
    return true
  },

  publicView(s) {
    const roleCounts: Pub['roleCounts'] = {}
    for (const r of Object.values(s.roles)) roleCounts[r] = (roleCounts[r] ?? 0) + 1
    return {
      phase: s.phase, players: s.players, day: s.day, deadline: s.deadline, total: s.total,
      votes: s.phase === 'vote' || s.phase === 'verdict' || s.phase === 'day' ? s.votes : {},
      deaths: s.deaths, hunter: s.hunter, winner: s.winner, roleCounts,
      revealed: Object.fromEntries(s.players.filter((p) => !p.alive || s.phase === 'over').map((p) => [p.uid, s.roles[p.uid]])),
      messages: s.messages.filter((m) => !m.to).slice(-60).map(strip),
    }
  },

  privateView(s, uid) {
    const role = s.roles[uid]
    if (!role) return null
    const isWolf = role === 'wolf'
    const dead = !alive(s, uid)
    return {
      role,
      wolves: isWolf ? Object.keys(s.roles).filter((u) => s.roles[u] === 'wolf') : [],
      wolfVotes: isWolf && s.phase === 'night' ? s.wolfVotes : {},
      pick: role === 'seer' ? s.seerPick : role === 'guard' ? s.guardPick : isWolf ? (s.wolfVotes[uid] ?? null) : null,
      // Tiên tri biết kết quả ngay sau khi soi
      seerLog: role === 'seer' ? [...s.seerLog, ...(s.phase === 'night' && s.seerPick ? [{ uid: s.seerPick, wolf: s.roles[s.seerPick] === 'wolf' }] : [])] : [],
      guardLast: role === 'guard' ? s.guardLast : null,
      witch: role === 'witch' ? { victim: s.phase === 'witch' && s.heal || s.healed ? s.victim : null, heal: s.heal, poison: s.poison, healed: s.healed, done: s.witchDone } : null,
      messages: s.messages.filter((m) => (m.to === 'wolves' && isWolf) || (m.to === 'dead' && dead)).slice(-40).map(strip),
      chat: chatChannel(s, uid),
    }
  },
}
