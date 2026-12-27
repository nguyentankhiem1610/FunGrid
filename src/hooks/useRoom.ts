import { useEffect, useRef } from 'react'
import { limitToLast, onValue, query, ref } from 'firebase/database'
import { db, ensureUser, serverNow } from '../lib/firebase'
import { claimHost, enterRoom, removePlayer, sortedPlayers } from '../services/room'
import { runHost } from '../services/hostRunner'
import { getGame } from '../games/registry'
import { useRoomStore } from '../stores/roomStore'
import { useProfile } from '../stores/profileStore'
import type { ChatMessage, RoomData } from '../core/types'

const LOBBY_GRACE = 15_000
const GAME_GRACE = 6_000
const LOBBY_REMOVE_AFTER = 60_000

const parse = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : null)

/** Kết nối vào phòng: hiện diện, đồng bộ dữ liệu, chuyển quyền chủ phòng, chạy trọng tài nếu là chủ. */
export function useRoom(roomId: string) {
  const { set, reset } = useRoomStore.getState()
  const uid = useRoomStore((s) => s.uid)
  const phase = useRoomStore((s) => s.phase)
  const room = useRoomStore((s) => s.room)
  const ready = phase === 'ready'

  useEffect(() => {
    let closed = false
    const subs: (() => void)[] = []
    reset()

    void (async () => {
      try {
        const id = await ensureUser()
        if (closed) return
        set({ uid: id })
        let entering = false
        const enter = async () => {
          if (entering || closed) return
          entering = true
          try {
            const result = await enterRoom(roomId, id, useProfile.getState())
            if (!closed) set({ phase: result === 'ok' ? 'ready' : result })
          } finally {
            entering = false
          }
        }
        const fail = (e: unknown) => {
          if (!closed) set({ phase: 'error', error: e instanceof Error ? e.message : String(e) })
        }

        let wasConnected = false
        subs.push(
          onValue(ref(db(), '.info/connected'), (s) => {
            const connected = s.val() === true
            if (connected) enter().catch(fail)
            if (connected || wasConnected) set({ connected })
            wasConnected ||= connected
          }),
          onValue(
            ref(db(), `rooms/${roomId}`),
            (s) => {
              const value = s.val() as RoomData | null
              const next = value?.meta ? value : null
              const state = useRoomStore.getState()
              set({ room: next })
              if (state.phase !== 'ready') return
              if (!next) set({ phase: 'missing' })
              else if (next.kicked?.[id]) set({ phase: 'kicked' })
              // Bị dọn khỏi danh sách vì mất mạng lâu: tự vào lại
              else if (!next.players?.[id]) enter().catch(fail)
            },
            fail,
          ),
        )
      } catch (e) {
        if (!closed) set({ phase: 'error', error: e instanceof Error ? e.message : String(e) })
      }
    })()

    return () => {
      closed = true
      subs.forEach((off) => off())
      reset()
    }
  }, [roomId])

  const playing = room?.meta.status === 'playing'

  useEffect(() => {
    if (!ready) return
    return onValue(query(ref(db(), `rooms/${roomId}/chat`), limitToLast(60)), (s) => {
      const chat: ChatMessage[] = []
      s.forEach((c) => {
        chat.push({ id: c.key!, ...c.val() })
      })
      set({ chat })
    })
  }, [roomId, ready])

  useEffect(() => {
    if (!ready || !playing) {
      set({ pub: null, priv: null })
      return
    }
    const offs = [
      onValue(ref(db(), `games/${roomId}/public`), (s) => set({ pub: parse(s.val()) })),
      onValue(ref(db(), `games/${roomId}/private/${uid}`), (s) => set({ priv: parse(s.val()) })),
    ]
    return () => offs.forEach((off) => off())
  }, [roomId, uid, ready, playing])

  // Trọng tài
  const isHost = room?.meta.hostId === uid && ready
  const gameId = room?.meta.gameId
  useEffect(() => {
    const def = gameId ? getGame(gameId) : undefined
    if (!isHost || !playing || !def) return
    return runHost(roomId, def.logic, () => useRoomStore.getState().room)
  }, [roomId, isHost, playing, gameId])

  // Chủ phòng mất kết nối: người vào sớm nhất nhận quyền
  const hostId = room?.meta.hostId
  const hostGone = Boolean(ready && hostId && hostId !== uid && !room?.players?.[hostId]?.online)
  const successorIndex = sortedPlayers(room).filter(([, p]) => p.online).findIndex(([id]) => id === uid)
  useEffect(() => {
    if (!hostGone || !hostId || successorIndex < 0) return
    const wait = (playing ? GAME_GRACE : LOBBY_GRACE) + successorIndex * 2000
    const timer = setTimeout(() => {
      claimHost(roomId, uid, hostId).catch(() => {})
    }, wait)
    return () => clearTimeout(timer)
  }, [roomId, uid, hostGone, hostId, successorIndex, playing])

  // Chủ phòng dọn người đã mất kết nối lâu khỏi phòng chờ
  const roomRef = useRef(room)
  roomRef.current = room
  useEffect(() => {
    if (!isHost || playing) return
    const timer = setInterval(() => {
      for (const [id, p] of sortedPlayers(roomRef.current))
        if (id !== uid && !p.online && serverNow() - (p.lastSeen ?? 0) > LOBBY_REMOVE_AFTER) void removePlayer(roomId, id)
    }, 5000)
    return () => clearInterval(timer)
  }, [roomId, uid, isHost, playing])

  return { isHost }
}
