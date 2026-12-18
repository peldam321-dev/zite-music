/**
 * Real 10-Band VLC-Style Graphic Equalizer powered by the Web Audio API.
 *
 * Uses the exact classic VLC 10-band center frequencies:
 * 60Hz, 170Hz, 310Hz, 600Hz, 1kHz, 3kHz, 6kHz, 12kHz, 14kHz, 16kHz
 * plus a master Preamp gain stage (-12 dB to +12 dB).
 */

export const VLC_EQ_BANDS = [
  { freq: 60, label: '60Hz', type: 'lowshelf' as BiquadFilterType },
  { freq: 170, label: '170Hz', type: 'peaking' as BiquadFilterType },
  { freq: 310, label: '310Hz', type: 'peaking' as BiquadFilterType },
  { freq: 600, label: '600Hz', type: 'peaking' as BiquadFilterType },
  { freq: 1000, label: '1kHz', type: 'peaking' as BiquadFilterType },
  { freq: 3000, label: '3kHz', type: 'peaking' as BiquadFilterType },
  { freq: 6000, label: '6kHz', type: 'peaking' as BiquadFilterType },
  { freq: 12000, label: '12kHz', type: 'peaking' as BiquadFilterType },
  { freq: 14000, label: '14kHz', type: 'peaking' as BiquadFilterType },
  { freq: 16000, label: '16kHz', type: 'highshelf' as BiquadFilterType },
] as const

export type EqPresetId =
  | 'flat'
  | 'afrobeats'
  | 'gospel'
  | 'pop'
  | 'rock'
  | 'acoustic'
  | 'club'
  | 'late-night'
  | 'podcast'
  | 'custom'

export const VLC_EQ_PRESETS: Record<Exclude<EqPresetId, 'custom'>, { label: string; preamp: number; bands: number[] }> = {
  flat: { label: 'Flat', preamp: 0, bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  afrobeats: { label: 'Afrobeats & Bass', preamp: 1, bands: [6, 5, 3, 1, 0, 1, 2, 3, 3, 2] },
  gospel: { label: 'Gospel & Vocals', preamp: 1, bands: [1, 2, 2, 3, 4, 4, 3, 2, 1, 1] },
  pop: { label: 'Pop', preamp: 0, bands: [-1, 2, 4, 4, 2, 0, -1, -1, 1, 2] },
  rock: { label: 'Rock', preamp: 0, bands: [4, 3, 1, -1, -1, 1, 3, 4, 4, 4] },
  acoustic: { label: 'Acoustic', preamp: 0, bands: [2, 2, 1, 1, 2, 2, 3, 2, 1, 1] },
  club: { label: 'Club', preamp: 0, bands: [5, 4, 2, 0, 1, 2, 3, 4, 4, 3] },
  'late-night': { label: 'Late Night', preamp: -1, bands: [-2, 0, 2, 2, 1, 0, -2, -3, -4, -4] },
  podcast: { label: 'Podcast Voice', preamp: 2, bands: [-4, -2, 0, 3, 5, 4, 2, 0, -2, -3] },
}

export class ZiteWebAudioEqualizer {
  private ctx: AudioContext | null = null
  private source: MediaElementAudioSourceNode | null = null
  private preampNode: GainNode | null = null
  private bassBoostNode: BiquadFilterNode | null = null
  private filters: BiquadFilterNode[] = []
  private compressorNode: DynamicsCompressorNode | null = null
  private analyserNode: AnalyserNode | null = null
  private attachedEl: HTMLAudioElement | null = null

  attach(audioEl: HTMLAudioElement): boolean {
    if (this.attachedEl === audioEl && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {})
      }
      return true
    }

    if (typeof window === 'undefined') return false
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return false

    try {
      const ctx = new AudioCtx()
      const source = ctx.createMediaElementSource(audioEl)
      const preampNode = ctx.createGain()

      // Dedicated studio Bass Booster (85Hz low-shelf)
      const bassBoostNode = ctx.createBiquadFilter()
      bassBoostNode.type = 'lowshelf'
      bassBoostNode.frequency.value = 85
      bassBoostNode.gain.value = 0

      const filters = VLC_EQ_BANDS.map((band) => {
        const filter = ctx.createBiquadFilter()
        filter.type = band.type
        filter.frequency.value = band.freq
        filter.Q.value = 1.4
        filter.gain.value = 0
        return filter
      })

      // Gentle studio dynamics limiter prevents distortion when bass boost + EQ are pushed high
      const compressorNode = ctx.createDynamicsCompressor()
      compressorNode.threshold.value = -14
      compressorNode.knee.value = 18
      compressorNode.ratio.value = 4
      compressorNode.attack.value = 0.004
      compressorNode.release.value = 0.18

      // Real-time FFT spectrum analyser for the Zite Visualizer
      const analyserNode = ctx.createAnalyser()
      analyserNode.fftSize = 128
      analyserNode.smoothingTimeConstant = 0.78

      source.connect(preampNode)
      preampNode.connect(bassBoostNode)
      let prev: AudioNode = bassBoostNode
      for (const filter of filters) {
        prev.connect(filter)
        prev = filter
      }
      prev.connect(compressorNode)
      compressorNode.connect(analyserNode)
      analyserNode.connect(ctx.destination)

      this.ctx = ctx
      this.source = source
      this.preampNode = preampNode
      this.bassBoostNode = bassBoostNode
      this.filters = filters
      this.compressorNode = compressorNode
      this.analyserNode = analyserNode
      this.attachedEl = audioEl
      return true
    } catch {
      return false
    }
  }

  apply(enabled: boolean, preampDb: number, bands: number[], bassBoostDb = 0): void {
    if (!this.ctx || !this.preampNode || this.filters.length === 0) return
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
    const now = this.ctx.currentTime

    if (!enabled) {
      this.preampNode.gain.setTargetAtTime(1, now, 0.02)
      this.bassBoostNode?.gain.setTargetAtTime(0, now, 0.02)
      for (const filter of this.filters) {
        filter.gain.setTargetAtTime(0, now, 0.02)
      }
      return
    }

    const clampedPreamp = Math.max(-12, Math.min(12, preampDb))
    const linearGain = Math.pow(10, clampedPreamp / 20)
    this.preampNode.gain.setTargetAtTime(linearGain, now, 0.02)

    const clampedBass = Math.max(0, Math.min(12, bassBoostDb))
    this.bassBoostNode?.gain.setTargetAtTime(clampedBass, now, 0.02)

    for (let i = 0; i < this.filters.length; i += 1) {
      const db = Math.max(-12, Math.min(12, bands[i] ?? 0))
      this.filters[i].gain.setTargetAtTime(db, now, 0.02)
    }
  }

  /** Reads live FFT frequency bins into `target`; returns true when live signal is present. */
  getSpectrum(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyserNode) return false
    this.analyserNode.getByteFrequencyData(target)
    for (let i = 0; i < target.length; i += 1) {
      if (target[i] > 2) return true
    }
    return false
  }

  dispose(): void {
    try {
      this.source?.disconnect()
      this.preampNode?.disconnect()
      this.bassBoostNode?.disconnect()
      this.filters.forEach((f) => f.disconnect())
      this.compressorNode?.disconnect()
      this.analyserNode?.disconnect()
      void this.ctx?.close()
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null
    this.source = null
    this.preampNode = null
    this.bassBoostNode = null
    this.filters = []
    this.compressorNode = null
    this.analyserNode = null
    this.attachedEl = null
  }
}
