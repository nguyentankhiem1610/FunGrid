// Bỏ các ký tự dễ nhầm khi đọc cho nhau: 0/O, 1/I/L
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const ROOM_ID_LENGTH = 6

export function generateRoomId(): string {
  const bytes = crypto.getRandomValues(new Uint32Array(ROOM_ID_LENGTH))
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
}

export const cleanRoomId = (text: string) =>
  text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_ID_LENGTH)

export const isRoomId = (text: string) => /^[A-Z0-9]{6}$/.test(text)
