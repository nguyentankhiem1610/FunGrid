import { pick, shuffle } from '../../core/cardEngine'
import { rule, type ChatMessage, type Ctx, type GameLogic, type GamePlayer } from '../../core/types'
import { WORDS } from './words'

export type Phase = 'choosing' | 'drawing' | 'reveal' | 'over'
export interface Artist extends GamePlayer { score: number; gained: number }
interface Message extends ChatMessage { to?: 'solved' | string }

export interface State {
  phase: Phase
  players: Artist[]
  /** Hàng đợi người vẽ của vòng hiện tại */
  queue: string[]
  drawer: string
  round: number
  rounds: number
  drawTime: number
  choices: string[]
  word: string
  shown: number[]
  hintsGiven: number
  solved: string[]
  used: string[]
  deadline: number
  turn: number
  goneSince: number
  messages: Message[]
  seq: number
}
export interface Pub {
  phase: Phase
  players: Artist[]
  drawer: string
  round: number
  rounds: number
  total: number
  mask: string[]
  word: string | null
  solved: string[]
  deadline: number
  turn: number
  messages: ChatMessage[]
}
export interface Priv { word: string | null; choices: string[]; messages: ChatMessage[] }
export type Action = { type: 'choose'; index: number } | { type: 'guess'; text: string } | { type: 'again' } | { type: 'skip' }

const CHOOSE_MS = 15_000
const REVEAL_MS = 6_000

/** Bỏ dấu, chữ hoa và khoảng trắng thừa để so đáp án. */
export const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim()

export function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

function say(s: State, m: Omit<Message, 'id'>) {
  s.messages.push({ id: String(++s.seq), ...m })
  if (s.messages.length > 80) s.messages.shift()
}
const nameOf = (s: State, uid: string) => s.players.find((p) => p.uid === uid)?.name ?? 'Ai đó'

/** Bổ sung người mới vào phòng giữa chừng. */
function admit(s: State, ctx: Ctx) {
  for (const p of ctx.roomPlayers)
    if (!s.players.some((x) => x.uid === p.uid)) {
      s.players.push({ ...p, score: 0, gained: 0 })
      s.queue.push(p.uid)
    }
}

function nextTurn(s: State, ctx: Ctx) {
  admit(s, ctx)
  for (const p of s.players) p.gained = 0
  s.queue = s.queue.filter(ctx.isOnline)
  while (!s.queue.length) {
    s.queue = s.players.map((p) => p.uid).filter(ctx.isOnline)
    if (s.round >= s.rounds || !s.queue.length) {
      s.phase = 'over'
      s.deadline = 0
      s.word = ''
      s.drawer = ''
      return
    }
    s.round++
  }
  s.drawer = s.queue.shift()!
  if (s.used.length > WORDS.length - 10) s.used = []
  s.choices = shuffle(WORDS.filter((w) => !s.used.includes(w)), ctx.rng).slice(0, 3)
  s.word = ''
  s.shown = []
  s.hintsGiven = 0
  s.solved = []
  s.turn++
  s.goneSince = 0
  s.phase = 'choosing'
  s.deadline = ctx.now + CHOOSE_MS
}

function startDrawing(s: State, word: string, ctx: Ctx) {
  s.word = word
  s.used.push(word)
  s.choices = []
  s.phase = 'drawing'
  s.deadline = ctx.now + s.drawTime * 1000
  say(s, { kind: 'system', text: `${nameOf(s, s.drawer)} bắt đầu vẽ` })
}

function endTurn(s: State, ctx: Ctx) {
  const drawer = s.players.find((p) => p.uid === s.drawer)
  const guessers = s.players.filter((p) => p.uid !== s.drawer && (ctx.isOnline(p.uid) || s.solved.includes(p.uid))).length
  if (drawer && s.solved.length) {
    drawer.gained = Math.round((250 * s.solved.length) / Math.max(1, guessers))
    drawer.score += drawer.gained
  }
  say(s, { kind: 'system', text: s.word ? `Đáp án là "${s.word}"` : 'Người vẽ đã rời đi, bỏ lượt này' })
  s.phase = 'reveal'
  s.deadline = ctx.now + REVEAL_MS
}

function begin(players: GamePlayer[], settings: { rounds: number; drawTime: number }, ctx: Ctx, used: string[] = []): State {
  const s: State = {
    phase: 'choosing', players: players.map((p) => ({ ...p, score: 0, gained: 0 })), queue: players.map((p) => p.uid),
    drawer: '', round: 1, rounds: settings.rounds, drawTime: settings.drawTime, choices: [], word: '', shown: [],
    hintsGiven: 0, solved: [], used, deadline: 0, turn: Math.floor(ctx.now / 1000) % 1e6, goneSince: 0, messages: [], seq: ctx.now,
  }
  nextTurn(s, ctx)
  return s
}

const strip = ({ to: _, ...m }: Message): ChatMessage => m

