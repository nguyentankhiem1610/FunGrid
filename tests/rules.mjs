// Kiểm tra database.rules.json trên Firebase Emulator (chạy `npm run emulators` trước).
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, inMemoryPersistence, initializeAuth, signInAnonymously } from 'firebase/auth'
import { connectDatabaseEmulator, get, getDatabase, ref, set, update } from 'firebase/database'

async function user(name) {
  const app = initializeApp({ apiKey: 'demo', projectId: 'demo-fungrid', databaseURL: 'http://127.0.0.1:9000/?ns=demo-fungrid-default-rtdb' }, name)
  const auth = initializeAuth(app, { persistence: inMemoryPersistence })
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  const db = getDatabase(app)
  connectDatabaseEmulator(db, '127.0.0.1', 9000)
  const { user } = await signInAnonymously(auth)
  return { uid: user.uid, r: (p) => ref(db, p) }
}
let failed = 0
async function check(label, promise, allowed) {
  const ok = await promise.then(() => true, () => false)
  if (ok !== allowed) failed++
  console.log(`${ok === allowed ? 'ĐẠT ' : 'HỎNG'} ${allowed ? 'cho phép' : 'chặn   '} ${label}`)
}
const player = (over = {}) => ({ name: 'A', avatar: '🐯', ready: false, online: true, joinedAt: 1, ...over })

const [host, guest, outsider] = await Promise.all(['host', 'guest', 'outsider'].map(user))
const id = 'T' + Math.random().toString(36).slice(2, 7).toUpperCase()
const room = `rooms/${id}`, game = `games/${id}`

await check('tạo phòng', set(host.r(room), { meta: { gameId: 'poker', hostId: host.uid, status: 'lobby', createdAt: Date.now() }, players: { [host.uid]: player() } }), true)
await check('người khác ghi đè phòng', set(outsider.r(room), { meta: { gameId: 'x', hostId: outsider.uid, createdAt: 1 } }), false)
await check('liệt kê mọi phòng', get(outsider.r('rooms')), false)
await check('khách vào phòng', set(guest.r(`${room}/players/${guest.uid}`), player()), true)
await check('sửa thông tin người khác', update(guest.r(`${room}/players/${host.uid}`), { online: false }), false)
await check('khách cướp quyền chủ khi chủ còn online', set(guest.r(`${room}/meta/hostId`), guest.uid), false)
await check('khách tự bắt đầu ván', set(guest.r(`${room}/meta/status`), 'playing'), false)
await check('chủ ghi ván bài', set(host.r(game), { secret: 's', public: 'p', drawer: guest.uid, private: { [host.uid]: 'h', [guest.uid]: 'g' } }), true)
await check('khách đọc phần công khai', get(guest.r(`${game}/public`)), true)
await check('khách đọc bài của mình', get(guest.r(`${game}/private/${guest.uid}`)), true)
await check('khách đọc bài người khác', get(guest.r(`${game}/private/${host.uid}`)), false)
await check('khách đọc state bí mật', get(guest.r(`${game}/secret`)), false)
await check('khách đọc cả ván', get(guest.r(game)), false)
await check('khách sửa state', set(guest.r(`${game}/public`), 'hack'), false)
await check('khách gửi nước đi', set(guest.r(`${game}/actions/a1`), { uid: guest.uid, a: '{}' }), true)
await check('khách giả danh người khác', set(guest.r(`${game}/actions/a2`), { uid: host.uid, a: '{}' }), false)
await check('khách xem nước đi người khác', get(guest.r(`${game}/actions`)), false)
await check('người ngoài gửi nước đi', set(outsider.r(`${game}/actions/a3`), { uid: outsider.uid, a: '{}' }), false)
await check('người vẽ vẽ', set(guest.r(`strokes/${id}/s1`), { s: 'a', c: '#000', w: 5, p: '1,2' }), true)
await check('người khác vẽ', set(outsider.r(`strokes/${id}/s2`), { s: 'a', c: '#000', w: 5, p: '1,2' }), false)
await check('chủ xóa bảng', set(host.r(`strokes/${id}`), null), true)
await check('chat', set(guest.r(`${room}/chat/m1`), { uid: guest.uid, name: 'A', text: 'hi', ts: 1 }), true)
await check('chat giả danh', set(guest.r(`${room}/chat/m2`), { uid: host.uid, name: 'A', text: 'hi', ts: 1 }), false)
await check('chủ offline', update(host.r(`${room}/players/${host.uid}`), { online: false }), true)
await check('người ngoài nhận quyền chủ', set(outsider.r(`${room}/meta/hostId`), outsider.uid), false)
await check('khách nhận quyền chủ khi chủ offline', set(guest.r(`${room}/meta/hostId`), guest.uid), true)
await check('chủ mới đọc state bí mật', get(guest.r(`${game}/secret`)), true)
await check('chủ cũ hết quyền ghi ván', set(host.r(`${game}/public`), 'x'), false)
await check('chủ mới mời chủ cũ ra', update(guest.r(room), { [`players/${host.uid}`]: null, [`kicked/${host.uid}`]: true }), true)
await check('người bị mời ra để lại dấu vết online', update(host.r(`${room}/players/${host.uid}`), { online: false }), false)
await check('người bị mời ra vào lại', set(host.r(`${room}/players/${host.uid}`), player()), false)
await set(guest.r(game), null)
await check('chủ xóa phòng', set(guest.r(room), null), true)
await check('onDisconnect muộn không dựng lại phòng đã xóa', update(outsider.r(`${room}/players/${outsider.uid}`), { online: false }), false)
console.log(failed ? `\n${failed} mục hỏng` : '\nTất cả đều đạt')
process.exit(failed ? 1 : 0)
