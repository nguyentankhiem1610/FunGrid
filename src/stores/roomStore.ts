import { create } from 'zustand'
import type { ChatMessage, RoomData } from '../core/types'

export type RoomPhase = 'connecting' | 'ready' | 'missing' | 'full' | 'kicked' | 'error'

interface RoomState {
  phase: RoomPhase
  error: string
  uid: string
  connected: boolean
  room: RoomData | null
  chat: ChatMessage[]
  pub: any
  priv: any
  set(patch: Partial<RoomState>): void
  reset(): void
}

const empty = {
  phase: 'connecting' as RoomPhase,
  error: '',
  uid: '',
  connected: true,
  room: null,
  chat: [] as ChatMessage[],
  pub: null,
  priv: null,
}

export const useRoomStore = create<RoomState>((set) => ({
  ...empty,
  set: (patch) => set(patch),
  reset: () => set(empty),
}))
