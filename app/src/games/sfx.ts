/**
 * 🔊 Game sounds, made on the phone itself (Web Audio) – no sound files to download.
 * Off/on is remembered on this phone. Browsers only allow sound after the first tap, so `unlock()` runs on a tap.
 */

const KEY = 'games-sound'
let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null

export const soundOn = () => { try { return localStorage.getItem(KEY) !== 'off' } catch { return true } }
export const setSoundOn = (on: boolean) => { try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* ignore */ } }

function audio(): AudioContext | null {
  if (!soundOn()) return null
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      ctx = new AC()
    }
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch { return null }
}

/** Call from a tap so later sounds (the other player's shots) are allowed. */
export const unlock = () => { audio() }

function noiseBuffer(a: AudioContext) {
  if (noise) return noise
  noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return noise
}

function burst(a: AudioContext, at: number, { dur, from, to, vol, type = 'lowpass', q = 0.7 }: { dur: number; from: number; to: number; vol: number; type?: BiquadFilterType; q?: number }) {
  const src = a.createBufferSource()
  src.buffer = noiseBuffer(a)
  const f = a.createBiquadFilter()
  f.type = type
  f.Q.value = q
  f.frequency.setValueAtTime(from, at)
  f.frequency.exponentialRampToValueAtTime(to, at + dur)
  const g = a.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  src.connect(f).connect(g).connect(a.destination)
  src.start(at, Math.random())
  src.stop(at + dur + 0.05)
}

function tone(a: AudioContext, at: number, { dur, from, to, vol, type = 'sine' }: { dur: number; from: number; to: number; vol: number; type?: OscillatorType }) {
  const o = a.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(from, at)
  o.frequency.exponentialRampToValueAtTime(to, at + dur)
  const g = a.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  o.connect(g).connect(a.destination)
  o.start(at)
  o.stop(at + dur + 0.05)
}

/** The falling shell. */
export function whistle() {
  const a = audio(); if (!a) return
  tone(a, a.currentTime, { dur: 0.42, from: 2200, to: 700, vol: 0.05 })
}

/** 💥 A hit – `big` when a whole submarine goes down. */
export function boom(big = false) {
  const a = audio(); if (!a) return
  const t = a.currentTime
  burst(a, t, { dur: big ? 2.2 : 1.1, from: 4000, to: 120, vol: big ? 0.9 : 0.7 })
  tone(a, t, { dur: big ? 1.2 : 0.6, from: 140, to: 35, vol: big ? 0.9 : 0.7 })
  burst(a, t, { dur: 0.12, from: 6000, to: 2000, vol: 0.35, type: 'highpass' })
  if (big) {
    burst(a, t + 0.35, { dur: 1.6, from: 900, to: 60, vol: 0.55 })
    tone(a, t + 0.35, { dur: 1.4, from: 70, to: 28, vol: 0.6 })
    for (let i = 0; i < 6; i++) tone(a, t + 0.8 + i * 0.13 + Math.random() * 0.05, { dur: 0.12, from: 500 + Math.random() * 400, to: 1400, vol: 0.05 }) // bubbles
  }
}

/** 🌊 A miss. */
export function splash() {
  const a = audio(); if (!a) return
  const t = a.currentTime
  burst(a, t, { dur: 0.7, from: 2500, to: 400, vol: 0.4, type: 'bandpass', q: 0.9 })
  burst(a, t + 0.05, { dur: 0.5, from: 6000, to: 3000, vol: 0.12, type: 'highpass' })
  tone(a, t, { dur: 0.18, from: 300, to: 900, vol: 0.12 })
  for (let i = 0; i < 4; i++) tone(a, t + 0.25 + i * 0.09, { dur: 0.07, from: 900 + Math.random() * 700, to: 1600, vol: 0.03 })
}

/** 📡 Sonar ping – your turn. */
export function ping() {
  const a = audio(); if (!a) return
  const t = a.currentTime
  tone(a, t, { dur: 0.9, from: 1180, to: 1150, vol: 0.06 })
  tone(a, t + 0.45, { dur: 0.7, from: 1180, to: 1150, vol: 0.02 })
}

/** ⏳ Not your turn yet – a soft "uh-uh", two low notes going down. */
export function nope() {
  const a = audio(); if (!a) return
  const t = a.currentTime
  tone(a, t, { dur: 0.16, from: 392, to: 380, vol: 0.09, type: 'triangle' })
  tone(a, t + 0.19, { dur: 0.26, from: 311, to: 290, vol: 0.09, type: 'triangle' })
}

export const buzz = (pattern: number | number[]) => { try { if (soundOn()) navigator.vibrate?.(pattern) } catch { /* ignore */ } }

/** 🎲 Dice thrown on a wooden board: a few rattles, bounces that get quicker, then they settle. */
export function diceRoll() {
  const a = audio(); if (!a) return
  const t = a.currentTime
  // rattle in the hand
  for (let i = 0; i < 5; i++) burst(a, t + i * 0.045, { dur: 0.035, from: 3800 + Math.random() * 1500, to: 2500, vol: 0.12, type: 'bandpass', q: 3 })
  // two dice bouncing on the board – each hit softer and sooner
  const hits = [0.3, 0.42, 0.52, 0.6, 0.66, 0.71, 0.75]
  hits.forEach((h, i) => {
    for (const die of [0, 1]) {
      const at = t + h + die * 0.03 + Math.random() * 0.015
      const v = 0.32 * Math.pow(0.72, i)
      burst(a, at, { dur: 0.05, from: 2600 + Math.random() * 900, to: 900, vol: v, type: 'bandpass', q: 2.2 })
      tone(a, at, { dur: 0.06, from: 190 + Math.random() * 40, to: 110, vol: v * 0.7 })
    }
  })
}

/** 🎯 A checker put down on the board. */
export function clack() {
  const a = audio(); if (!a) return
  const t = a.currentTime
  burst(a, t, { dur: 0.06, from: 2200, to: 700, vol: 0.25, type: 'bandpass', q: 2 })
  tone(a, t, { dur: 0.07, from: 160, to: 90, vol: 0.2 })
}
