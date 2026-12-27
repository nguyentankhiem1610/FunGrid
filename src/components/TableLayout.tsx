import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { WifiOff } from 'lucide-react'
import { Avatar } from './ui'
import { Timer } from './Timer'

export interface Seat {
  uid: string
  name: string
  avatar: string
  online?: boolean
  active?: boolean
  dim?: boolean
  /** Dòng phụ: số chip, số lá... */
  detail?: ReactNode
  badge?: ReactNode
  below?: ReactNode
}

export function SeatView({ seat, deadline, total = 25, me }: { seat: Seat; deadline?: number | null; total?: number; me?: boolean }) {
  return (
    <div className="flex min-w-20 flex-col items-center gap-1 text-center">
      <div className="relative">
        <Avatar avatar={seat.avatar} size={48} dim={seat.dim || seat.online === false} ring={seat.active ? 'var(--color-mai)' : undefined} />
        {seat.active && deadline ? (
          <span className="absolute -top-3 -right-6"><Timer deadline={deadline} total={total} size={34} alarm={me} /></span>
        ) : null}
        {seat.online === false && (
          <span title="Mất kết nối" className="absolute -bottom-1 -left-1 grid size-6 place-items-center rounded-full bg-chili text-ink"><WifiOff size={13} /></span>
        )}
      </div>
      <span className="max-w-28 truncate text-sm font-semibold">{seat.name}</span>
      {seat.detail !== undefined && <span className="text-xs text-mist">{seat.detail}</span>}
      {seat.badge && (
        <motion.span initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="rounded-md bg-mai px-1.5 py-0.5 text-xs font-extrabold text-ink">
          {seat.badge}
        </motion.span>
      )}
      {seat.below}
    </div>
  )
}

/** Bàn chơi: đối thủ xếp vòng cung phía trên, bài chung ở giữa, khu vực của mình phía dưới. */
export function TableLayout({
  seats, deadline, total, center, children, pinned = true,
}: {
  seats: Seat[]
  deadline?: number | null
  total?: number
  center: ReactNode
  children?: ReactNode
  /** Ghim khu vực của mình ở đáy màn hình điện thoại; tắt khi hiện kết quả để không che bảng điểm */
  pinned?: boolean
}) {
  const mid = (seats.length - 1) / 2
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="relative flex flex-1 flex-col rounded-[2.5rem] border-[6px] border-[#7a4a26] bg-[#14655a] px-2 py-4 shadow-[inset_0_0_60px_rgb(0_0_0/0.35)] sm:rounded-[5rem] sm:px-10">
        <div className="flex flex-wrap items-start justify-center gap-x-4 gap-y-3 sm:justify-evenly">
          {seats.map((s, i) => (
            <div key={s.uid} className="sm:mt-(--arc)" style={{ '--arc': `${mid ? Math.abs((i - mid) / mid) * 34 : 0}px` } as React.CSSProperties}>
              <SeatView seat={s} deadline={deadline} total={total} />
            </div>
          ))}
        </div>
        <div className="flex min-h-36 flex-1 flex-col items-center justify-center gap-3 py-3">{center}</div>
      </div>
      <div className={pinned ? 'sticky bottom-0 z-10 -mx-2 bg-table/95 px-2 pb-2 empty:hidden sm:static sm:mx-0 sm:bg-transparent sm:p-0' : ''}>{children}</div>
    </div>
  )
}

/** Nối danh sách người chơi sao cho người ngồi sau mình đứng đầu, mình bị tách ra. */
export function othersFrom<T extends { uid: string }>(players: T[], me: string): T[] {
  const i = players.findIndex((p) => p.uid === me)
  return i < 0 ? players : [...players.slice(i + 1), ...players.slice(0, i)]
}
