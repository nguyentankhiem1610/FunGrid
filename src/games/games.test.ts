import { describe, expect, it } from 'vitest'
import { parseCards, sortTienLen, type Card } from '../core/cardEngine'
import { makeCtx, people, playRandomly } from '../core/testing'
import { beats, detect, instantWin } from './tienlen/combos'
import { logic as tienlen, startRound } from './tienlen/logic'
import { compareToDealer, valueOf } from './xidach/hand'
import { dealCards, logic as xidach } from './xidach/logic'
import { logic as poker, begin, splitPots, type Seat } from './poker/logic'
import { logic as maubinh } from './maubinh/logic'
import { autoArrange, duel, isFoul, specialOf, toRows } from './maubinh/scoring'
import { logic as werewolf, rolesFor } from './werewolf/logic'
import { logic as skribbl, normalize } from './skribbl/logic'
import { WORDS } from './skribbl/words'
import { deal, freshDeck } from '../core/cardEngine'

const c = parseCards
const seeds = Array.from({ length: 40 }, (_, i) => i + 1)

describe('Tiến Lên', () => {
  const beat = (a: string, b: string) => beats(detect(c(a))!, detect(c(b))!)
  it('nhận diện bộ', () => {
    expect(detect(c('Qs Ks Ah'))?.type).toBe('straight')
    expect(detect(c('Ks As 2h'))).toBeNull()
    expect(detect(c('3s 3c 4s 4c 5s 5c'))?.type).toBe('pairs')
    expect(detect(c('3s 4c'))).toBeNull()
  })
  it('chặn và chặt', () => {
    expect(beat('3s', '3h')).toBe(true)
    expect(beat('2s', '2h')).toBe(true)
    expect(beat('3s 3c', '4s')).toBe(false)
    expect(beat('2h', '3s 3c 4s 4c 5s 5c')).toBe(true)
    expect(beat('2h 2d', '3s 3c 4s 4c 5s 5c')).toBe(false)
    expect(beat('2h 2d', '4s 4c 4d 4h')).toBe(true)
    expect(beat('Ah', '4s 4c 4d 4h')).toBe(false)
    expect(beat('4s 4c 4d 4h', '5s 5c 6s 6c 7s 7c 8s 8c')).toBe(true)
    expect(beat('3s 3c 4s 4c 5s 5c', '4s 4c 4d 4h')).toBe(true)
  })
  it('tới trắng', () => {
    expect(instantWin(c('2s 2c 2d 2h 3s 4s 5s 6s 7s 9s 10s Js Ks'))).toBe('Tứ quý heo')
    expect(instantWin(c('3s 4s 5c 6s 7s 8s 9s 10s Jd Qs Ks As As'))).toBe('Sảnh rồng')
    expect(instantWin(c('3s 3c 5c 5s 7s 7d 9s 9c Jd Js Ks Kd As'))).toBe('Sáu đôi')
  })
  const setup = (...hands: string[]) => {
    const players = people(hands.length)
    const ctx = makeCtx(players)
    return { s: startRound(players, 25, ctx, undefined, hands.map(c) as Card[][]), ctx }
  }
  it('lượt đầu phải có lá nhỏ nhất, chặt heo tính điểm, bỏ lượt mất vòng', () => {
    const { s, ctx } = setup('3s 2h 6s', '4s 4c 4d 4h 9s', '5s 5c Kd')
    expect(s.turn).toBe('u0')
    expect(() => tienlen.act(s, 'u0', { type: 'play', cards: c('2h') }, ctx)).toThrow()
    tienlen.act(s, 'u0', { type: 'play', cards: c('3s') }, ctx)
    tienlen.act(s, 'u1', { type: 'play', cards: c('9s') }, ctx)
    tienlen.act(s, 'u2', { type: 'pass' }, ctx)
    tienlen.act(s, 'u0', { type: 'play', cards: c('2h') }, ctx)
    tienlen.act(s, 'u1', { type: 'play', cards: c('4s 4c 4d 4h') }, ctx)
    // u1 hết bài; u0 bỏ thì hết vòng, u2 hưởng sái
    expect(s.finished).toEqual(['u1'])
    tienlen.act(s, 'u0', { type: 'pass' }, ctx)
    expect(s.seats.map((p) => p.score)).toEqual([-2, 2, 0])
    expect(s.turn).toBe('u2')
    expect(s.trick).toBeNull()
  })
  it('chặt chồng dồn cho người bị chặt cuối; 4 đôi thông không cần lượt', () => {
    const { s, ctx } = setup('3s 2s Ks', '6s 6c 6d 6h Qs', '7s 7c 8s 8c 9s 9c 10s 10c Kd')
    tienlen.act(s, 'u0', { type: 'play', cards: c('3s') }, ctx)
    tienlen.act(s, 'u1', { type: 'play', cards: c('Qs') }, ctx)
    tienlen.act(s, 'u2', { type: 'pass' }, ctx)
    tienlen.act(s, 'u0', { type: 'play', cards: c('2s') }, ctx)
    tienlen.act(s, 'u1', { type: 'play', cards: c('6s 6c 6d 6h') }, ctx)
    tienlen.act(s, 'u2', { type: 'play', cards: c('7s 7c 8s 8c 9s 9c 10s 10c') }, ctx)
    expect(s.chop).toEqual({ points: 5, by: 'u2', victim: 'u1' })
  })
  it('chơi ngẫu nhiên luôn kết thúc, không mất lá, tổng điểm bằng 0', () => {
    for (const seed of seeds) {
      const n = 2 + (seed % 3)
      const s = playRandomly(tienlen, n, { turnTime: 5 }, seed, (st, uid, rng) => {
        const h = st.hands[uid] ?? []
        const same = h.filter((x) => Math.floor(x / 4) === Math.floor(h[Math.floor(rng() * h.length)] / 4))
        return [{ type: 'pass' }, ...h.map((x) => ({ type: 'play', cards: [x] })), { type: 'play', cards: same }, { type: 'play', cards: h.slice(0, 3) }]
      }, (st) => st.phase === 'result')
      expect(s.seats.reduce((a, p) => a + p.score, 0)).toBe(0)
      if (!s.instant) expect(new Set(s.finished).size).toBe(n)
    }
  })
  it('phần công khai không lộ bài', () => {
    const s = tienlen.init(people(4), { turnTime: 25 }, makeCtx(people(4), 3))
    const pub = tienlen.publicView(s)
    if (s.phase === 'playing') expect(pub.revealed).toBeNull()
    expect(pub).not.toHaveProperty('hands')
    expect(tienlen.privateView(s, 'u1')).toEqual({ hand: sortTienLen(s.hands.u1) })
  })
})

