import { useEffect, useRef, useState } from 'react'
import { SendHorizontal } from 'lucide-react'
import type { ChatMessage } from '../core/types'

const KIND: Record<string, string> = {
  system: 'text-mist italic',
  good: 'rounded-lg bg-jade/20 px-2 py-1 font-semibold text-jade',
  hint: 'rounded-lg bg-mai/15 px-2 py-1 text-mai',
  secret: 'rounded-lg bg-khe/15 px-2 py-1 text-khe',
}

export function ChatBox({
  messages, me, onSend, placeholder = 'Nhắn gì đó...', disabled = false, className = '', label = 'Trò chuyện',
}: {
  messages: ChatMessage[]
  me: string
  onSend(text: string): void
  placeholder?: string
  disabled?: boolean
  className?: string
  label?: string
}) {
  const [text, setText] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const last = messages.at(-1)?.id
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [last])
  return (
    <section aria-label={label} className={`flex min-h-0 flex-col rounded-2xl bg-panel ${className}`}>
      <div ref={list} role="log" className="scroll-thin min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3 text-sm">
        {messages.length === 0 && <p className="text-mist">Chưa có tin nhắn nào.</p>}
        {messages.map((m) => (
          <p key={m.id} className={`break-words ${KIND[m.kind ?? 'chat'] ?? ''}`}>
            {m.name && <b className={m.uid === me ? 'text-mai' : 'text-sky'}>{m.name}: </b>}
            {m.text}
          </p>
        ))}
      </div>
      <form
        className="flex gap-2 p-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim() || disabled) return
          onSend(text.trim())
          setText('')
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          disabled={disabled}
          placeholder={placeholder}
          aria-label={placeholder}
          autoComplete="off"
          className="min-h-11 min-w-0 flex-1 rounded-xl bg-ink px-3 text-base placeholder:text-mist/70 disabled:opacity-50"
        />
        <button type="submit" disabled={disabled} aria-label="Gửi" className="grid size-11 shrink-0 place-items-center rounded-xl bg-raised hover:bg-line disabled:opacity-50">
          <SendHorizontal size={18} />
        </button>
      </form>
    </section>
  )
}
