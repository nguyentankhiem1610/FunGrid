import { useCallback, useEffect, useRef, useState } from 'react'
import { onChildAdded, onChildRemoved, push, ref, remove, update } from 'firebase/database'
import { Eraser, Trash2, Undo2 } from 'lucide-react'
import { db } from '../../lib/firebase'

/** Tọa độ được lưu theo khung ảo 1000 x 750 để mọi cỡ màn hình vẽ giống nhau. */
const W = 1000
const H = 750
const COLORS = ['#14262a', '#ffffff', '#8b8f94', '#d42a17', '#ff8a1f', '#ffc533', '#2f9e4f', '#1fb6c9', '#2558c9', '#7b45c4', '#ff7fae', '#8a5426']
const SIZES = [6, 14, 30, 60]
const FLUSH_MS = 45

interface Segment { s: string; c: string; w: number; p: string }

function paint(g: CanvasRenderingContext2D, seg: Segment) {
  const n = seg.p.split(',').map(Number)
  g.strokeStyle = g.fillStyle = seg.c
  g.lineWidth = seg.w
  g.lineCap = g.lineJoin = 'round'
  g.beginPath()
  if (n.length === 2) {
    g.arc(n[0], n[1], seg.w / 2, 0, Math.PI * 2)
    g.fill()
    return
  }
  g.moveTo(n[0], n[1])
  for (let i = 2; i < n.length; i += 2) g.lineTo(n[i], n[i + 1])
  g.stroke()
}

export function Canvas({ roomId, canDraw }: { roomId: string; canDraw: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const segments = useRef(new Map<string, Segment>())
  const stroke = useRef<{ id: string; points: number[]; sent: number } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [color, setColor] = useState(COLORS[0])
  const [size, setSize] = useState(SIZES[1])

  const redraw = useCallback(() => {
    const g = canvas.current?.getContext('2d')
    if (!g) return
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, W, H)
    segments.current.forEach((seg) => paint(g, seg))
  }, [])

  useEffect(() => {
    segments.current.clear()
    redraw()
    const base = ref(db(), `strokes/${roomId}`)
    let queued = 0
    const offAdd = onChildAdded(base, (s) => {
      const seg = s.val() as Segment
      segments.current.set(s.key!, seg)
      const g = canvas.current?.getContext('2d')
      if (g) paint(g, seg)
    })
    const offRemove = onChildRemoved(base, (s) => {
      segments.current.delete(s.key!)
      // Xóa cả bảng sinh ra nhiều sự kiện, gộp lại vẽ một lần
      cancelAnimationFrame(queued)
      queued = requestAnimationFrame(redraw)
    })
    return () => {
      offAdd()
      offRemove()
      cancelAnimationFrame(queued)
    }
  }, [roomId, redraw])

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = undefined
    const cur = stroke.current
    if (!cur || cur.sent >= cur.points.length) return
    // Lặp lại điểm cuối của đoạn trước để nét liền nhau
    const from = Math.max(0, cur.sent - 2)
    const seg: Segment = { s: cur.id, c: color, w: size, p: cur.points.slice(from).join(',') }
    cur.sent = cur.points.length
    push(ref(db(), `strokes/${roomId}`), seg).catch(() => {})
  }, [color, size, roomId])

  const addPoint = (e: React.PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect()
    const x = Math.round(((e.clientX - box.left) / box.width) * W)
    const y = Math.round(((e.clientY - box.top) / box.height) * H)
    const p = stroke.current!.points
    if (p.at(-2) === x && p.at(-1) === y) return
    p.push(x, y)
    if (p.length - stroke.current!.sent > 300) flush()
    else timer.current ??= setTimeout(flush, FLUSH_MS)
  }

  const undo = () => {
    const last = [...segments.current.values()].at(-1)?.s
    if (!last) return
    const patch: Record<string, null> = {}
    segments.current.forEach((seg, key) => {
      if (seg.s === last) patch[key] = null
    })
    void update(ref(db(), `strokes/${roomId}`), patch)
  }

  const end = () => {
    flush()
    stroke.current = null
  }
  // Hết giờ khi đang giữ chuột: bỏ nét dở
  useEffect(() => {
    if (!canDraw) stroke.current = null
  }, [canDraw])

  return (
    <div className="flex flex-col gap-2">
      <canvas
        ref={canvas}
        width={W}
        height={H}
        aria-label={canDraw ? 'Bảng vẽ của bạn' : 'Bảng vẽ'}
        className={`mx-auto aspect-[4/3] max-h-[58dvh] max-w-full rounded-2xl bg-white ${canDraw ? 'cursor-crosshair touch-none' : ''}`}
        onPointerDown={(e) => {
          if (!canDraw || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          stroke.current = { id: crypto.randomUUID().slice(0, 8), points: [], sent: 0 }
          addPoint(e)
        }}
        onPointerMove={(e) => {
          if (stroke.current && canDraw) addPoint(e)
        }}
        onPointerUp={end}
        onPointerCancel={end}
      />
      {canDraw && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl bg-panel p-2">
          <div className="grid grid-cols-6 gap-1 sm:grid-cols-12" role="radiogroup" aria-label="Màu bút">
            {COLORS.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={c === color} aria-label={`Màu ${c}`} onClick={() => setColor(c)}
                className={`size-9 rounded-lg ${c === color ? 'ring-3 ring-mai' : 'ring-1 ring-line'}`} style={{ background: c }} />
            ))}
          </div>
          <div className="flex gap-1" role="radiogroup" aria-label="Cỡ bút">
            {SIZES.map((s, i) => (
              <button key={s} type="button" role="radio" aria-checked={s === size} aria-label={`Cỡ ${i + 1}`} onClick={() => setSize(s)}
                className={`grid size-10 place-items-center rounded-lg ${s === size ? 'bg-mai text-ink' : 'bg-raised'}`}>
                <span className="rounded-full bg-current" style={{ width: 5 + i * 6, height: 5 + i * 6 }} />
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            <button type="button" onClick={() => setColor('#ffffff')} aria-label="Tẩy" aria-pressed={color === '#ffffff'} className={`grid size-10 place-items-center rounded-lg ${color === '#ffffff' ? 'bg-mai text-ink' : 'bg-raised'}`}><Eraser size={18} /></button>
            <button type="button" onClick={undo} aria-label="Hoàn tác nét cuối" className="grid size-10 place-items-center rounded-lg bg-raised"><Undo2 size={18} /></button>
            <button type="button" onClick={() => void remove(ref(db(), `strokes/${roomId}`))} aria-label="Xóa hết bảng" className="grid size-10 place-items-center rounded-lg bg-raised"><Trash2 size={18} /></button>
          </div>
        </div>
      )}
    </div>
  )
}
