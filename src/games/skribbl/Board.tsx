import { useEffect, useMemo, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Pencil, Trophy } from 'lucide-react'
import type { GameViewProps } from '../../core/types'
import { Avatar, Button } from '../../components/ui'
import { ChatBox } from '../../components/ChatBox'
import { Timer } from '../../components/Timer'
import { sfx } from '../../lib/audio'
import { Canvas } from './Canvas'
import type { Action, Priv, Pub } from './logic'

export default function Board({ pub, priv, me, isHost, players, send }: GameViewProps<Pub, Priv, Action>) {
  const roomId = (useParams().roomId ?? '').toUpperCase()
  const drawing = pub.drawer === me
  const ranked = useMemo(() => pub.players.slice().sort((a, b) => b.score - a.score), [pub.players])
  const messages = useMemo(
    () => [...pub.messages, ...(priv?.messages ?? [])].sort((a, b) => Number(a.id) - Number(b.id)),
    [pub.messages, priv?.messages],
  )
  const solved = pub.solved.includes(me)
  const drawerName = pub.players.find((p) => p.uid === pub.drawer)?.name

  const solvedCount = useRef(pub.solved.length)
  useEffect(() => {
    if (pub.solved.length > solvedCount.current) sfx.good()
    solvedCount.current = pub.solved.length
  }, [pub.solved.length])
  useEffect(() => {
    if (pub.phase === 'choosing' && drawing) sfx.turn()
    if (pub.phase === 'over') sfx.win()
  }, [pub.phase, drawing])

  const text = priv?.word ? [...priv.word] : pub.word ? [...pub.word] : pub.mask
  return (
    <div className="grid min-h-0 flex-1 content-start gap-2 lg:grid-cols-[13rem_1fr_19rem] lg:content-stretch">
      <ol aria-label="Bảng điểm" className="scroll-thin order-2 flex gap-2 overflow-x-auto lg:order-1 lg:flex-col lg:overflow-y-auto">
        {ranked.map((p, i) => (
          <motion.li layout key={p.uid} className={`flex shrink-0 items-center gap-2 rounded-2xl p-2 pr-3 ${pub.solved.includes(p.uid) ? 'bg-jade text-ink' : 'bg-panel'}`}>
            <span className="w-4 text-center font-extrabold">{i + 1}</span>
            <Avatar avatar={p.avatar} size={36} dim={!players[p.uid]?.online} />
            <span className="min-w-0">
              <span className="flex items-center gap-1 text-sm font-semibold"><span className="max-w-24 truncate">{p.name}</span>{p.uid === pub.drawer && <Pencil size={13} />}</span>
              <span className="text-sm tabular-nums">{p.score}{p.gained > 0 && pub.phase === 'reveal' && <b> +{p.gained}</b>}</span>
            </span>
          </motion.li>
        ))}
      </ol>

      <div className="relative order-1 flex flex-col gap-2 lg:order-2">
        <div className="flex min-h-14 items-center gap-3 rounded-2xl bg-panel px-3 py-1.5">
          <Timer deadline={pub.deadline} total={pub.total} alarm={pub.phase === 'drawing'} />
          <div className="min-w-0 flex-1 text-center">
            <p className="text-xs text-mist">
              {pub.phase === 'drawing' ? (drawing ? 'Bạn đang vẽ' : `${drawerName} đang vẽ`) : `Vòng ${pub.round}/${pub.rounds}`}
            </p>
            <p className="flex flex-wrap justify-center gap-x-1 text-xl font-extrabold sm:text-2xl" aria-label={text.join('')}>
              {text.map((c, i) => <span key={i} className={c === ' ' ? 'w-3' : 'min-w-[0.7em] border-b-3 border-cream/70 text-center leading-tight'}>{c === '_' ? '\u00a0' : c}</span>)}
            </p>
          </div>
          <span className="text-sm whitespace-nowrap text-mist">{pub.round}/{pub.rounds}</span>
        </div>

        <div className="relative">
          <Canvas roomId={roomId} canDraw={drawing && pub.phase === 'drawing'} />
          <AnimatePresence>
            {pub.phase !== 'drawing' && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 grid place-items-center overflow-y-auto rounded-2xl bg-ink/90 p-4 text-center">
                {pub.phase === 'choosing' && (drawing ? (
                  <div className="space-y-4">
                    <p className="text-lg font-semibold">Chọn từ để vẽ</p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {priv?.choices.map((w, i) => <Button key={w} tone="mai" size="lg" onClick={() => send({ type: 'choose', index: i })}>{w}</Button>)}
                    </div>
                  </div>
                ) : <p className="text-lg font-semibold">{drawerName} đang chọn từ...</p>)}
                {pub.phase === 'reveal' && (
                  <div>
                    <p className="text-mist">Đáp án là</p>
                    <p className="font-display text-3xl text-mai sm:text-5xl">{pub.word || 'bỏ lượt'}</p>
                    <p className="mt-3">{pub.solved.length ? `${pub.solved.length} người đoán đúng` : 'Không ai đoán ra'}</p>
                  </div>
                )}
                {pub.phase === 'over' && (
                  <div className="space-y-3">
                    <Trophy className="mx-auto text-mai" size={48} />
                    <p className="font-display text-2xl">{ranked[0]?.name} vô địch!</p>
                    <p className="text-mist">{ranked.slice(0, 3).map((p, i) => `${i + 1}. ${p.name} ${p.score}`).join('   ')}</p>
                    {isHost ? <Button onClick={() => send({ type: 'again' })}>Chơi ván mới</Button> : <p className="text-mist">Chờ chủ phòng mở ván mới</p>}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {isHost && pub.phase === 'drawing' && !drawing && (
          <button type="button" onClick={() => send({ type: 'skip' })} className="min-h-10 self-center px-3 text-sm text-mist underline">Bỏ qua lượt này</button>
        )}
      </div>

      <ChatBox
        messages={messages}
        me={me}
        onSend={(t) => send({ type: 'guess', text: t })}
        label="Đoán từ"
        placeholder={pub.phase !== 'drawing' ? 'Trò chuyện...' : drawing || solved ? 'Nhắn với người đã đoán đúng' : 'Gõ đáp án...'}
        className="order-3 h-60 lg:h-[calc(100dvh-6rem)]"
      />
    </div>
  )
}
