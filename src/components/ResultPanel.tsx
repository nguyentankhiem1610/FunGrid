import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Button } from './ui'

/** Bảng tổng kết cuối ván cho các trò bài. */
export function ResultPanel({
  title, rows, isHost, onNext, nextLabel = 'Chia ván mới', canNext = true,
}: {
  title: string
  rows: { uid: string; name: string; note?: ReactNode; gained: number; total: number }[]
  isHost: boolean
  onNext(): void
  nextLabel?: string
  canNext?: boolean
}) {
  return (
    <motion.section
      aria-label="Kết quả"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto w-full max-w-lg rounded-3xl bg-ink/90 p-4 sm:p-5"
    >
      <h2 className="mb-3 text-center font-display text-lg text-mai sm:text-xl">{title}</h2>
      <div className="scroll-thin max-h-60 overflow-y-auto pr-1">
      <table className="w-full text-sm sm:text-base">
        <tbody>
          {rows.map((r) => (
            <tr key={r.uid} className="border-t border-line/60">
              <th scope="row" className="max-w-28 truncate py-2 pr-2 text-left font-semibold">{r.name}</th>
              <td className="py-2 pr-2 text-mist">{r.note}</td>
              <td className={`py-2 pr-3 text-right font-extrabold tabular-nums ${r.gained > 0 ? 'text-jade' : r.gained < 0 ? 'text-chili' : 'text-mist'}`}>{r.gained > 0 ? '+' : ''}{r.gained}</td>
              <td className="py-2 text-right tabular-nums">{r.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <div className="mt-4 text-center">
        {isHost ? <Button onClick={onNext} disabled={!canNext}>{nextLabel}</Button> : <p className="text-sm text-mist">Chờ chủ phòng chia ván mới</p>}
      </div>
    </motion.section>
  )
}