describe('Xì Dách', () => {
  it('tính điểm', () => {
    expect(valueOf(c('As Ah')).kind).toBe('xiBang')
    expect(valueOf(c('As Kh')).kind).toBe('xiDach')
    expect(valueOf(c('As 10h')).kind).toBe('xiDach')
    expect(valueOf(c('As 5h 5d'))).toEqual({ kind: 'normal', total: 21 })
    expect(valueOf(c('As 9h 5d'))).toEqual({ kind: 'normal', total: 15 })
    expect(valueOf(c('As 2h 3d 4c 5s'))).toEqual({ kind: 'nguLinh', total: 15 })
    expect(valueOf(c('Ks Qh 5d')).kind).toBe('bust')
  })
  it('so bài', () => {
    expect(compareToDealer(c('As Ah'), c('As Kh'))).toBe(3)
    expect(compareToDealer(c('Ks 9h'), c('Ks 8h'))).toBe(1)
    expect(compareToDealer(c('Ks Qh 5d'), c('Js Qd 5c'))).toBe(0)
    expect(compareToDealer(c('Ks Qh'), c('As 2h 3d 4c 5s'))).toBe(-2)
    expect(compareToDealer(c('2s 2h 3d 4c 5s'), c('Ks Qh Ac'))).toBe(2)
  })
  it('chơi ngẫu nhiên: tổng chip không đổi', () => {
    for (const seed of seeds) {
      const n = 2 + (seed % 7)
      const s = playRandomly(xidach, n, {}, seed, (_, __, rng) => [
        { type: 'bet', amount: 50 }, { type: 'draw' }, { type: 'stand' }, { type: 'check', uid: `u${Math.floor(rng() * n)}` }, { type: 'checkAll' },
      ], (st) => st.phase === 'result')
      expect(s.seats.reduce((a, p) => a + p.chips, 0)).toBe(1000 * n)
      expect(s.seats.every((p) => p.uid === s.dealer || p.settled)).toBe(true)
    }
  })
  it('quắc không tự kết thúc lượt và người khác không biết', () => {
    const ctx = makeCtx(people(3), 4)
    const s = xidach.init(people(3), {}, ctx)
    s.seats.forEach((p) => (p.bet = p.uid === s.dealer ? 0 : 10))
    // u0 cái: 10 7; u1: K 6 rồi rút Q (quắc); u2: 9 9. deal() lấy từ cuối bộ bài
    dealCards(s, ctx, c('3s 4s Qh 9h 6s 7s 9d Kd 10s'))
    expect(s.turn).toBe('u1')
    xidach.act(s, 'u1', { type: 'draw' }, ctx)
    expect(valueOf(s.hands.u1).kind).toBe('bust')
    expect([s.turn, s.deadline - ctx.now]).toEqual(['u1', 30_000])
    expect(xidach.publicView(s).shown).toEqual({})
    expect(() => xidach.act(s, 'u1', { type: 'draw' }, ctx)).toThrow()
    ctx.now += 29_000
    expect(xidach.tick(s, ctx)).toBe(false)
    xidach.act(s, 'u1', { type: 'stand' }, ctx)
    expect(JSON.stringify(xidach.publicView(s))).not.toContain('Quắc')
    xidach.act(s, 'u2', { type: 'stand' }, ctx)
    // Nhà cái xét u2 trước u1
    xidach.act(s, 'u0', { type: 'check', uid: 'u2' }, ctx)
    expect(s.seats.map((p) => p.settled)).toEqual([false, false, true])
    xidach.act(s, 'u0', { type: 'check', uid: 'u1' }, ctx)
    expect(s.phase).toBe('result')
  })
  it('cái giữ nguyên, chỉ đổi khi được trao hoặc rời phòng', () => {
    const ctx = makeCtx(people(3), 4)
    const s = xidach.init(people(3), {}, ctx)
    const next = () => { s.phase = 'result'; xidach.act(s, 'u0', { type: 'next' }, ctx); return s.dealer }
    expect([s.dealer, next()]).toEqual(['u0', 'u0'])
    expect(() => xidach.act(s, 'u1', { type: 'passDealer', uid: 'u1' }, ctx)).toThrow()
    s.phase = 'result'
    xidach.act(s, 'u0', { type: 'passDealer', uid: 'u2' }, ctx)
    expect([s.dealer, next(), next()]).toEqual(['u0', 'u2', 'u2'])
    xidach.act(s, 'u0', { type: 'bet', amount: 10 }, ctx)
    xidach.act(s, 'u2', { type: 'passDealer', uid: 'u0' }, ctx)
    expect([s.dealer, s.seats[0].bet, s.phase]).toEqual(['u0', 0, 'betting'])
    ctx.roomPlayers = people(3).slice(1)
    ctx.hostUid = 'u1'
    s.phase = 'result'
    xidach.act(s, 'u1', { type: 'next' }, ctx)
    expect(s.dealer).toBe('u1')
  })
  it('không lộ bài úp và bộ bài', () => {
    const ctx = makeCtx(people(3), 4)
    const s = xidach.init(people(3), {}, ctx)
    xidach.act(s, 'u1', { type: 'bet', amount: 10 }, ctx)
    xidach.act(s, 'u2', { type: 'bet', amount: 10 }, ctx)
    const pub = xidach.publicView(s)
    expect(pub).not.toHaveProperty('deck')
    if (s.phase !== 'result') expect(pub.shown).not.toHaveProperty(s.dealer)
  })
})

