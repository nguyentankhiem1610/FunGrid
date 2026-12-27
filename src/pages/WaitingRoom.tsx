import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Copy, Crown, Link2, Play, UserX } from 'lucide-react'
import { useRoomStore } from '../stores/roomStore'
import { kickPlayer, sendChat, setGame, setReady, setSetting, sortedPlayers, startGame } from '../services/room'
import { GAMES } from '../games/registry'
import type { GameDef } from '../core/types'
import { Avatar, Button, RoomCode } from '../components/ui'
import { ChatBox } from '../components/ChatBox'

export default function WaitingRoom({ roomId, def, isHost }: { roomId: string; def: GameDef; isHost: boolean }) {
  const { room, uid, chat } = useRoomStore()
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)
  const [error, setError] = useState('')
  const players = sortedPlayers(room)
  const me = room?.players?.[uid]
  if (!room || !me) return null
  const online = players.filter(([, p]) => p.online)
  const waiting = online.filter(([id, p]) => id !== room.meta.hostId && !p.ready)
  const missing = def.minPlayers - online.length
  const tooMany = online.length - def.maxPlayers

  const copy = async (kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(kind === 'code' ? roomId : `${location.origin}/room/${roomId}`)
      setCopied(kind)
      setTimeout(() => setCopied(null), 1800)
    } catch {
      setError('Trình duyệt không cho sao chép tự động. Hãy đọc mã cho bạn bè.')
    }
  }

  return (
    <main className="grid flex-1 gap-4 py-3 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-6">
        <section className="flex flex-col items-center gap-5 rounded-3xl bg-panel px-3 py-7">
          <p className="text-mist">Gửi mã này cho bạn bè</p>
          <RoomCode code={roomId} />
          <div className="flex flex-wrap justify-center gap-2">
            <Button tone="quiet" onClick={() => copy('code')}>{copied === 'code' ? <Check size={18} /> : <Copy size={18} />}{copied === 'code' ? 'Đã copy' : 'Copy ID phòng'}</Button>
            <Button tone="quiet" onClick={() => copy('link')}>{copied === 'link' ? <Check size={18} /> : <Link2 size={18} />}{copied === 'link' ? 'Đã copy' : 'Copy link mời'}</Button>
          </div>
        </section>

        <section aria-label="Người chơi">
          <h2 className="mb-3 text-lg font-extrabold">Người chơi {online.length}/{def.maxPlayers}</h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <AnimatePresence>
              {players.map(([id, p]) => {
                const host = id === room.meta.hostId
                return (
                  <motion.li
                    key={id}
                    layout
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85 }}
                    className="relative flex items-center gap-3 rounded-2xl bg-panel p-3"
                  >
                    <Avatar avatar={p.avatar} dim={!p.online} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{p.name}{id === uid && ' (bạn)'}</p>
                      <p className={`flex items-center gap-1 text-sm ${!p.online ? 'text-chili' : host ? 'text-mai' : p.ready ? 'text-jade' : 'text-mist'}`}>
                        {!p.online ? 'Mất kết nối' : host ? <><Crown size={14} /> Chủ phòng</> : p.ready ? <><Check size={14} /> Sẵn sàng</> : 'Chưa sẵn sàng'}
                      </p>
                    </div>
                    {isHost && id !== uid && (
                      <button type="button" onClick={() => void kickPlayer(roomId, id)} aria-label={`Mời ${p.name} ra khỏi phòng`} className="absolute top-1 right-1 grid size-9 place-items-center rounded-lg text-mist hover:bg-raised hover:text-chili">
                        <UserX size={16} />
                      </button>
                    )}
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
        </section>

        <section aria-label="Thiết lập" className="space-y-4">
          {isHost && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-mist">Trò chơi</span>
              <select value={def.id} onChange={(e) => void setGame(roomId, e.target.value)} className="min-h-12 w-full rounded-xl bg-panel px-3 font-semibold sm:w-72">
                {GAMES.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.minPlayers} đến {g.maxPlayers} người)</option>)}
              </select>
            </label>
          )}
          {def.settings.map((s) => {
            const value = room.meta.settings?.[s.key] ?? s.default
            return (
              <div key={s.key} role="radiogroup" aria-label={s.label}>
                <p className="mb-1.5 text-sm font-semibold text-mist">{s.label}</p>
                <div className="flex flex-wrap gap-2">
                  {s.options.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      role="radio"
                      aria-checked={o.value === value}
                      disabled={!isHost}
                      onClick={() => void setSetting(roomId, s.key, o.value)}
                      className={`min-h-11 rounded-xl px-4 font-semibold ${o.value === value ? 'bg-mai text-ink' : 'bg-panel text-mist enabled:hover:bg-raised'}`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </section>
      </div>

      <div className="flex flex-col gap-3">
        <div className="sticky bottom-2 z-10 order-last rounded-2xl bg-table/95 p-1 lg:static lg:order-first lg:bg-transparent lg:p-0">
          {isHost ? (
            <>
              <Button
                size="lg"
                className="w-full"
                disabled={missing > 0 || tooMany > 0 || waiting.length > 0}
                onClick={() => {
                  setError('')
                  startGame(roomId, room).catch((e) => setError(e.message))
                }}
              >
                <Play size={20} /> Bắt đầu game
              </Button>
              <p className="mt-2 text-center text-sm text-mist">
                {missing > 0
                  ? `Cần thêm ${missing} người nữa`
                  : tooMany > 0
                    ? `Dư ${tooMany} người so với trò này`
                    : waiting.length
                      ? `Đang chờ ${waiting.map(([, p]) => p.name).join(', ')} sẵn sàng`
                      : 'Mọi người đã sẵn sàng'}
              </p>
            </>
          ) : (
            <Button size="lg" tone={me.ready ? 'quiet' : 'jade'} className="w-full" onClick={() => void setReady(roomId, uid, !me.ready)}>
              <Check size={20} /> {me.ready ? 'Bỏ sẵn sàng' : 'Sẵn sàng'}
            </Button>
          )}
          {error && <p role="alert" className="mt-2 text-center font-semibold text-chili">{error}</p>}
        </div>
        <ChatBox messages={chat} me={uid} onSend={(t) => void sendChat(roomId, uid, me.name, t)} className="h-72 lg:h-auto lg:min-h-80 lg:flex-1" />
      </div>
    </main>
  )
}
