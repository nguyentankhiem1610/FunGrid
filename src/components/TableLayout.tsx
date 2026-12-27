import { useEffect, useRef, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { WifiOff } from 'lucide-react'
import { Avatar } from './ui'
import { CardRing } from './Card'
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
  /** Số lá úp còn lại, hiện thành vòng tròn quanh avatar */
  cardBacks?: number
}

export function SeatView({ seat, deadline, total = 25, me, compact }: { seat: Seat; deadline?: number | null; total?: number; me?: boolean; compact?: boolean }) {
  const face = (
      <div className="relative">
        <Avatar avatar={seat.avatar} size={compact ? 36 : 48} dim={seat.dim || seat.online === false} ring={seat.active ? 'var(--color-mai)' : undefined} />
        {seat.active && deadline ? (
          <span className="absolute -top-3 -right-6"><Timer deadline={deadline} total={total} size={34} alarm={me} /></span>
        ) : null}
        {seat.online === false && (
          <span title="Mất kết nối" className="absolute -bottom-1 -left-1 grid size-6 place-items-center rounded-full bg-chili text-ink"><WifiOff size={13} /></span>
        )}
      </div>
  )
  return (
    <div className={`flex flex-col items-center gap-1 text-center ${compact ? 'min-w-16' : 'min-w-20'}`}>
      {seat.cardBacks === undefined ? face : <CardRing count={seat.cardBacks}>{face}</CardRing>}
      <span className={`truncate font-semibold ${compact ? 'max-w-[4.5rem] text-xs' : 'max-w-28 text-sm'}`}>{seat.name}</span>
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
  // Bàn đông thì thu nhỏ từng ghế và xếp nhiều hàng, bỏ vòng cung
  const compact = seats.length > 7
  // Điện thoại: từ 4 đối thủ trở lên thì gom thành một hàng vuốt ngang để bài chung luôn nằm trên màn hình
  const swipe = seats.length > 3
  const row = useRef<HTMLDivElement>(null)
  const active = seats.findIndex((s) => s.active)
  useEffect(() => {
    const box = row.current
    const seat = box?.children[active] as HTMLElement | undefined
    if (box && seat) box.scrollTo({ left: seat.offsetLeft - (box.clientWidth - seat.offsetWidth) / 2, behavior: 'smooth' })
  }, [active])
  const mid = compact ? 0 : (seats.length - 1) / 2
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="relative flex flex-1 flex-col rounded-[2.5rem] border-[6px] border-[#7a4a26] bg-[#14655a] px-2 py-4 shadow-[inset_0_0_60px_rgb(0_0_0/0.35)] sm:rounded-[5rem] sm:px-10">
        <div
          ref={row}
          className={`relative flex items-start gap-y-3 sm:flex-wrap sm:justify-center ${
            swipe ? 'scroll-thin overflow-x-auto px-1 pt-3 pb-2 max-sm:-mx-2 sm:overflow-visible sm:p-0' : 'justify-center'
          } ${compact ? 'gap-x-2 sm:mx-auto sm:max-w-2xl sm:gap-x-5' : 'gap-x-2 sm:justify-evenly sm:gap-x-4'}`}
        >
          {seats.map((s, i) => (
            <div key={s.uid} className="shrink-0 sm:mt-(--arc)" style={{ '--arc': `${mid ? Math.abs((i - mid) / mid) * 34 : 0}px` } as React.CSSProperties}>
              <SeatView seat={s} deadline={deadline} total={total} compact={compact} />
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
