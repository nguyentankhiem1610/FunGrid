import { get, onChildAdded, ref, update } from 'firebase/database'
import { db } from '../lib/firebase'
import { RuleError, type GameLogic, type RoomData } from '../core/types'
import { startTicker } from '../lib/ticker'
import { makeCtx, stateNode } from './room'

/**
 * Trọng tài của ván chơi, chạy trên trình duyệt Chủ phòng.
 * Đọc hành động người chơi gửi lên, áp dụng luật, rồi ghi phần công khai và phần riêng của từng người.
 * State đầy đủ nằm ở games/<id>/secret nên Chủ phòng mới có thể tiếp quản giữa ván.
 */
export function runHost(roomId: string, logic: GameLogic, getRoom: () => RoomData | null): () => void {
  let state: any
  let stopped = false
  let lastPublic = ''
  const lastPrivate: Record<string, string> = {}
  let lastDrawer: string | null | undefined
  let lastCanvas: string | undefined
  const cleanup: (() => void)[] = []

  const stop = () => {
    stopped = true
    cleanup.splice(0).forEach((fn) => fn())
  }

  function commit(doneAction?: string) {
    const room = getRoom()
    if (!room || stopped) return
    const base = `games/${roomId}`
    const node = stateNode(logic, state, Object.keys(room.players ?? {}))
    const patch: Record<string, unknown> = { [`${base}/secret`]: node.secret }
    if (doneAction) patch[`${base}/actions/${doneAction}`] = null
    if (node.public !== lastPublic) patch[`${base}/public`] = lastPublic = node.public
    for (const [uid, json] of Object.entries(node.private))
      if (lastPrivate[uid] !== json) patch[`${base}/private/${uid}`] = lastPrivate[uid] = json
    if (node.drawer !== lastDrawer) patch[`${base}/drawer`] = lastDrawer = node.drawer
    const canvas = logic.canvasKey?.(state)
    if (canvas !== lastCanvas) {
      if (lastCanvas !== undefined) patch[`strokes/${roomId}`] = null
      lastCanvas = canvas
    }
    // Bị từ chối nghĩa là quyền Chủ phòng đã sang người khác
    update(ref(db()), patch).catch(stop)
  }

  /** Chạy trên bản sao để nước đi sai không làm hỏng state. */
  function attempt(fn: (draft: any) => boolean | void): boolean {
    const draft = structuredClone(state)
    try {
      if (fn(draft) === false) return false
      state = draft
      return true
    } catch (e) {
      if (!(e instanceof RuleError)) console.error('Lỗi luật chơi', e)
      return false
    }
  }

  async function load() {
    for (let i = 0; i < 5 && !stopped; i++) {
      try {
        const snap = await get(ref(db(), `games/${roomId}/secret`))
        if (snap.exists()) return JSON.parse(snap.val())
      } catch {
        // Quyền Chủ phòng có thể chưa kịp có hiệu lực
      }
      await new Promise((r) => setTimeout(r, 500))
    }
    return null
  }

  void load().then((loaded) => {
    if (stopped || !loaded) return
    state = loaded
    lastCanvas = logic.canvasKey?.(state)
    cleanup.push(
      onChildAdded(
        ref(db(), `games/${roomId}/actions`),
        (snap) => {
          const room = getRoom()
          if (!room || stopped) return
          const { uid, a } = snap.val()
          attempt((draft) => logic.act(draft, uid, JSON.parse(a), makeCtx(room)))
          commit(snap.key!)
        },
        () => stop(),
      ),
      startTicker(300, () => {
        const room = getRoom()
        if (!room || stopped) return
        if (attempt((draft) => logic.tick(draft, makeCtx(room)))) commit()
      }),
    )
  })

  return stop
}