describe('Poker', () => {
  const seat = (uid: string, invested: number, folded = false) => ({ uid, invested, folded, out: false }) as Seat
  it('hũ phụ', () => {
    expect(splitPots([seat('a', 100), seat('b', 300), seat('c', 300), seat('d', 50, true)])).toEqual([
      { amount: 350, eligible: ['a', 'b', 'c'] },
      { amount: 400, eligible: ['b', 'c'] },
    ])
  })
  it('hai người: dealer là small blind và đi trước', () => {
    const s = begin(people(2), 20, 1000, makeCtx(people(2)))
    expect([s.dealer, s.small, s.big, s.turn]).toEqual(['u0', 'u0', 'u1', 'u0'])
  })
  it('big blind được quyền tố khi mọi người chỉ theo', () => {
    const ctx = makeCtx(people(3))
    const s = begin(people(3), 20, 1000, ctx)
    poker.act(s, 'u0', { type: 'call' }, ctx)
    poker.act(s, 'u1', { type: 'call' }, ctx)
    expect([s.street, s.turn]).toEqual(['preflop', 'u2'])
    poker.act(s, 'u2', { type: 'call' }, ctx)
    expect([s.street, s.turn, s.board.length]).toEqual(['flop', 'u1', 3])
  })
  it('chơi ngẫu nhiên nhiều ván: tổng chip không đổi, không ai âm', () => {
    for (const seed of seeds) {
      const n = 2 + (seed % 14)
      let hands = 0
      playRandomly(poker, n, { chips: 500, blind: 20 }, seed, (st, uid, rng) => {
        const p = st.seats.find((x) => x.uid === uid)!
        return [{ type: 'call' }, { type: 'call' }, { type: 'fold' }, { type: 'raise', to: st.currentBet + st.minRaise }, { type: 'raise', to: Math.floor(p.bet + p.chips * (rng() < 0.3 ? 1 : rng())) }, { type: 'next' }]
      }, (st) => (hands = st.round) > 6 || (st.phase === 'result' && st.seats.filter((p) => p.chips > 0).length < 2), (st) => {
        const total = st.seats.reduce((a, p) => a + p.chips + (st.phase === 'result' ? 0 : p.invested), 0)
        expect(total).toBe(500 * n)
        expect(st.seats.every((p) => p.chips >= 0)).toBe(true)
        if (st.phase === 'betting') expect(Object.keys(poker.publicView(st).shown)).toHaveLength(0)
      })
      expect(hands).toBeGreaterThan(0)
    }
  })
})

