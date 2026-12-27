import { RuleError, type Ctx, type GameLogic, type GamePlayer, type Settings } from './types'

/** Bộ sinh số giả ngẫu nhiên có hạt giống, để kiểm thử lặp lại được. */
export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const people = (n: number): GamePlayer[] => Array.from({ length: n }, (_, i) => ({ uid: `u${i}`, name: `P${i}`, avatar: '🐯' }))
export function makeCtx(players: GamePlayer[], seed = 1): Ctx & { offline: Set<string> } {
  const offline = new Set<string>()
  return { now: 1_000_000, rng: seeded(seed), hostUid: 'u0', roomPlayers: players, offline, isOnline: (u) => !offline.has(u) }
}

/** Chơi ngẫu nhiên tới khi `done`. Nước đi sai luật bị bỏ qua như trên trọng tài thật. */
export function playRandomly<S>(
  logic: GameLogic<S>, n: number, settings: Settings, seed: number,
  moves: (s: S, uid: string, rng: () => number) => { type: string }[], done: (s: S) => boolean, check?: (s: S) => void,
): S {
  const players = people(n)
  const ctx = makeCtx(players, seed)
  const rng = seeded(seed * 7919)
  let s = logic.init(players, settings, ctx)
  for (let i = 0; i < 4000 && !done(s); i++) {
    ctx.now += 300
    if (rng() < 0.01) ctx.offline.add(`u${Math.floor(rng() * n)}`)
    if (rng() < 0.05) ctx.offline.clear()
    const uid = `u${Math.floor(rng() * n)}`
    const options = moves(s, uid, rng)
    const draft = structuredClone(s)
    try {
      if (options.length) logic.act(draft, uid, options[Math.floor(rng() * options.length)], ctx)
      s = draft
    } catch (e) {
      if (!(e instanceof RuleError)) throw e
    }
    logic.tick(s, ctx)
    check?.(s)
  }
  if (!done(s)) throw new Error('Ván không kết thúc')
  return s
}
