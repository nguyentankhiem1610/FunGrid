import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** 12 con giáp cộng vài vị khách */
export const AVATARS = ['🐭', '🐃', '🐯', '🐱', '🐲', '🐍', '🐴', '🐐', '🐵', '🐔', '🐶', '🐷', '🦊', '🐸', '🐼', '👻']

interface ProfileState {
  name: string
  avatar: string
  setProfile(p: { name: string; avatar: string }): void
}

export const useProfile = create<ProfileState>()(
  persist(
    (set) => ({
      name: '',
      avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)],
      setProfile: (p) => set(p),
    }),
    { name: 'fungrid:profile' },
  ),
)
