import { describe, expect, it } from 'vitest'
import { deal, freshDeck, parseCard, parseCards, cardLabel, rankOf, suitOf } from './cardEngine'
import { bestOf, compareRank, evaluate } from './handRank'
import { seeded } from './testing'
import { generateRoomId, isRoomId } from '../lib/roomId'

describe('cardEngine', () => {
  it('xáo đủ 52 lá không trùng và chia không mất lá', () => {
    const deck = freshDeck()
    expect(new Set(deck).size).toBe(52)
    const hands = deal(deck, 4, 13)
    expect(new Set(hands.flat()).size).toBe(52)
    expect(deck).toHaveLength(0)
  })
  it('Fisher-Yates phân bố đều', () => {
    const rng = seeded(5)
    const first = Array(52).fill(0)
    for (let i = 0; i < 26000; i++) first[freshDeck(rng)[0]]++
    expect(Math.min(...first)).toBeGreaterThan(400)
    expect(Math.max(...first)).toBeLessThan(600)
  })
  it('đọc và ghi tên lá', () => {
    const c = parseCard('10h')
    expect([rankOf(c), suitOf(c), cardLabel(c)]).toEqual([10, 3, '10♥'])
  })
  it('mã phòng 6 ký tự', () => expect(isRoomId(generateRoomId())).toBe(true))
})

describe('handRank', () => {
  const cat = (t: string) => evaluate(parseCards(t))[0]
  it('nhận đủ 9 loại', () => {
    expect([
      cat('2h 5s 9d Jc Ah'), cat('2h 2s 9d Jc Ah'), cat('2h 2s 9d 9c Ah'), cat('2h 2s 2d Jc Ah'), cat('2h 3s 4d 5c Ah'),
      cat('2h 5h 9h Jh Ah'), cat('2h 2s 2d Jc Jh'), cat('2h 2s 2d 2c Ah'), cat('9h 10h Jh Qh Kh'),
    ]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
  })
  it('sảnh A-5 nhỏ hơn sảnh 2-6', () => {
    expect(compareRank(evaluate(parseCards('Ah 2s 3d 4c 5h')), evaluate(parseCards('2h 3s 4d 5c 6h')))).toBeLessThan(0)
  })
  it('chọn 5 lá tốt nhất trong 7', () => {
    expect(bestOf(parseCards('Ah Kh Qh Jh 10h 2s 2d')).rank).toEqual([8, 14])
    expect(bestOf(parseCards('3h 3s 9d 9c Ah As 2d')).rank).toEqual([2, 14, 9, 3])
  })
})
