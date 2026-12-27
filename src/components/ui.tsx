import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'

type Tone = 'primary' | 'mai' | 'jade' | 'quiet' | 'danger'
const TONES: Record<Tone, string> = {
  primary: 'bg-chili text-ink hover:brightness-110',
  mai: 'bg-mai text-ink hover:brightness-110',
  jade: 'bg-jade text-ink hover:brightness-110',
  quiet: 'bg-raised text-cream hover:bg-line',
  danger: 'bg-transparent text-chili ring-2 ring-inset ring-chili/60 hover:bg-chili/15',
}

export function Button({
  tone = 'primary',
  size = 'md',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; size?: 'sm' | 'md' | 'lg' }) {
  const sizes = { sm: 'min-h-10 px-3 text-sm', md: 'min-h-11 px-4', lg: 'min-h-14 px-6 text-lg' }
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-extrabold whitespace-nowrap transition active:translate-y-0.5 disabled:opacity-40 disabled:active:translate-y-0 ${sizes[size]} ${TONES[tone]} ${className}`}
    />
  )
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose(): void; title: string; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current()
    addEventListener('keydown', onKey)
    return () => {
      removeEventListener('keydown', onKey)
      before?.focus()
    }
  }, [open])
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/80 sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            ref={panel}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="scroll-thin max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-panel p-5 outline-none sm:rounded-3xl sm:p-7"
            initial={{ y: 60 }}
            animate={{ y: 0 }}
            exit={{ y: 60 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 className="font-display text-xl sm:text-2xl">{title}</h2>
              <button type="button" onClick={onClose} aria-label="Đóng" className="grid size-11 place-items-center rounded-xl bg-raised hover:bg-line">
                <X size={20} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function Avatar({ avatar, size = 44, dim = false, ring }: { avatar: string; size?: number; dim?: boolean; ring?: string }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-cream leading-none transition ${dim ? 'opacity-40 grayscale' : ''}`}
      style={{ width: size, height: size, fontSize: size * 0.58, boxShadow: ring ? `0 0 0 4px ${ring}` : undefined }}
    >
      {avatar}
    </span>
  )
}

/** Mã phòng hiện như sáu quân cờ lô tô */
export function RoomCode({ code, small = false }: { code: string; small?: boolean }) {
  return (
    <span className="inline-flex gap-1.5 sm:gap-2" aria-label={`Mã phòng ${code.split('').join(' ')}`}>
      {code.split('').map((ch, i) => (
        <motion.span
          key={i}
          aria-hidden
          initial={{ scale: 0, rotate: -60 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ delay: i * 0.06, type: 'spring', stiffness: 380, damping: 18 }}
          className={`grid place-items-center rounded-full bg-cream font-display text-ink ring-inset ${
            small ? 'size-7 text-sm ring-2' : 'size-11 text-xl ring-4 sm:size-16 sm:text-3xl'
          } ${i % 2 ? 'ring-chili' : 'ring-jade'}`}
        >
          {ch}
        </motion.span>
      ))}
    </span>
  )
}

export function MuteButton({ muted, onToggle, icon }: { muted: boolean; onToggle(): void; icon: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={muted}
      aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
      className="grid size-11 place-items-center rounded-xl bg-panel hover:bg-raised"
    >
      {icon}
    </button>
  )
}
