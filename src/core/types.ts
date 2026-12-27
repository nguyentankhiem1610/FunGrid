import type { ComponentType, LazyExoticComponent } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { Rng } from './cardEngine'

export interface GamePlayer {
  uid: string
  name: string
  avatar: string
}

export type Settings = Record<string, number>

/** Những gì luật chơi được biết về thế giới bên ngoài. Nhờ vậy luật chơi là hàm thuần, dễ kiểm thử. */
export interface Ctx {
  now: number
  rng: Rng
  hostUid: string
  /** Người đang có mặt trong phòng, dùng khi mở ván mới. */
  roomPlayers: GamePlayer[]
  isOnline(uid: string): boolean
}

export interface GameAction {
  type: string
}

/**
 * Luật của một trò chơi. Chạy trên máy Chủ phòng.
 * `act` và `tick` sửa trực tiếp state; ném RuleError nếu nước đi không hợp lệ.
 */
export interface GameLogic<S = any, Pub = any, Priv = any, A extends GameAction = any> {
  init(players: GamePlayer[], settings: Settings, ctx: Ctx): S
  act(state: S, uid: string, action: A, ctx: Ctx): void
  /** Gọi khoảng 3 lần mỗi giây. Trả về true nếu state thay đổi. */
  tick(state: S, ctx: Ctx): boolean
  /** Phần ai cũng thấy. Không bao giờ để lộ bài úp ở đây. */
  publicView(state: S): Pub
  /** Phần chỉ một người thấy. */
  privateView(state: S, uid: string): Priv | null
  /** uid được quyền vẽ lên canvas chung. */
  drawer?(state: S): string | null
  /** Khi giá trị này đổi thì canvas chung bị xóa. */
  canvasKey?(state: S): string
}

export class RuleError extends Error {}

export function rule(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RuleError(message)
}

export interface SettingDef {
  key: string
  label: string
  options: { value: number; label: string }[]
  default: number
}

export interface GameViewProps<Pub, Priv, A> {
  pub: Pub
  priv: Priv | null
  me: string
  isHost: boolean
  players: Record<string, RoomPlayer>
  send(action: A): void
}

export interface GameDef {
  id: string
  name: string
  tagline: string
  minPlayers: number
  maxPlayers: number
  color: string
  icon: LucideIcon
  rules: string[]
  settings: SettingDef[]
  logic: GameLogic
  Board: LazyExoticComponent<ComponentType<GameViewProps<any, any, any>>>
}

export interface RoomPlayer {
  name: string
  avatar: string
  ready: boolean
  online: boolean
  joinedAt: number
  lastSeen?: number
}

export interface RoomMeta {
  gameId: string
  hostId: string
  status: 'lobby' | 'playing'
  createdAt: number
  settings?: Settings
}

export interface RoomData {
  meta: RoomMeta
  players?: Record<string, RoomPlayer>
  kicked?: Record<string, true>
}

export interface ChatMessage {
  id: string
  uid?: string
  name?: string
  text: string
  kind?: 'chat' | 'system' | 'good' | 'hint' | 'secret'
}
