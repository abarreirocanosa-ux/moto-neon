import { gap as trackGap, makers, type Racer } from './race'
import { L } from './track'
export function engine() {
  const ac = new AudioContext(),
    master = ac.createGain()
  master.gain.value = 0
  master.connect(ac.destination)
  function channel() {
    const osc = ac.createOscillator(),
      gain = ac.createGain(),
      pan = ac.createStereoPanner()
    const filter = ac.createBiquadFilter()
    filter.frequency.value = 720
    osc.type = 'sawtooth'
    osc.connect(filter).connect(gain).connect(pan).connect(master)
    osc.start()
    return { osc, gain, pan }
  }
  const motors = [channel(), channel(), channel(), channel()]
  const harmonic = channel()
  harmonic.osc.type = 'triangle'
  const noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const crowd = ac.createBufferSource(),
    cheer = ac.createGain(),
    band = ac.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 790
  band.Q.value = 1.75
  crowd.buffer = noise
  crowd.loop = true
  crowd.playbackRate.value = 0.74
  crowd.connect(band).connect(cheer).connect(master)
  crowd.start()
  const src = ac.createBufferSource(),
    wind = ac.createGain(),
    filter = ac.createBiquadFilter()
  src.buffer = noise
  src.loop = true
  src.connect(filter).connect(wind).connect(master)
  src.start()
  const played = new WeakMap<Racer, number>()
  function thud(energy: number, x: number, t: number) {
    const env = ac.createGain(),
      pan = ac.createStereoPanner()
    const hit = ac.createBufferSource(),
      metal = ac.createBiquadFilter(),
      low = ac.createOscillator()
    hit.buffer = noise
    metal.type = 'bandpass'
    metal.frequency.value = 830 + energy * 1450
    hit.connect(metal).connect(env)
    low.frequency.setValueAtTime(116 + energy * 73, t)
    low.frequency.exponentialRampToValueAtTime(43, t + 0.13)
    low.connect(env)
    env.connect(pan).connect(master)
    pan.pan.value = Math.tanh(x / 3)
    env.gain.setValueAtTime(0.001, t)
    env.gain.linearRampToValueAtTime(0.14 + energy * 0.86, t + 0.005)
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.13 + energy * 0.19)
    hit.start(t)
    low.start(t)
    hit.stop(t + 0.34)
    low.stop(t + 0.34)
  }
  return (on: boolean, r: Racer, field: Racer[], rain: boolean) => {
    if (on && ac.state === 'suspended') ac.resume()
    const t = ac.currentTime
    const d = (r.d + L) % L
    cheer.gain.setTargetAtTime(
      d < 270 || d > L - 185 ? 0.125 + 0.045 * Math.sin(t * 5) : 0.009,
      t,
      0.25,
    )
    master.gain.setTargetAtTime(on ? 0.23 : 0, t, 0.04)
    if (!on) return
    let loudest = 0,
      side = 0
    for (const o of field) {
      if (!o.collisions || played.get(o) === o.collisions) continue
      played.set(o, o.collisions)
      const energy =
        o.lastSeverity / (1 + Math.hypot(trackGap(o.d - r.d), o.x - r.x) * 0.24)
      if (energy > loudest) {
        loudest = energy
        side = o === r ? -o.kick * 2 : o.x - r.x
      }
    }
    if (loudest > 0.055) thud(loudest, side, t)
    const near = field
      .filter((b) => b !== r && !b.done)
      .sort(
        (a, b) => Math.abs(trackGap(a.d - r.d)) - Math.abs(trackGap(b.d - r.d)),
      )
    motors.forEach(({ osc, gain, pan }, i) => {
      const other = i ? near[i - 1] : r
      const gap = other
        ? Math.hypot(trackGap(other.d - r.d), other.x - r.x)
        : 1000
      gain.gain.setTargetAtTime(
        i ? 1 / (gap + 3) : r.shiftTime > 0.055 ? 0.12 : 0.61,
        t,
        0.027,
      )
      if (!other) return
      osc.frequency.setTargetAtTime(
        (57 + other.rpm * 203) * makers[other.p.brand].voice,
        t,
        0.022,
      )
      pan.pan.setTargetAtTime(Math.tanh((other.x - r.x) / 4), t, 0.08)
    })
    harmonic.osc.frequency.setTargetAtTime(
      (57 + r.rpm * 203) * (2 + makers[r.p.brand].voice * 0.46),
      t,
      0.018,
    )
    harmonic.gain.gain.setTargetAtTime(
      r.shiftTime > 0.055 ? 0.02 : 0.17,
      t,
      0.017,
    )
    const gravel = Math.abs(r.x) > 7
    filter.frequency.value = gravel ? 320 : rain ? 3600 : 1250
    wind.gain.setTargetAtTime(
      0.038 + r.v * 0.003 + (gravel ? 0.8 : 0) + (rain ? 0.15 : 0),
      t,
      0.05,
    )
  }
}
