import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowDownWideNarrow, Check, Pencil, Spade, Wand2 } from 'lucide-react'
import type { GameViewProps } from '../../core/types'
import { sortByRank, sortBySuit, type Card as CardId } from '../../core/cardEngine'
import { describeRank, evaluate } from '../../core/handRank'
import { Card } from '../../components/Card'
import { ResultPanel } from '../../components/ResultPanel'
import { othersFrom, SeatView } from '../../components/TableLayout'
import { Timer } from '../../components/Timer'
import { Avatar, Button } from '../../components/ui'
import { serverNow } from '../../lib/firebase'
import { sfx } from '../../lib/audio'
import { ROW_NAMES, autoArrange, isFoul, specialOf, toRows } from './scoring'
import type { Action, Priv, Pub } from './logic'

const signed = (n: number) => (n > 0 ? `+${n}` : String(n))
const STEP_MS = 2200

export default function Board({ pub, priv, me, isHost, players, send }: GameViewProps<Pub, Priv, Action>) {
  const mine = pub.seats.find((p) => p.uid === me)
  useEffect(() => sfx.deal(), [pub.round])
  if (pub.phase === 'result' && pub.reports) return <Result key={pub.round} pub={pub} isHost={isHost} me={me} onNext={() => send({ type: 'next' })} />
  return (
    <div className="flex flex-1 flex-col gap-3 rounded-[2rem] border-[6px] border-[#7a4a26] bg-[#14655a] p-2 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 justify-center gap-0 sm:gap-4">
          {othersFrom(pub.seats, me).map((p) => (
            <SeatView key={p.uid} seat={{ ...p, online: players[p.uid]?.online ?? false, detail: `${p.score} điểm`, badge: p.done ? 'Xong' : undefined }} />
          ))}
        </div>
        <Timer deadline={pub.deadline} total={pub.total} size={60} alarm={!!mine && !mine.done} />
      </div>
      {mine && priv ? <Arrange key={pub.round} priv={priv} done={mine.done} send={send} /> : <p className="py-10 text-center">Bạn đang xem. Ván sau bạn sẽ được chia bài.</p>}
    </div>
  )
}

function Arrange({ priv, done, send }: { priv: Priv; done: boolean; send(a: Action): void }) {
  const [cards, setCards] = useState<CardId[]>(priv.rows ?? priv.hand)
  const [from, setFrom] = useState<number | null>(null)
  const rows = toRows(cards)
  const foul = isFoul(rows)
  const special = specialOf(cards, rows)

  const tap = (i: number) => {
    if (done) return
    if (from === null) return setFrom(i)
    if (from !== i) {
      const next = cards.slice()
      ;[next[from], next[i]] = [next[i], next[from]]
      setCards(next)
      sfx.play()
    }
    setFrom(null)
  }
  const arrange = (next: CardId[]) => {
    setCards(next)
    setFrom(null)
    sfx.deal()
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 sm:gap-3">
      {rows.map((row, r) => {
        const offset = [0, 3, 8][r]
        return (
          <div key={r} className="w-full max-w-md rounded-2xl bg-ink/35 p-2">
            <p className="mb-1.5 flex justify-between gap-2 px-1 text-sm"><b>{ROW_NAMES[r]}</b><span className="text-mai">{describeRank(evaluate(row))}</span></p>
            <div className="flex justify-center gap-1 sm:gap-2">
              {row.map((c, i) => (
                <motion.div key={c} layout>
                  <Card card={c} size="md" index={offset + i} selected={from === offset + i} dim={done} onClick={() => tap(offset + i)} />
                </motion.div>
              ))}
            </div>
          </div>
        )
      })}
      <p role="status" className={`min-h-6 text-center font-extrabold ${special ? 'text-mai' : foul ? 'text-chili' : 'text-jade'}`}>
        {special ? `Tới trắng: ${special.name}!` : foul ? 'Binh lủng! Chi sau phải mạnh hơn chi trước' : done ? 'Đã xếp xong, chờ mọi người' : 'Bài hợp lệ. Chạm hai lá để đổi chỗ'}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {done ? (
          <Button tone="quiet" onClick={() => send({ type: 'edit' })}><Pencil size={17} /> Xếp lại</Button>
        ) : (
          <>
            <Button tone="quiet" onClick={() => arrange(sortByRank(cards))}><ArrowDownWideNarrow size={17} /> Theo số</Button>
            <Button tone="quiet" onClick={() => arrange(sortBySuit(cards))}><Spade size={17} /> Theo chất</Button>
            <Button tone="quiet" onClick={() => arrange(autoArrange(priv.hand).flat())}><Wand2 size={17} /> Tự xếp</Button>
            <Button tone={foul && !special ? 'danger' : 'mai'} onClick={() => send({ type: 'submit', cards })}><Check size={18} /> {foul && !special ? 'Chịu lủng' : 'Xong'}</Button>
          </>
        )}
      </div>
    </div>
  )
}

