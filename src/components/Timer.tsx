import { useEffect, useState } from 'react'
import { serverNow } from '../lib/firebase'
import { sfx } from '../lib/audio'

/** Số giây còn lại tới mốc thời gian máy chủ, cập nhật đều. */
export function useCountdown(deadline: number | null | undefined): number {
  const [, force] = useState(0)
  useEffect(() => {
    if (!deadline) return
    const id = setInterval(() => force((n) => n + 1), 200)
    return () => clearInterval(id)
  }, [deadline])
  return deadline ? Math.max(0, (deadline - serverNow()) / 1000) : 0
}

/** Đồng hồ đếm ngược. `alarm` phát tiếng tích tắc trong 5 giây cuối. */
export function Timer({ deadline, total, alarm = false, size = 48 }: { deadline: number | null | undefined; total: number; alarm?: boolean; size?: number }) {
  const left = useCountdown(deadline)
  const seconds = Math.ceil(left)
  const urgent = seconds <= 5
  useEffect(() => {
    if (alarm && deadline && seconds > 0 && seconds <= 5) sfx.tick()
  }, [alarm, deadline, seconds])
  if (!deadline) return null
  const r = 20
  const length = 2 * Math.PI * r
  return (
    <span role="timer" aria-label={`Còn ${seconds} giây`} className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90">
        <circle cx="24" cy="24" r={r} fill="var(--color-ink)" stroke="var(--color-line)" strokeWidth="5" />
        <circle
          cx="24" cy="24" r={r} fill="none" strokeWidth="5" strokeLinecap="round"
          stroke={urgent ? 'var(--color-chili)' : 'var(--color-mai)'}
          strokeDasharray={length}
          strokeDashoffset={length * (1 - Math.min(1, left / total))}
        />
      </svg>
      <span className={`relative font-extrabold tabular-nums ${urgent ? 'text-chili' : ''}`} style={{ fontSize: size * 0.32 }}>{seconds}</span>
    </span>
  )
}
