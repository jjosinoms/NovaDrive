let ctx: AudioContext | null = null
let muted = false

export function soundsMuted() {
  if (typeof localStorage === 'undefined') return false
  return localStorage.getItem('drivexp_mute') === '1'
}

export function setSoundsMuted(value: boolean) {
  muted = value
  if (typeof localStorage !== 'undefined') localStorage.setItem('drivexp_mute', value ? '1' : '0')
}

export function unlockAudio() {
  muted = soundsMuted()
  if (typeof window === 'undefined') return
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return
  if (!ctx) ctx = new AC()
  if (ctx.state === 'suspended') ctx.resume()
}

function audio() {
  unlockAudio()
  return ctx
}

function tone(at: number, freq: number, dur: number, type: OscillatorType, gain: number) {
  const ac = audio()
  if (!ac || muted) return
  const osc = ac.createOscillator()
  const g = ac.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(gain, at + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  osc.connect(g)
  g.connect(ac.destination)
  osc.start(at)
  osc.stop(at + dur + 0.02)
}

export function playStartup() {
  const ac = audio()
  if (!ac || muted) return
  const t = ac.currentTime + 0.02
  const notes = [261.63, 329.63, 392.0, 523.25]
  notes.forEach((f, i) => {
    tone(t + i * 0.12, f, 0.9, 'triangle', 0.07)
    tone(t + i * 0.12, f * 2, 0.7, 'sine', 0.03)
  })
  tone(t + 0.48, 659.25, 1.1, 'sine', 0.05)
}

export function playRecycle() {
  const ac = audio()
  if (!ac || muted) return
  const t = ac.currentTime
  const buffer = ac.createBuffer(1, ac.sampleRate * 0.35, ac.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) {
    const env = 1 - i / data.length
    data[i] = (Math.random() * 2 - 1) * env * env
  }
  const src = ac.createBufferSource()
  src.buffer = buffer
  const filter = ac.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(2400, t)
  filter.frequency.exponentialRampToValueAtTime(280, t + 0.3)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.18, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35)
  src.connect(filter)
  filter.connect(g)
  g.connect(ac.destination)
  src.start(t)
  tone(t + 0.08, 90, 0.18, 'square', 0.04)
}

export function playDing() {
  const ac = audio()
  if (!ac || muted) return
  const t = ac.currentTime
  tone(t, 880, 0.12, 'sine', 0.06)
  tone(t + 0.08, 1320, 0.18, 'sine', 0.05)
}

export function playChordError() {
  const ac = audio()
  if (!ac || muted) return
  const t = ac.currentTime
  tone(t, 196, 0.25, 'square', 0.05)
  tone(t + 0.05, 185, 0.3, 'square', 0.04)
}