describe('Mậu Binh', () => {
  it('binh lủng và tới trắng', () => {
    expect(isFoul(toRows(c('As Ah Ad 2s 3h 5d 7c 9s Ks Qh Jd 9c 8s')))).toBe(true)
    expect(specialOf(c('2s 3h 4d 5c 6s 7h 8d 9c 10s Jh Qd Kc As'))?.points).toBe(13)
    expect(specialOf(c('2s 2h 4d 4c 6s 6h 8d 8c 10s 10h Qd Qc As'))?.name).toBe('Lục phé bôn')
  })
  it('thắng cả ba chi nhân đôi, binh lủng thua hết', () => {
    const strong = toRows(c('As Ah Kd 9s 9h 9d 7c 8s Ks Kh Kc 2c 2s'))
    const weak = toRows(c('3s 5h 7d 4s 4h Jd 6c 8c 10s 10h Qc 3c 5s'))
    expect(duel(strong, weak)).toEqual({ rows: [1, 1, 1], total: 6, scoop: true })
    expect(duel(weak, strong).total).toBe(-6)
    const foul = toRows(c('Qs Qh Qd 4s 4h Jd 6c 8c 10s 10h 5c 3c 7s'))
    expect(duel(foul, weak).total).toBe(-6)
  })
  it('tự xếp luôn hợp lệ và đủ nhanh', () => {
    for (const seed of seeds.slice(0, 8)) {
      const [hand] = deal(freshDeck(makeCtx([], seed).rng), 1, 13)
      const start = performance.now()
      const rows = autoArrange(hand)
      expect(performance.now() - start).toBeLessThan(1500)
      expect(new Set(rows.flat()).size).toBe(13)
      expect(isFoul(rows)).toBe(false)
    }
  })
  it('hết giờ tự xếp, tổng điểm bằng 0', () => {
    for (const seed of seeds.slice(0, 6)) {
      const s = playRandomly(maubinh, 4, { time: 5 }, seed, (st, uid) => (uid === 'u0' ? [] : [{ type: 'submit', cards: st.hands[uid] }]), (st) => st.phase === 'result')
      expect(s.seats.reduce((a, p) => a + p.score, 0)).toBe(0)
    }
  })
})

