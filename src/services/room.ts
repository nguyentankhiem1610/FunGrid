import {
  get, onDisconnect, push, ref, runTransaction, serverTimestamp, set, update,
} from 'firebase/database'
import { db, ensureUser, serverNow } from '../lib/firebase'
import { generateRoomId } from '../lib/roomId'
import { secureRandom } from '../core/cardEngine'
import type { Ctx, GameLogic, GamePlayer, RoomData, RoomPlayer, Settings } from '../core/types'
import { getGame } from '../games/registry'

const DAY = 24 * 60 * 60 * 1000
type Profile = { name: string; avatar: string }

const cleanProfile = (p: Profile) => ({ name: p.name.trim().slice(0, 20) || 'Khách', avatar: p.avatar })

export const defaultSettings = (gameId: string): Settings =>
  Object.fromEntries((getGame(gameId)?.settings ?? []).map((s) => [s.key, s.default]))

export const sortedPlayers = (room: RoomData | null): [string, RoomPlayer][] =>
  Object.entries(room?.players ?? {}).sort((a, b) => a[1].joinedAt - b[1].joinedAt || (a[0] < b[0] ? -1 : 1))

export const toGamePlayers = (room: RoomData): GamePlayer[] =>
  sortedPlayers(room)
    .filter(([, p]) => p.online)
    .map(([uid, p]) => ({ uid, name: p.name, avatar: p.avatar }))

export async function createRoom(gameId: string, profile: Profile): Promise<string> {
  const uid = await ensureUser()
  for (let attempt = 0; attempt < 8; attempt++) {
    const id = generateRoomId()
    const existing = await get(ref(db(), `rooms/${id}/meta/createdAt`))
    if (existing.exists() && serverNow() - existing.val() < DAY) continue
    await set(ref(db(), `rooms/${id}`), {
      meta: { gameId, hostId: uid, status: 'lobby', createdAt: serverTimestamp(), settings: defaultSettings(gameId) },
      players: {
        [uid]: { ...cleanProfile(profile), ready: true, online: true, joinedAt: serverTimestamp() },
      },
    })
    return id
  }
  throw new Error('Không tạo được mã phòng, hãy thử lại')
}

export async function roomExists(roomId: string): Promise<boolean> {
  await ensureUser()
  return (await get(ref(db(), `rooms/${roomId}/meta/hostId`))).exists()
}

export type JoinResult = 'ok' | 'missing' | 'full' | 'kicked'

/** Ghi tên vào phòng (hoặc bật lại trạng thái online) và đặt sẵn lệnh onDisconnect. */
export async function enterRoom(roomId: string, uid: string, profile: Profile): Promise<JoinResult> {
  const snap = await get(ref(db(), `rooms/${roomId}`))
  const room = snap.val() as RoomData | null
  if (!room?.meta) return 'missing'
  if (room.kicked?.[uid]) return 'kicked'
  const me = room.players?.[uid]
  const max = getGame(room.meta.gameId)?.maxPlayers ?? 8
  if (!me && Object.values(room.players ?? {}).filter((p) => p.online).length >= max) return 'full'

  const meRef = ref(db(), `rooms/${roomId}/players/${uid}`)
  if (me) await update(meRef, { online: true })
  else await set(meRef, { ...cleanProfile(profile), ready: false, online: true, joinedAt: serverTimestamp() })
  // Phải đặt sau khi đã có tên trong phòng, nếu không quy tắc database sẽ từ chối
  await onDisconnect(meRef).update({ online: false, lastSeen: serverTimestamp() })
  return 'ok'
}

/** Rời hẳn phòng. Chủ phòng chuyển quyền trước khi đi; người cuối cùng xóa phòng. */
export async function leaveRoom(roomId: string, uid: string, room: RoomData | null) {
  const meRef = ref(db(), `rooms/${roomId}/players/${uid}`)
  await onDisconnect(meRef).cancel()
  if (room?.meta.hostId === uid) {
    const others = sortedPlayers(room).filter(([id]) => id !== uid)
    const next = others.find(([, p]) => p.online) ?? others[0]
    if (!next) {
      await update(ref(db()), { [`strokes/${roomId}`]: null, [`games/${roomId}`]: null })
      await set(ref(db(), `rooms/${roomId}`), null)
      return
    }
    await update(ref(db(), `rooms/${roomId}`), { 'meta/hostId': next[0], [`players/${uid}`]: null })
    return
  }
  await set(meRef, null)
}

