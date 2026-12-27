import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { LogIn, Plus, Users, Volume2, VolumeX } from 'lucide-react'
import { GAMES, type GameId } from '../games/registry'
import { createRoom, roomExists } from '../services/room'
import { cleanRoomId, isRoomId, ROOM_ID_LENGTH } from '../lib/roomId'
import { isFirebaseConfigured } from '../lib/firebase'
import { isMuted, setMuted } from '../lib/audio'
import { useProfile } from '../stores/profileStore'
import { Avatar, Button, Modal, MuteButton } from '../components/ui'
import { ProfileForm } from '../components/ProfileForm'
import { Logo } from '../components/Logo'
import { SetupBanner } from './SetupNotice'

type Dialog = 'profile' | 'create' | 'join' | null
type Pending = { kind: 'create'; gameId: string } | { kind: 'join'; code: string } | null

export default function Home() {
  const navigate = useNavigate()
  const profile = useProfile()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [pending, setPending] = useState<Pending>(null)
  const [gameId, setGameId] = useState<GameId>(GAMES[0].id as GameId)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [muted, setMutedState] = useState(isMuted())

  async function run(task: Exclude<Pending, null>) {
    if (!useProfile.getState().name) {
      setPending(task)
      setDialog('profile')
      return
    }
    setPending(null)
    setError('')
    setDialog(task.kind)
    if (!isFirebaseConfigured) {
      setError('Chưa kết nối Firebase nên chưa tạo hoặc vào phòng được.')
      return
    }
    setBusy(true)
    try {
      if (task.kind === 'create') navigate(`/room/${await createRoom(task.gameId, useProfile.getState())}`)
      else if (await roomExists(task.code)) navigate(`/room/${task.code}`)
      else setError(`Không tìm thấy phòng ${task.code}. Kiểm tra lại mã với bạn của bạn.`)
    } catch (e) {
      console.error(e)
      setError('Không kết nối được máy chủ. Kiểm tra mạng hoặc cấu hình Firebase rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  const open = (d: Dialog) => {
    setError('')
    setDialog(d)
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-8">
      <header className="flex items-center justify-between gap-3 py-5">
        <Logo />
        <div className="flex gap-2">
          <MuteButton
            muted={muted}
            onToggle={() => {
              setMuted(!muted)
              setMutedState(!muted)
            }}
            icon={muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          />
          <button type="button" onClick={() => open('profile')} className="flex min-h-11 items-center gap-2 rounded-xl bg-panel py-1 pr-4 pl-2 font-semibold hover:bg-raised">
            <Avatar avatar={profile.avatar} size={32} />
            <span className="max-w-28 truncate">{profile.name || 'Đặt tên'}</span>
          </button>
        </div>
      </header>

      {!isFirebaseConfigured && <SetupBanner />}

      <main>
        <section className="grid items-center gap-8 py-10 sm:py-16 lg:grid-cols-[1.15fr_1fr]">
          <div>
            <h1 className="font-display text-4xl leading-[1.15] sm:text-6xl sm:leading-[1.12]">
              Gửi mã phòng, <span className="text-mai">vào chơi luôn</span>
            </h1>
            <p className="mt-5 max-w-md text-lg text-mist">
              Sáu trò chơi cho hội bạn, chạy ngay trên trình duyệt. Không cần tài khoản, không cần cài đặt.
            </p>
          </div>
          <div className="space-y-4 rounded-3xl bg-panel p-5 sm:p-7">
            <Button size="lg" className="w-full" onClick={() => open('create')}><Plus /> Tạo phòng mới</Button>
            <div className="flex items-center gap-3 text-sm text-mist"><span className="h-px flex-1 bg-line" />hoặc<span className="h-px flex-1 bg-line" /></div>
            <Button size="lg" tone="quiet" className="w-full" onClick={() => open('join')}><LogIn size={20} /> Vào phòng bằng mã</Button>
          </div>
        </section>

        <section aria-labelledby="deckhub">
          <h2 id="deckhub" className="mb-5 font-display text-2xl">DeckHub</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {GAMES.map((g, i) => (
              <motion.button
                key={g.id}
                type="button"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                whileHover={{ y: -4 }}
                onClick={() => {
                  setGameId(g.id as GameId)
                  open('create')
                }}
                style={{ background: g.color }}
                className="relative flex min-h-48 flex-col justify-between overflow-hidden rounded-3xl p-4 text-left text-ink sm:min-h-56 sm:p-6"
              >
                <g.icon aria-hidden strokeWidth={1.6} className="absolute -right-5 -bottom-5 size-28 opacity-20 sm:size-40" />
                <span className="flex items-center gap-1.5 text-sm font-semibold"><Users size={16} /> {g.minPlayers} đến {g.maxPlayers}</span>
                <span className="relative">
                  <span className="block font-display text-lg leading-tight sm:text-2xl">{g.name}</span>
                  <span className="mt-1.5 block text-sm font-semibold">{g.tagline}</span>
                </span>
              </motion.button>
            ))}
          </div>
        </section>
      </main>

      <Modal open={dialog === 'profile'} onClose={() => setDialog(null)} title="Bạn là ai?">
        <ProfileForm
          submitLabel={pending ? 'Tiếp tục' : 'Lưu'}
          onDone={() => {
            if (pending) void run(pending)
            else setDialog(null)
          }}
        />
      </Modal>

      <Modal open={dialog === 'create'} onClose={() => setDialog(null)} title="Chọn trò chơi">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Trò chơi">
          {GAMES.map((g) => (
            <button
              key={g.id}
              type="button"
              role="radio"
              aria-checked={g.id === gameId}
              onClick={() => setGameId(g.id as GameId)}
              style={g.id === gameId ? { background: g.color, color: 'var(--color-ink)' } : undefined}
              className="flex min-h-24 flex-col items-start justify-between rounded-2xl bg-raised p-3 text-left transition hover:brightness-110"
            >
              <g.icon size={24} />
              <span>
                <span className="block font-extrabold">{g.name}</span>
                <span className="text-xs">{g.minPlayers} đến {g.maxPlayers} người</span>
              </span>
            </button>
          ))}
        </div>
        {error && <p role="alert" className="mt-4 font-semibold text-chili">{error}</p>}
        <Button size="lg" className="mt-5 w-full" disabled={busy} onClick={() => run({ kind: 'create', gameId })}>
          {busy ? 'Đang tạo phòng...' : 'Tạo phòng'}
        </Button>
      </Modal>

      <Modal open={dialog === 'join'} onClose={() => setDialog(null)} title="Nhập mã phòng">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (isRoomId(code)) void run({ kind: 'join', code })
          }}
        >
          <input
            autoFocus
            value={code}
            onChange={(e) => {
              setCode(cleanRoomId(e.target.value))
              setError('')
            }}
            aria-label="Mã phòng 6 ký tự"
            placeholder="A7K9P2"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className="min-h-20 w-full rounded-2xl bg-ink text-center font-display text-4xl tracking-[0.2em] uppercase placeholder:text-line sm:text-5xl"
          />
          <p className="mt-2 text-center text-sm text-mist">{code.length}/{ROOM_ID_LENGTH} ký tự</p>
          {error && <p role="alert" className="mt-3 text-center font-semibold text-chili">{error}</p>}
          <Button type="submit" size="lg" className="mt-4 w-full" disabled={!isRoomId(code) || busy}>
            {busy ? 'Đang tìm phòng...' : 'Vào phòng'}
          </Button>
        </form>
      </Modal>
    </div>
  )
}