describe('Ma Sói', () => {
  it('số vai khớp số người, sói luôn là thiểu số', () => {
    for (let n = 4; n <= 15; n++) {
      const roles = rolesFor(n)
      expect(roles).toHaveLength(n)
      expect(roles.filter((r) => r === 'wolf').length).toBeLessThan(n / 2)
    }
  })
  it('chơi ngẫu nhiên luôn có phe thắng', () => {
    const winners = new Set<string | null>()
    for (const seed of seeds) {
      const n = 4 + (seed % 12)
      const s = playRandomly(werewolf, n, { talkTime: 10 }, seed, (_, __, rng) => {
        const uid = `u${Math.floor(rng() * n)}`
        return [{ type: 'target', uid }, { type: 'vote', uid }, { type: 'vote', uid }, { type: 'shoot', uid }, { type: 'poison', uid }, { type: 'heal' }, { type: 'witchDone' }, { type: 'skipTalk' }]
      }, (st) => st.phase === 'over')
      winners.add(s.winner)
      const wolves = s.players.filter((p) => p.alive && s.roles[p.uid] === 'wolf').length
      expect(s.winner).toBe(wolves ? 'wolves' : 'village')
    }
    expect(winners.size).toBe(2)
  })
  it('không lộ vai hay chat sói', () => {
    const ctx = makeCtx(people(8), 2)
    const s = werewolf.init(people(8), { talkTime: 60 }, ctx)
    ctx.now += 11_000
    werewolf.tick(s, ctx)
    const wolf = Object.keys(s.roles).find((u) => s.roles[u] === 'wolf')!
    const villager = Object.keys(s.roles).find((u) => s.roles[u] === 'villager')!
    werewolf.act(s, wolf, { type: 'chat', text: 'cắn ai đây' }, ctx)
    expect(() => werewolf.act(s, villager, { type: 'chat', text: 'alo' }, ctx)).toThrow()
    expect(JSON.stringify(werewolf.publicView(s))).not.toContain('cắn ai đây')
    expect(werewolf.publicView(s).revealed).toEqual({})
    expect(werewolf.privateView(s, villager)!.messages).toHaveLength(0)
    expect(werewolf.privateView(s, villager)!.wolves).toEqual([])
    expect(werewolf.privateView(s, wolf)!.messages).toHaveLength(1)
  })
})

describe('Vẽ Đoán Từ', () => {
  it('kho từ đủ lớn, so không dấu', () => {
    expect(WORDS.length).toBeGreaterThan(200)
    expect(normalize('  Bánh  ĐA cua ')).toBe('banh da cua')
  })
  it('đoán đúng được điểm, từ khóa không lọt ra công khai', () => {
    const ctx = makeCtx(people(3))
    const s = skribbl.init(people(3), { rounds: 1, drawTime: 60 }, ctx)
    skribbl.act(s, s.drawer, { type: 'choose', index: 0 }, ctx)
    const [a, b] = ['u0', 'u1', 'u2'].filter((u) => u !== s.drawer)
    const leak = () => JSON.stringify(skribbl.publicView(s)).includes(s.word)
    expect(leak()).toBe(false)
    skribbl.act(s, a, { type: 'guess', text: normalize(s.word) }, ctx)
    skribbl.act(s, a, { type: 'guess', text: `đáp án là ${s.word}` }, ctx)
    skribbl.act(s, s.drawer, { type: 'guess', text: s.word }, ctx)
    skribbl.act(s, b, { type: 'guess', text: `chắc là ${s.word}` }, ctx)
    expect(leak()).toBe(false)
    expect(skribbl.privateView(s, a)!.word).toBe(s.word)
    expect(skribbl.privateView(s, b)!.word).toBeNull()
    skribbl.act(s, b, { type: 'guess', text: s.word }, ctx)
    expect(s.phase).toBe('reveal')
    expect(s.players.every((p) => p.score > 0)).toBe(true)
  })
  it('chạy hết các vòng', () => {
    for (const seed of seeds.slice(0, 10))
      playRandomly(skribbl, 3, { rounds: 2, drawTime: 10 }, seed, (st, _, rng) => [{ type: 'choose', index: 0 }, { type: 'guess', text: rng() < 0.2 ? st.word || 'x' : 'abc' }], (st) => st.phase === 'over')
  })
})
