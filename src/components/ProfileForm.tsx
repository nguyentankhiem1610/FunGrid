import { useState } from 'react'
import { AVATARS, useProfile } from '../stores/profileStore'
import { Avatar, Button } from './ui'

/** Nhập tên và chọn avatar, không cần đăng ký. */
export function ProfileForm({ submitLabel, onDone }: { submitLabel: string; onDone(): void }) {
  const profile = useProfile()
  const [name, setName] = useState(profile.name)
  const [avatar, setAvatar] = useState(profile.avatar)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        profile.setProfile({ name: name.trim(), avatar })
        onDone()
      }}
      className="space-y-5"
    >
      <div className="flex items-center gap-4">
        <Avatar avatar={avatar} size={72} />
        <label className="min-w-0 flex-1">
          <span className="mb-1 block text-sm font-semibold text-mist">Tên hiển thị</span>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={20}
            placeholder="Ví dụ: Tí Quậy"
            className="min-h-12 w-full rounded-xl bg-ink px-4 text-lg font-semibold placeholder:font-normal placeholder:text-mist/60"
          />
        </label>
      </div>
      <div className="grid grid-cols-8 gap-1.5 sm:gap-2" role="radiogroup" aria-label="Chọn avatar">
        {AVATARS.map((a) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={a === avatar}
            aria-label={`Avatar ${a}`}
            onClick={() => setAvatar(a)}
            className={`grid aspect-square place-items-center rounded-xl text-2xl transition ${a === avatar ? 'bg-mai' : 'bg-raised hover:bg-line'}`}
          >
            {a}
          </button>
        ))}
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={!name.trim()}>{submitLabel}</Button>
    </form>
  )
}
