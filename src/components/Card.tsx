import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { SUIT_NAMES, SUIT_SYMBOLS, isRed, rankLabel, rankOf, suitOf, type Card as CardId } from '../core/cardEngine'

const WIDTHS = { xxs: 21, xs: 30, sm: 42, md: 56, lg: 70 }
export type CardSize = keyof typeof WIDTHS

interface Props {
  /** null hoặc bỏ trống: lá úp */
  card?: CardId | null
  size?: CardSize
  selected?: boolean
  dim?: boolean
  highlight?: boolean
  onClick?: () => void
  /** Thứ tự chia, tạo hiệu ứng lần lượt */
  index?: number
}

/** Lá bài: bay vào khi được chia, lật 3D khi chuyển từ úp sang ngửa. */
export function Card({ card, size = 'md', selected, dim, highlight, onClick, index = 0 }: Props) {
  const w = WIDTHS[size]
  const faceUp = card !== null && card !== undefined
  const label = faceUp ? `${rankLabel(rankOf(card))} ${SUIT_NAMES[suitOf(card)]}` : 'Lá bài úp'
  const face = (
    <motion.span
      className="relative block size-full"
      style={{ transformStyle: 'preserve-3d' }}
      initial={false}
      animate={{ rotateY: faceUp ? 0 : 180 }}
      transition={{ duration: 0.35 }}
    >
      <span
        className={`absolute inset-0 flex flex-col justify-between rounded-[14%] bg-cream p-[7%] leading-none font-extrabold shadow-[0_1px_3px_rgb(0_0_0/0.5)] backface-hidden ${
          faceUp && isRed(card) ? 'text-[#d42a17]' : 'text-[#14262a]'
        }`}
      >
        {faceUp && size === 'xxs' && (
          <span className="flex h-full flex-col items-center justify-center tracking-tighter" style={{ fontSize: w * 0.62 }}>
            {rankLabel(rankOf(card))}
            <span style={{ fontSize: w * 0.52 }}>{SUIT_SYMBOLS[suitOf(card)]}</span>
          </span>
        )}
        {faceUp && size !== 'xxs' && (
          <>
            <span className="flex flex-col items-start" style={{ fontSize: w * 0.36 }}>
              <span className="tracking-tighter">{rankLabel(rankOf(card))}</span>
              <span style={{ fontSize: w * 0.3 }}>{SUIT_SYMBOLS[suitOf(card)]}</span>
            </span>
            <span className="self-end" style={{ fontSize: w * 0.58 }}>{SUIT_SYMBOLS[suitOf(card)]}</span>
          </>
        )}
      </span>
      <span
        className="absolute inset-0 rounded-[14%] border-[3px] border-cream bg-chili shadow-[0_1px_3px_rgb(0_0_0/0.5)] backface-hidden"
        style={{
          transform: 'rotateY(180deg)',
          backgroundImage: 'repeating-conic-gradient(#e0452a 0 25%, #ff5a3c 0 50%)',
          backgroundSize: '10px 10px',
        }}
      />
    </motion.span>
  )
  const shared = {
    initial: { opacity: 0, y: -50, scale: 0.7 },
    animate: { opacity: dim ? 0.45 : 1, y: selected ? -w * 0.28 : 0, scale: 1 },
    transition: { type: 'spring' as const, stiffness: 420, damping: 30, delay: Math.min(index * 0.03, 0.5) },
    className: `block shrink-0 rounded-[14%] ${selected ? 'ring-3 ring-mai' : highlight ? 'ring-3 ring-jade' : ''}`,
    style: { width: w, height: w * 1.42, perspective: 500, borderRadius: w * 0.14 },
    'aria-label': label,
  }
  return onClick ? (
    <motion.button type="button" {...shared} aria-pressed={selected} onClick={onClick}>{face}</motion.button>
  ) : (
    <motion.span role="img" {...shared}>{face}</motion.span>
  )
}

/** Bài úp xếp thành vòng tròn quanh avatar, mỗi lá còn lại là một lá úp. */
export function CardRing({ count, children }: { count: number; children: ReactNode }) {
  return (
    <div className="relative grid size-24 place-items-center" role="img" aria-label={`Còn ${count} lá`}>
      <AnimatePresence>
        {Array.from({ length: count }, (_, i) => (
          <motion.span
            key={i}
            aria-hidden
            className="absolute top-1/2 left-1/2 -mt-[11px] -ml-[8px] h-[22px] w-[16px] rounded-[3px] border-2 border-cream bg-chili shadow-[0_1px_2px_rgb(0_0_0/0.5)]"
            initial={{ opacity: 0, rotate: (360 * i) / count, y: 0 }}
            animate={{ opacity: 1, rotate: (360 * i) / count, y: -37 }}
            exit={{ opacity: 0, scale: 0.4 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
            // Xoay trước rồi mới đẩy ra xa tâm
            transformTemplate={({ rotate, y, scale }) => `rotate(${rotate}) translateY(${y}) scale(${scale ?? 1})`}
          />
        ))}
      </AnimatePresence>
      {children}
    </div>
  )
}

/** Dãy bài chồng mép, tự co lại cho vừa bề ngang màn hình. */
export function Hand({
  cards, selected, onToggle, size = 'lg', isHighlighted,
}: {
  cards: (CardId | null)[]
  selected?: CardId[]
  onToggle?: (card: CardId) => void
  size?: CardSize
  isHighlighted?: (card: CardId) => boolean
}) {
  const w = WIDTHS[size]
  return (
    <div className="flex w-full justify-center pt-5">
      {cards.map((c, i) => (
        <div
          key={c ?? `down-${i}`}
          className="min-w-0"
          style={{ flex: i === cards.length - 1 ? `0 0 ${w}px` : `0 1 ${cards.length > 7 ? w * 0.72 : w + 6}px` }}
        >
          <Card
            card={c}
            size={size}
            index={i}
            selected={c !== null && selected?.includes(c)}
            highlight={c !== null && isHighlighted?.(c)}
            onClick={onToggle && c !== null ? () => onToggle(c) : undefined}
          />
        </div>
      ))}
    </div>
  )
}