export const logic: GameLogic<State, Pub, Priv, Action> = {
  init: (players, settings, ctx) => begin(players, { rounds: settings.rounds, drawTime: settings.drawTime }, ctx),

  act(s, uid, a, ctx) {
    switch (a.type) {
      case 'choose':
        rule(s.phase === 'choosing' && uid === s.drawer && s.choices[a.index], 'Chưa tới lượt chọn từ')
        startDrawing(s, s.choices[a.index], ctx)
        return
      case 'skip':
        rule(uid === ctx.hostUid && s.phase === 'drawing', 'Chỉ chủ phòng được bỏ lượt')
        endTurn(s, ctx)
        return
      case 'again':
        rule(uid === ctx.hostUid && s.phase === 'over', 'Chưa hết ván')
        Object.assign(s, begin(ctx.roomPlayers, s, ctx, s.used))
        return
      case 'guess': {
        const text = String(a.text).trim().slice(0, 100)
        rule(text, 'Tin nhắn trống')
        admit(s, ctx)
        const player = s.players.find((p) => p.uid === uid)
        rule(player, 'Bạn không ở trong ván này')
        const base = { uid, name: player.name, text }
        if (s.phase !== 'drawing') return say(s, base)
        // Người vẽ và người đã đoán đúng chỉ nói chuyện được với nhau, để không lộ từ
        if (uid === s.drawer || s.solved.includes(uid)) return say(s, { ...base, kind: 'secret', to: 'solved' })
        const guess = normalize(text)
        const answer = normalize(s.word)
        if (guess === answer) {
          const left = Math.max(0, s.deadline - ctx.now) / (s.drawTime * 1000)
          player.gained = 100 + Math.round(350 * left) + (s.solved.length === 0 ? 50 : 0)
          player.score += player.gained
          s.solved.push(uid)
          say(s, { kind: 'good', text: `${player.name} đã đoán đúng! +${player.gained}` })
          if (s.players.every((p) => p.uid === s.drawer || s.solved.includes(p.uid) || !ctx.isOnline(p.uid))) endTurn(s, ctx)
          return
        }
        if (answer.length > 3 && (editDistance(guess, answer) === 1)) {
          say(s, { ...base, to: uid })
          return say(s, { kind: 'hint', text: `"${text}" gần đúng rồi!`, to: uid })
        }
        // Câu có chứa đáp án cũng không được lộ ra
        if (` ${guess} `.includes(` ${answer} `)) return say(s, { kind: 'hint', text: 'Chỉ gõ đúng đáp án thôi nhé, đừng thêm chữ khác.', to: uid })
        return say(s, base)
      }
    }
  },

  tick(s, ctx) {
    if (s.phase === 'over') return false
    if (s.phase === 'drawing') {
      const letters = [...s.word].map((c, i) => (c === ' ' ? -1 : i)).filter((i) => i >= 0)
      const elapsed = 1 - (s.deadline - ctx.now) / (s.drawTime * 1000)
      const due = elapsed > 0.75 ? 2 : elapsed > 0.5 ? 1 : 0
      if (s.hintsGiven < due) {
        s.hintsGiven++
        const hidden = letters.filter((i) => !s.shown.includes(i))
        if (letters.length > 3 && hidden.length > 2) s.shown.push(pick(hidden, ctx.rng))
        return true
      }
    }
    if (s.phase !== 'reveal') {
      // Cho người vẽ 10 giây để kết nối lại rồi mới bỏ lượt
      if (ctx.isOnline(s.drawer)) s.goneSince = 0
      else if (!s.goneSince) {
        s.goneSince = ctx.now
        return true
      } else if (ctx.now - s.goneSince > 10_000) {
        endTurn(s, ctx)
        return true
      }
    }
    if (ctx.now < s.deadline) return false
    if (s.phase === 'choosing') {
      if (ctx.isOnline(s.drawer)) startDrawing(s, pick(s.choices, ctx.rng), ctx)
      else endTurn(s, ctx)
    } else if (s.phase === 'drawing') endTurn(s, ctx)
    else nextTurn(s, ctx)
    return true
  },

  publicView: (s) => ({
    phase: s.phase, players: s.players, drawer: s.drawer, round: s.round, rounds: s.rounds,
    total: s.phase === 'drawing' ? s.drawTime : s.phase === 'choosing' ? CHOOSE_MS / 1000 : REVEAL_MS / 1000,
    mask: s.phase === 'drawing' ? [...s.word].map((c, i) => (c === ' ' ? ' ' : s.shown.includes(i) ? c : '_')) : [],
    word: s.phase === 'reveal' ? s.word : null,
    solved: s.solved, deadline: s.deadline, turn: s.turn,
    messages: s.messages.filter((m) => !m.to).slice(-50).map(strip),
  }),

  privateView(s, uid) {
    const knows = uid === s.drawer || s.solved.includes(uid)
    return {
      word: knows && s.phase === 'drawing' ? s.word : null,
      choices: uid === s.drawer && s.phase === 'choosing' ? s.choices : [],
      messages: s.messages.filter((m) => m.to === uid || (m.to === 'solved' && knows)).slice(-20).map(strip),
    }
  },

  drawer: (s) => (s.phase === 'drawing' ? s.drawer : null),
  canvasKey: (s) => String(s.turn),
}
