import { useEffect, useState } from 'react'
import { Coins, Crown } from 'lucide-react'
import type { GameViewProps } from '../../core/types'
import { Card, Hand } from '../../components/Card'
import { ResultPanel } from '../../components/ResultPanel'
import { othersFrom, SeatView, TableLayout } from '../../components/TableLayout'
import { Avatar, Button, Modal } from '../../components/ui'
import { Timer } from '../../components/Timer'
import { sfx } from '../../lib/audio'
import { describe, valueOf } from './hand'
import { BETS, MIN_DEALER, MIN_PLAYER, canStop, isFull, type Action, type Priv, type Pub } from './logic'

export default function Board({ pub, priv, me, isHost, players, send }: GameViewProps<Pub, Priv, Action>) {
  const mine = pub.seats.find((p) => p.uid === me)
  const isDealer = pub.dealer === me
  const myTurn = pub.turn === me
  const hand = pub.phase === 'betting' ? [] : (priv?.hand ?? [])
  const value = hand.length ? valueOf(hand) : null
  const enough = hand.length > 0 && canStop(hand, isDealer)
  const full = isFull(hand)
  const [choosing, setChoosing] = useState(false)
  const canPass = (isDealer || isHost) && (pub.phase === 'betting' || pub.phase === 'result')
  const nextDealer = pub.nextDealer ?? pub.dealer
  // Đang đặt cược thì chỉ trao cho người có trong ván; xong ván thì trao được cho cả người mới vào
  const candidates = Object.entries(players).filter(([u, p]) => u !== nextDealer && p.online && (pub.phase === 'result' || pub.seats.some((x) => x.uid === u)))
  const nameOf = (uid: string) => pub.seats.find((p) => p.uid === uid)?.name

  useEffect(() => {
    if (pub.phase === 'players' && pub.events) sfx.deal()
    if (pub.phase === 'result' && mine?.gained) (mine.gained > 0 ? sfx.win : sfx.lose)()
  }, [pub.phase])
  useEffect(() => {
    if (pub.events) (pub.phase === 'betting' ? sfx.chip : sfx.flip)()
  }, [pub.events])
  useEffect(() => {
    if (myTurn) sfx.turn()
  }, [myTurn])

  useEffect(() => {
    if (value?.kind === 'bust' && pub.phase !== 'result') sfx.bad()
  }, [value?.kind])

  const cardsOf = (uid: string): (number | null)[] =>
    pub.shown[uid] ?? (uid === pub.dealer ? priv?.dealerHand : null) ?? Array<null>(pub.counts[uid] ?? 0).fill(null)

  const seat = (p: Pub['seats'][number]) => ({
    ...p,
    online: players[p.uid]?.online ?? false,
    active: pub.turn === p.uid || (pub.phase === 'betting' && p.uid !== pub.dealer && !p.bet),
    detail: `${p.chips} chip${p.bet ? `, cược ${p.bet}` : ''}`,
    badge: p.uid === pub.dealer ? 'Nhà cái' : p.settled ? (p.gained > 0 ? `Thắng ${p.gained}` : p.gained < 0 ? `Thua ${-p.gained}` : 'Hòa') : p.done ? 'Xong lượt' : undefined,
  })

  const passButton = canPass && candidates.length > 0 && (
    <Button size="sm" tone="quiet" onClick={() => setChoosing(true)}><Crown size={16} /> Chuyển cái</Button>
  )

  return (
    <>
    <Modal open={choosing && canPass} onClose={() => setChoosing(false)} title="Trao cái cho ai?">
      <div className="grid gap-2 sm:grid-cols-2">
        {candidates.map(([u, p]) => (
          <button
            key={u}
            type="button"
            onClick={() => {
              send({ type: 'passDealer', uid: u })
              setChoosing(false)
            }}
            className="flex min-h-14 items-center gap-3 rounded-2xl bg-raised px-3 text-left font-semibold hover:bg-line"
          >
            <Avatar avatar={p.avatar} size={36} /> <span className="truncate">{p.name}</span>
          </button>
        ))}
      </div>
    </Modal>
    <TableLayout
      pinned={pub.phase !== 'result'}
      seats={othersFrom(pub.seats, me).map((p) => ({
        ...seat(p),
        below: pub.phase !== 'betting' && (
          <>
            <div className="mt-1 flex justify-center">
              {cardsOf(p.uid).map((c, i) => (
                <div key={i} className={i ? '-ml-3' : ''}><Card card={c} size="xs" index={i} /></div>
              ))}
            </div>
            {pub.labels[p.uid] && <span className="text-xs font-extrabold text-mai">{pub.labels[p.uid]}</span>}
            {isDealer && myTurn && !p.settled && (
              <Button size="sm" tone="mai" className="max-sm:hidden" disabled={!enough} onClick={() => send({ type: 'check', uid: p.uid })}>Xét</Button>
            )}
          </>
        ),
      }))}
      deadline={pub.phase === 'betting' ? null : pub.deadline}
      total={pub.total}
      center={
        pub.phase === 'result' ? (
          <>
          <ResultPanel
            title={`Nhà cái ${nameOf(pub.dealer)}: ${pub.labels[pub.dealer]}`}
            rows={pub.seats.map((p) => ({ ...p, total: p.chips, note: pub.labels[p.uid] }))}
            isHost={isHost}
            onNext={() => send({ type: 'next' })}
          />
          <p className="text-sm">Ván sau <b className="text-mai">{players[nextDealer]?.name ?? nameOf(nextDealer)}</b> làm cái</p>
          {passButton}
          </>
        ) : pub.phase === 'betting' ? (
          <>
            <Timer deadline={pub.deadline} total={pub.total} size={60} alarm={!!mine && !isDealer && !mine.bet} />
            <p>{isDealer ? 'Bạn làm cái. Chờ nhà con đặt cược' : `${nameOf(pub.dealer)} làm cái`}</p>
            {passButton}
          </>
        ) : (
          <p className="text-lg font-semibold">{myTurn ? 'Tới lượt bạn' : pub.phase === 'dealer' ? `Nhà cái ${nameOf(pub.turn)} đang xét bài` : `${nameOf(pub.turn)} đang rút bài`}</p>
        )
      }
    >
      {mine ? (
        <div className="flex flex-col items-center gap-2">
          {hand.length > 0 && <Hand cards={hand} />}
          <div className="flex w-full items-center gap-3">
            <SeatView seat={seat(mine)} deadline={pub.phase === 'betting' ? null : pub.deadline} total={pub.total} me />
            <div className="flex flex-1 flex-col items-center gap-2">
              {hand.length > 0 && <p role="status" className={`text-lg font-extrabold ${value?.kind === 'bust' ? 'text-chili' : 'text-mai'}`}>{describe(hand)}</p>}
              {priv?.dealerHand && pub.phase !== 'result' && <p className="text-sm text-mist">Nhà cái đang có {describe(priv.dealerHand)}</p>}
              {pub.phase === 'betting' && !isDealer && !mine.bet && (
                <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Đặt cược">
                  {BETS.map((b) => <Button key={b} tone="mai" onClick={() => send({ type: 'bet', amount: b })}><Coins size={16} />{b}</Button>)}
                </div>
              )}
              {pub.phase === 'betting' && mine.bet > 0 && <p className="text-mist">Đã đặt {mine.bet}, chờ người khác</p>}
              {myTurn && (
                <>
                  <div className="flex w-full max-w-sm gap-2">
                    <Button className="flex-1" tone="jade" disabled={full} onClick={() => send({ type: 'draw' })}>Rút bài</Button>
                    {isDealer
                      ? <Button className="flex-1" tone="mai" disabled={!enough} onClick={() => send({ type: 'checkAll' })}>Xét cả làng</Button>
                      : <Button className="flex-1" tone="mai" disabled={!enough} onClick={() => send({ type: 'stand' })}>Kết thúc lượt</Button>}
                  </div>
                  {isDealer && (
                    <div className="flex flex-wrap justify-center gap-2 sm:hidden" role="group" aria-label="Xét từng người">
                      {pub.seats.filter((p) => p.uid !== me && !p.settled).map((p) => (
                        <Button key={p.uid} size="sm" tone="quiet" disabled={!enough} onClick={() => send({ type: 'check', uid: p.uid })}>Xét {p.name}</Button>
                      ))}
                    </div>
                  )}
                  {full && !isDealer && <p className="text-center text-sm text-mist">Chưa ai biết bài của bạn. Xem xong thì bấm Kết thúc lượt.</p>}
                  {!enough && <p className="text-sm text-mist">Chưa đủ tuổi, cần ít nhất {isDealer ? MIN_DEALER : MIN_PLAYER} điểm</p>}
                </>
              )}
            </div>
          </div>
        </div>
      ) : <p className="py-3 text-center text-mist">Bạn đang xem. Ván sau bạn sẽ được chia bài.</p>}
    </TableLayout>
    </>
  )
}
