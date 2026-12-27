import { useEffect, useMemo, useState } from 'react'
import type { GameViewProps } from '../../core/types'
import { bestOf, describeRank, evaluate } from '../../core/handRank'
import { rankOf } from '../../core/cardEngine'
import { Card } from '../../components/Card'
import { ResultPanel } from '../../components/ResultPanel'
import { othersFrom, SeatView, TableLayout } from '../../components/TableLayout'
import { Button } from '../../components/ui'
import { sfx } from '../../lib/audio'
import type { Action, Priv, Pub } from './logic'

const STREETS = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' }

export default function Board({ pub, priv, me, isHost, players, send }: GameViewProps<Pub, Priv, Action>) {
  const mine = pub.seats.find((p) => p.uid === me)
  const myTurn = pub.phase === 'betting' && pub.turn === me
  const hole = priv?.hole ?? []
  const toCall = mine ? Math.min(mine.chips, pub.currentBet - mine.bet) : 0
  const max = mine ? mine.bet + mine.chips : 0
  const min = Math.min(max, pub.currentBet + pub.minRaise)
  const canRaise = max > pub.currentBet
  const [raise, setRaise] = useState(0)
  const raiseTo = Math.min(max, Math.max(min, raise))
  const handName = useMemo(() => {
    if (hole.length < 2) return ''
    if (pub.board.length >= 3) return describeRank(bestOf([...hole, ...pub.board]).rank)
    return rankOf(hole[0]) === rankOf(hole[1]) ? describeRank(evaluate(hole)) : ''
  }, [hole.join(), pub.board.join()])
  const nameOf = (uid: string) => pub.seats.find((p) => p.uid === uid)?.name
  const winning = pub.winners.flatMap((w) => w.cards)

  useEffect(() => sfx.deal(), [pub.round])
  useEffect(() => {
    if (pub.moves) sfx.chip()
  }, [pub.moves])
  useEffect(() => {
    if (pub.board.length) sfx.flip()
  }, [pub.board.length])
  useEffect(() => {
    if (myTurn) {
      sfx.turn()
      setRaise(0)
    }
  }, [myTurn])
  useEffect(() => {
    if (pub.phase === 'result' && mine?.gained) (mine.gained > 0 ? sfx.win : sfx.lose)()
  }, [pub.phase])

  const crowded = pub.seats.length > 8

  const seat = (p: Pub['seats'][number]) => ({
    ...p,
    online: players[p.uid]?.online ?? false,
    active: pub.phase === 'betting' && pub.turn === p.uid,
    dim: p.folded || p.out,
    detail: crowded ? `${p.chips}${p.uid === pub.dealer ? ' (D)' : ''}` : `${p.chips} chip${p.uid === pub.dealer ? ', dealer' : ''}`,
    badge: p.out ? 'Hết chip' : p.last || undefined,
  })
  const pots = (f: number) => Math.round(pub.currentBet + f * (pub.pot + toCall))

  return (
    <TableLayout
      pinned={pub.phase !== 'result'}
      seats={othersFrom(pub.seats, me).map((p) => ({
        ...seat(p),
        below: (
          <>
            {!p.out && !p.folded && (
              <div className="mt-1 flex gap-0.5">
                {(pub.shown[p.uid] ?? [null, null]).map((c, i) => <Card key={i} card={c} size={crowded ? 'xxs' : 'xs'} index={i} highlight={c !== null && winning.includes(c)} />)}
              </div>
            )}
            {p.bet > 0 && <span className="text-xs font-extrabold text-mai">Bet {p.bet}</span>}
          </>
        ),
      }))}
      deadline={pub.deadline}
      total={pub.total}
      center={
        <>
          <p className="font-display text-lg text-mai">Pot {pub.pot}</p>
          <div className="flex gap-1.5" aria-label="Bài chung">
            {Array.from({ length: 5 }, (_, i) => pub.board[i] === undefined
              ? <span key={`e${i}`} className="h-[60px] w-[42px] rounded-lg border-2 border-dashed border-cream/25 sm:h-[80px] sm:w-[56px]" />
              : <span key={pub.board[i]}><span className="sm:hidden"><Card card={pub.board[i]} size="sm" highlight={winning.includes(pub.board[i])} /></span><span className="hidden sm:block"><Card card={pub.board[i]} size="md" highlight={winning.includes(pub.board[i])} /></span></span>)}
          </div>
          {pub.phase === 'result' ? (
            <ResultPanel
              title={pub.winners.map((w) => `${nameOf(w.uid)} thắng ${w.amount}${w.hand ? ` với ${w.hand}` : ''}`).join(', ')}
              rows={pub.seats.filter((p) => !p.out || p.uid === me).sort((a, b) => b.gained - a.gained).map((p) => ({ ...p, total: p.chips, note: p.folded ? 'Fold' : pub.shown[p.uid] ? describeRank(bestOf([...pub.shown[p.uid], ...pub.board]).rank) : '' }))}
              isHost={isHost}
              canNext={Object.entries(players).filter(([u, p]) => p.online && (pub.seats.find((x) => x.uid === u)?.chips ?? 1) > 0).length >= 2}
              onNext={() => send({ type: 'next' })}
            />
          ) : <p className="text-sm text-cream/80">{STREETS[pub.street]}{pub.phase === 'runout' ? ': all in, lật bài!' : ''}, blind {pub.blind / 2}/{pub.blind}</p>}
        </>
      }
    >
      {mine ? (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <SeatView seat={{ ...seat(mine), dim: mine.folded }} deadline={pub.deadline} total={pub.total} me />
          {hole.length > 0 && (
            <div className="flex flex-col items-center gap-1">
              <div className="flex gap-1.5">{hole.map((c, i) => <Card key={c} card={c} size="lg" index={i} dim={mine.folded} highlight={winning.includes(c)} />)}</div>
              <span className="text-sm font-semibold text-mai">{handName}</span>
            </div>
          )}
          {pub.phase === 'betting' && (
            <div className="w-full max-w-md space-y-2 sm:w-auto sm:flex-1">
              <div className="flex gap-2">
                <Button tone="danger" className="flex-1" disabled={!myTurn} onClick={() => send({ type: 'fold' })}>Fold</Button>
                <Button tone="jade" className="flex-1" disabled={!myTurn} onClick={() => send({ type: 'call' })}>{toCall > 0 ? (toCall === mine.chips ? `All in ${toCall}` : `Call ${toCall}`) : 'Check'}</Button>
                <Button tone="mai" className="flex-1" disabled={!myTurn || !canRaise} onClick={() => send({ type: 'raise', to: raiseTo })}>{raiseTo === max ? 'All in' : pub.currentBet > 0 ? 'Raise' : 'Bet'} {canRaise ? raiseTo : ''}</Button>
              </div>
              {myTurn && canRaise && min < max && (
                <div className="flex items-center gap-2">
                  <input type="range" aria-label="Mức raise" min={min} max={max} step={Math.max(1, pub.blind / 2)} value={raiseTo} onChange={(e) => setRaise(Number(e.target.value))} className="h-10 min-w-0 flex-1 accent-mai" />
                  <Button size="sm" tone="quiet" onClick={() => setRaise(pots(0.5))}>½ pot</Button>
                  <Button size="sm" tone="quiet" onClick={() => setRaise(pots(1))}>Pot</Button>
                  <Button size="sm" tone="quiet" onClick={() => setRaise(max)}>Max</Button>
                </div>
              )}
            </div>
          )}
          {pub.phase === 'result' && mine.chips <= 0 && <Button tone="mai" onClick={() => send({ type: 'rebuy' })}>Nhận lại chip để chơi tiếp</Button>}
        </div>
      ) : <p className="py-3 text-center text-mist">Bạn đang xem. Ván sau bạn sẽ được chia bài.</p>}
    </TableLayout>
  )
}
