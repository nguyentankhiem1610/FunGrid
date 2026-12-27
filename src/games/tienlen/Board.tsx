import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { GameViewProps } from '../../core/types'
import { cardLabel, sortTienLen, type Card as CardId } from '../../core/cardEngine'
import { Card, Hand } from '../../components/Card'
import { ResultPanel } from '../../components/ResultPanel'
import { othersFrom, SeatView, TableLayout } from '../../components/TableLayout'
import { Button } from '../../components/ui'
import { sfx } from '../../lib/audio'
import { beats, detect, isChop } from './combos'
import type { Action, Priv, Pub } from './logic'

const PLACES = ['Nhất', 'Nhì', 'Ba', 'Bét']

export default function Board({ pub, priv, me, isHost, players, send }: GameViewProps<Pub, Priv, Action>) {
  const [selected, setSelected] = useState<CardId[]>([])
  const hand = priv?.hand ?? []
  const picked = selected.filter((c) => hand.includes(c))
  const myTurn = pub.phase === 'playing' && pub.turn === me
  const combo = useMemo(() => detect(picked), [picked.join()])
  const prev = pub.trick?.combo
  const quickChop = Boolean(prev && combo?.type === 'pairs' && combo.size >= 8 && isChop(prev, combo) && pub.trick?.by !== me)

  const problem = !picked.length
    ? ''
    : !combo
      ? 'Bộ bài không hợp lệ'
      : prev && !beats(prev, combo)
        ? 'Chưa chặn được bài trên bàn'
        : !prev && pub.mustInclude !== null && !picked.includes(pub.mustInclude)
          ? `Lượt đầu phải có lá ${cardLabel(pub.mustInclude)}`
          : ''
  const canPlay = picked.length > 0 && !problem && (myTurn || quickChop)

  useEffect(() => sfx.deal(), [pub.round])
  useEffect(() => {
    if (!pub.moves || !pub.move) return
    if (pub.move.text === 'Chặt!') sfx.chop()
    else if (pub.move.text !== 'Bỏ lượt') sfx.play()
  }, [pub.moves])
  useEffect(() => {
    if (myTurn) sfx.turn()
  }, [myTurn])
  useEffect(() => {
    if (pub.phase === 'result') (pub.finished[0] === me ? sfx.win : sfx.lose)()
  }, [pub.phase])

  const seat = (p: Pub['seats'][number]) => ({
    ...p,
    online: players[p.uid]?.online ?? false,
    active: pub.phase === 'playing' && pub.turn === p.uid,
    dim: pub.passed.includes(p.uid),
    detail: `${p.score} điểm`,
    cardBacks: pub.phase === 'playing' ? pub.counts[p.uid] : undefined,
    badge: pub.finished.includes(p.uid)
      ? pub.instant ? 'Tới trắng' : PLACES[pub.finished.length === pub.seats.length && pub.finished.at(-1) === p.uid ? 3 : pub.finished.indexOf(p.uid)]
      : pub.passed.includes(p.uid) ? 'Bỏ lượt' : undefined,
  })
  const mine = pub.seats.find((p) => p.uid === me)
  const nameOf = (uid: string) => pub.seats.find((p) => p.uid === uid)?.name

  return (
    <TableLayout
      pinned={pub.phase !== 'result'}
      seats={othersFrom(pub.seats, me).map(seat)}
      deadline={pub.deadline}
      total={pub.turnTime}
      center={
        pub.phase === 'result' ? (
          <>
            <ResultPanel
              title={pub.instant ? `${nameOf(pub.instant.uid)} tới trắng: ${pub.instant.name}!` : `${nameOf(pub.finished[0])} về nhất!`}
              rows={pub.seats.slice().sort((a, b) => b.gained - a.gained).map((p) => ({ ...p, total: p.score, note: pub.revealed?.[p.uid]?.length ? `còn ${pub.revealed[p.uid].length} lá` : '' }))}
              isHost={isHost}
              onNext={() => send({ type: 'next' })}
            />
            {Object.entries(pub.revealed ?? {}).filter(([, h]) => h.length > 0).map(([uid, h]) => (
              <div key={uid} className="flex max-w-full flex-wrap items-center justify-center gap-0.5">
                <span className="mr-2 text-sm">{nameOf(uid)}</span>
                {h.map((c) => <Card key={c} card={c} size="xs" />)}
              </div>
            ))}
          </>
        ) : (
          <>
            <AnimatePresence mode="popLayout">
              {pub.trick ? (
                <motion.div key={pub.trick.combo.cards.join()} exit={{ opacity: 0, scale: 0.8 }} className="flex max-w-full justify-center px-4">
                  {pub.trick.combo.cards.map((c, i) => <div key={c} className={i ? '-ml-4 sm:-ml-3' : ''}><Card card={c} size="md" index={i} /></div>)}
                </motion.div>
              ) : (
                <motion.p key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-cream/80">{myTurn ? 'Mời bạn mở vòng' : `${nameOf(pub.turn)} mở vòng`}</motion.p>
              )}
            </AnimatePresence>
            <p className="min-h-6 text-sm text-cream/80">
              {pub.trick && <>Bài của <b>{nameOf(pub.trick.by)}</b></>}
              {pub.chop && <b className="ml-2 text-mai">Chặt! {pub.chop.points} điểm</b>}
            </p>
          </>
        )
      }
    >
      {mine && pub.phase === 'playing' ? (
        <div className="flex flex-col gap-2">
          <Hand cards={hand} selected={picked} onToggle={(c) => setSelected((s) => (s.includes(c) ? s.filter((x) => x !== c) : sortTienLen([...s, c])))} />
          <div className="flex items-center gap-2">
            <SeatView seat={{ ...seat(mine), cardBacks: undefined }} deadline={pub.deadline} total={pub.turnTime} me />
            <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <p role="status" className="min-h-5 text-center text-sm text-mai">{problem || (myTurn ? 'Tới lượt bạn' : '')}</p>
              <div className="flex w-full max-w-md gap-1.5 sm:gap-2 [&>button]:px-1.5">
                <Button tone="quiet" className="flex-1" disabled={!picked.length} onClick={() => setSelected([])}>Bỏ chọn</Button>
                <Button tone="danger" className="flex-1" disabled={!myTurn || !pub.trick} onClick={() => send({ type: 'pass' })}>Bỏ lượt</Button>
                <Button tone="mai" className="flex-1" disabled={!canPlay} onClick={() => { send({ type: 'play', cards: picked }); setSelected([]) }}>Đánh</Button>
              </div>
            </div>
          </div>
        </div>
      ) : !mine ? <p className="py-3 text-center text-mist">Bạn đang xem. Ván sau bạn sẽ được chia bài.</p> : null}
    </TableLayout>
  )
}