/** Lật lần lượt chi đầu, chi giữa, chi cuối rồi hiện tổng kết. */
function Result({ pub, isHost, me, onNext }: { pub: Pub; isHost: boolean; me: string; onNext(): void }) {
  const stepNow = () => Math.min(3, Math.floor((serverNow() - pub.resultAt) / STEP_MS))
  const [step, setStep] = useState(stepNow)
  useEffect(() => {
    const id = setInterval(() => setStep(stepNow()), 250)
    return () => clearInterval(id)
  }, [pub.resultAt])
  useEffect(() => {
    if (step < 3) sfx.flip()
    else {
      const gained = pub.seats.find((p) => p.uid === me)?.gained ?? 0
      if (gained) (gained > 0 ? sfx.win : sfx.lose)()
    }
  }, [step])
  return (
    <div className="flex flex-1 flex-col gap-4 rounded-[2rem] border-[6px] border-[#7a4a26] bg-[#14655a] p-2 sm:p-5">
      <div className="grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4">
        {pub.seats.map((p) => {
          const r = pub.reports![p.uid]
          return (
            <section key={p.uid} aria-label={`Bài của ${p.name}`} className={`rounded-2xl bg-ink/40 p-2 ${p.uid === me ? 'ring-2 ring-mai' : ''}`}>
              <div className="mb-2 flex items-center gap-2">
                <Avatar avatar={p.avatar} size={32} />
                <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                {step >= 3 && <motion.b initial={{ scale: 2 }} animate={{ scale: 1 }} className={p.gained > 0 ? 'text-jade' : p.gained < 0 ? 'text-chili' : ''}>{signed(p.gained)}</motion.b>}
              </div>
              {r.rows.map((row, i) => (
                <div key={i} className="mb-1.5">
                  <div className="flex justify-center">{row.map((c, k) => <div key={k} className={k ? '-ml-1.5 sm:ml-0.5' : ''}><Card card={step >= i ? c : null} size="xs" /></div>)}</div>
                  <p className="flex min-h-5 justify-between gap-1 text-xs"><span className="truncate text-mist">{step >= i && r.labels[i]}</span>{step >= i && !r.special && <b>{signed(r.rowTotals[i])}</b>}</p>
                </div>
              ))}
              <p className="min-h-5 text-center text-xs font-extrabold">
                {step >= 3 && (r.special ? <span className="text-mai">{r.special}</span> : r.foul ? <span className="text-chili">Binh lủng</span> : r.scoops ? <span className="text-jade">Ăn sập {r.scoops} nhà (x2)</span> : null)}
              </p>
            </section>
          )
        })}
      </div>
      {step >= 3 && (
        <ResultPanel
          title="Tổng kết ván"
          rows={pub.seats.slice().sort((a, b) => b.gained - a.gained).map((p) => ({ ...p, total: p.score, note: pub.reports![p.uid].special ?? (pub.reports![p.uid].foul ? 'Binh lủng' : '') }))}
          isHost={isHost}
          onNext={onNext}
        />
      )}
    </div>
  )
}
