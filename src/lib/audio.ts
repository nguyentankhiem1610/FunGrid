/** Hiệu ứng âm thanh tổng hợp bằng Web Audio, không cần tải file. */
let ctx: AudioContext | null = null
let muted = localStorage.getItem('fungrid:muted') === '1'

export const isMuted = () => muted
export function setMuted(value: boolean) {
  muted = value
  localStorage.setItem('fungrid:muted', value ? '1' : '0')
}

function audio(): AudioContext | null {
  if (muted) return null
  // Trình duyệt chỉ cho phát tiếng sau khi người dùng đã chạm vào trang
  if (!ctx) {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null
    ctx = new AudioContext()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function tone(freq: number, at: number, length: number, type: OscillatorType = 'triangle', volume = 0.14, slideTo?: number) {
  const a = audio()
  if (!a) return
  const t = a.currentTime + at
  const osc = a.createOscillator()
  const gain = a.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + length)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
  osc.connect(gain).connect(a.destination)
  osc.start(t)
  osc.stop(t + length + 0.02)
}

function swish(at: number, length: number, freq: number, volume = 0.22) {
  const a = audio()
  if (!a) return
  const t = a.currentTime + at
  const buffer = a.createBuffer(1, Math.ceil(a.sampleRate * length), a.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2
  const source = a.createBufferSource()
  const filter = a.createBiquadFilter()
  const gain = a.createGain()
  source.buffer = buffer
  filter.type = 'bandpass'
  filter.frequency.value = freq
  gain.gain.value = volume
  source.connect(filter).connect(gain).connect(a.destination)
  source.start(t)
}

export const sfx = {
  deal: () => { for (let i = 0; i < 5; i++) swish(i * 0.07, 0.07, 2600) },
  play: () => swish(0, 0.1, 1800, 0.35),
  flip: () => { swish(0, 0.05, 3500); swish(0.05, 0.06, 2200) },
  tick: () => tone(1100, 0, 0.05, 'square', 0.04),
  turn: () => { tone(660, 0, 0.12); tone(880, 0.1, 0.18) },
  join: () => { tone(523, 0, 0.1); tone(784, 0.09, 0.16) },
  leave: () => { tone(523, 0, 0.1); tone(349, 0.09, 0.16) },
  chip: () => { tone(2100, 0, 0.05, 'sine', 0.1); tone(2600, 0.05, 0.07, 'sine', 0.1) },
  good: () => { tone(660, 0, 0.1); tone(880, 0.08, 0.1); tone(1100, 0.16, 0.2) },
  bad: () => tone(220, 0, 0.25, 'sawtooth', 0.08, 120),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.25)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.16, 0.28)),
  night: () => { tone(330, 0, 0.8, 'sine', 0.12, 495); tone(495, 0.7, 1.1, 'sine', 0.1, 247) },
  chop: () => { swish(0, 0.18, 700, 0.6); tone(140, 0.02, 0.3, 'square', 0.12, 60) },
}
