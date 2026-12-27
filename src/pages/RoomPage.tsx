import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { BookOpen, LogOut, Undo2, Volume2, VolumeX } from 'lucide-react'
import { useRoom } from '../hooks/useRoom'
import { useRoomStore } from '../stores/roomStore'
import { useProfile } from '../stores/profileStore'
import { getGame } from '../games/registry'
import { isRoomId } from '../lib/roomId'
import { isMuted, setMuted, sfx } from '../lib/audio'
import { backToLobby, leaveRoom, sendAction } from '../services/room'
import { Button, Modal, MuteButton, RoomCode } from '../components/ui'
import { ProfileForm } from '../components/ProfileForm'
import { Logo } from '../components/Logo'
import WaitingRoom from './WaitingRoom'

export default function RoomPage() {
  const roomId = (useParams().roomId ?? '').toUpperCase()
  const name = useProfile((s) => s.name)
  if (!isRoomId(roomId)) return <Navigate to="/" replace />
  if (!name)
    return (
      <main className="mx-auto max-w-xl px-4 pt-10">
        <Logo />
        <p className="mt-8 mb-3 text-mist">Bạn được mời vào phòng</p>
        <RoomCode code={roomId} />
        <div className="mt-8 rounded-3xl bg-panel p-5 sm:p-7"><ProfileForm submitLabel="Vào phòng" onDone={() => {}} /></div>
      </main>
    )
  return <Room key={roomId} roomId={roomId} />
}

const PROBLEMS: Record<string, [string, string]> = {
  missing: ['Phòng không còn nữa', 'Mã phòng sai hoặc mọi người đã rời đi.'],
  full: ['Phòng đã đầy', 'Nhờ chủ phòng đổi trò chơi có nhiều chỗ hơn, hoặc tạo phòng mới.'],
  kicked: ['Bạn đã bị mời ra khỏi phòng', 'Bạn có thể tạo phòng của riêng mình.'],
  error: ['Không kết nối được', 'Kiểm tra mạng, hoặc cấu hình Firebase: bật đăng nhập ẩn danh và nạp database.rules.json.'],
}

function Room({ roomId }: { roomId: string }) {
  const { isHost } = useRoom(roomId)
  const { phase, error, uid, connected, room, pub, priv } = useRoomStore()
  const navigate = useNavigate()
  const [muted, setMutedState] = useState(isMuted())
  const [showRules, setShowRules] = useState(false)
  const [confirm, setConfirm] = useState<'leave' | 'lobby' | null>(null)

  // Tiếng báo khi có người vào hoặc ra
  const count = Object.values(room?.players ?? {}).filter((p) => p.online).length
  const before = useRef(0)
  useEffect(() => {
    if (before.current && count > before.current) sfx.join()
    else if (before.current && count && count < before.current) sfx.leave()
    before.current = count
  }, [count])

  if (PROBLEMS[phase]) {
    const [title, hint] = PROBLEMS[phase]
    return (
      <main className="mx-auto flex max-w-lg flex-col items-start gap-4 px-4 pt-24">
        <h1 className="font-display text-3xl">{title}</h1>
        <p className="text-mist">{hint}</p>
        {error && <p className="text-sm break-all text-mist/70">{error}</p>}
        <Link to="/" className="rounded-xl bg-chili px-5 py-3 font-extrabold text-ink">Về trang chủ</Link>
      </main>
    )
  }
  const def = room && getGame(room.meta.gameId)
  if (phase !== 'ready' || !room || !def) return <Loading text="Đang vào phòng..." />

  const playing = room.meta.status === 'playing'
  const leave = async () => {
    await leaveRoom(roomId, uid, room).catch(console.error)
    navigate('/')
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-7xl flex-col px-2 pb-3 sm:px-5">
      <header className="flex items-center gap-2 py-2 sm:py-3">
        <button type="button" onClick={() => setConfirm('leave')} aria-label="Rời phòng" className="grid size-11 shrink-0 place-items-center rounded-xl bg-panel hover:bg-raised">
          <LogOut size={19} className="rotate-180" />
        </button>
        <div className="min-w-0 flex-1 pl-1">
          <h1 className="truncate font-display text-base sm:text-xl">{def.name}</h1>
          {playing && <p className="text-xs text-mist">Phòng <b className="tracking-widest text-cream">{roomId}</b></p>}
        </div>
        {playing && isHost && (
          <Button size="sm" tone="quiet" onClick={() => setConfirm('lobby')} aria-label="Kết thúc và về phòng chờ" className="min-h-11">
            <Undo2 size={18} /> <span className="hidden sm:inline">Về phòng chờ</span>
          </Button>
        )}
        <button type="button" onClick={() => setShowRules(true)} aria-label="Luật chơi" className="grid size-11 shrink-0 place-items-center rounded-xl bg-panel hover:bg-raised"><BookOpen size={19} /></button>
        <MuteButton
          muted={muted}
          onToggle={() => {
            setMuted(!muted)
            setMutedState(!muted)
          }}
          icon={muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
        />
      </header>
      {!connected && <p role="status" className="mb-2 rounded-xl bg-mai px-4 py-2 text-center font-semibold text-ink">Mất kết nối, đang thử lại...</p>}

      {!playing ? (
        <WaitingRoom roomId={roomId} def={def} isHost={isHost} />
      ) : pub ? (
        <BoardGuard key={def.id}>
        <Suspense fallback={<Loading text="Đang dọn bàn..." />}>
          <def.Board pub={pub} priv={priv} me={uid} isHost={isHost} players={room.players ?? {}} send={(a) => void sendAction(roomId, uid, a)} />
        </Suspense>
        </BoardGuard>
      ) : (
        <Loading text="Đang dọn bàn..." />
      )}

      <Modal open={showRules} onClose={() => setShowRules(false)} title={`Luật ${def.name}`}>
        <ul className="list-disc space-y-2 pl-5">{def.rules.map((r) => <li key={r}>{r}</li>)}</ul>
      </Modal>
      <Modal open={confirm !== null} onClose={() => setConfirm(null)} title={confirm === 'lobby' ? 'Kết thúc ván chơi?' : 'Rời phòng?'}>
        <p className="text-mist">
          {confirm === 'lobby' ? 'Cả phòng sẽ quay về phòng chờ, điểm và chip của lượt chơi này bị xóa.' : 'Bạn có thể vào lại bằng mã phòng.'}
        </p>
        <div className="mt-5 flex gap-3">
          <Button tone="quiet" className="flex-1" onClick={() => setConfirm(null)}>Ở lại</Button>
          <Button
            className="flex-1"
            onClick={() => {
              setConfirm(null)
              if (confirm === 'lobby') void backToLobby(roomId, room)
              else void leave()
            }}
          >
            {confirm === 'lobby' ? 'Kết thúc' : 'Rời phòng'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}

const Loading = ({ text }: { text: string }) => <p role="status" className="grid min-h-[60dvh] flex-1 place-items-center text-mist">{text}</p>

/** Lỗi hiển thị của một trò không làm sập cả phòng. */
class BoardGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="grid flex-1 place-content-center justify-items-center gap-4 text-center">
        <p>Bàn chơi gặp lỗi hiển thị. Tải lại trang để vào tiếp, chỗ của bạn vẫn được giữ.</p>
        <Button onClick={() => location.reload()}>Tải lại</Button>
      </div>
    )
  }
}