/** Nhận quyền Chủ phòng khi chủ cũ mất kết nối. Quy tắc database chỉ cho phép nếu chủ cũ đã offline. */
export async function claimHost(roomId: string, uid: string, oldHost: string) {
  await runTransaction(
    ref(db(), `rooms/${roomId}/meta/hostId`),
    (current) => (current === oldHost || current === null ? uid : undefined),
    { applyLocally: false },
  )
}

export const setReady = (roomId: string, uid: string, ready: boolean) =>
  set(ref(db(), `rooms/${roomId}/players/${uid}/ready`), ready)

export const kickPlayer = (roomId: string, uid: string) =>
  update(ref(db(), `rooms/${roomId}`), { [`players/${uid}`]: null, [`kicked/${uid}`]: true })

export const removePlayer = (roomId: string, uid: string) => set(ref(db(), `rooms/${roomId}/players/${uid}`), null)

export const setGame = (roomId: string, gameId: string) =>
  update(ref(db(), `rooms/${roomId}/meta`), { gameId, settings: defaultSettings(gameId) })

export const setSetting = (roomId: string, key: string, value: number) =>
  set(ref(db(), `rooms/${roomId}/meta/settings/${key}`), value)

export const sendChat = (roomId: string, uid: string, name: string, text: string) =>
  push(ref(db(), `rooms/${roomId}/chat`), { uid, name, text: text.slice(0, 300), ts: serverTimestamp() })

export const sendAction = (roomId: string, uid: string, action: unknown) =>
  push(ref(db(), `games/${roomId}/actions`), { uid, a: JSON.stringify(action) })

export function makeCtx(room: RoomData): Ctx {
  const max = getGame(room.meta.gameId)?.maxPlayers ?? 8
  return {
    now: serverNow(),
    rng: secureRandom,
    hostUid: room.meta.hostId,
    roomPlayers: toGamePlayers(room).slice(0, max),
    isOnline: (uid) => room.players?.[uid]?.online === true,
  }
}

/** State lưu dạng chuỗi JSON vì Realtime Database bỏ mất mảng rỗng và giá trị null. */
export function stateNode(logic: GameLogic, state: any, uids: string[]) {
  const priv: Record<string, string> = {}
  for (const uid of uids) {
    const view = logic.privateView(state, uid)
    if (view !== null) priv[uid] = JSON.stringify(view)
  }
  return {
    secret: JSON.stringify(state),
    public: JSON.stringify(logic.publicView(state)),
    private: priv,
    drawer: logic.drawer?.(state) ?? null,
  }
}

export async function startGame(roomId: string, room: RoomData) {
  const def = getGame(room.meta.gameId)
  if (!def) throw new Error('Không tìm thấy trò chơi')
  const ctx = makeCtx(room)
  if (ctx.roomPlayers.length < def.minPlayers) throw new Error(`Cần ít nhất ${def.minPlayers} người chơi`)
  const settings = { ...defaultSettings(def.id), ...room.meta.settings }
  const state = def.logic.init(ctx.roomPlayers, settings, ctx)
  await update(ref(db()), {
    [`games/${roomId}`]: stateNode(def.logic, state, Object.keys(room.players ?? {})),
    [`strokes/${roomId}`]: null,
    [`rooms/${roomId}/meta/status`]: 'playing',
  })
}

export async function backToLobby(roomId: string, room: RoomData) {
  const patch: Record<string, unknown> = {
    [`games/${roomId}`]: null,
    [`strokes/${roomId}`]: null,
    [`rooms/${roomId}/meta/status`]: 'lobby',
  }
  for (const [uid] of sortedPlayers(room)) patch[`rooms/${roomId}/players/${uid}/ready`] = uid === room.meta.hostId
  await update(ref(db()), patch)
}
