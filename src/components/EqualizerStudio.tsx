import { useEffect, useRef, type RefObject } from 'react'
import { AudioLines, RotateCcw, Sliders, Volume2, Wifi, X } from 'lucide-react'
import { VLC_EQ_BANDS, VLC_EQ_PRESETS, type EqPresetId, type ZiteWebAudioEqualizer } from '../audio/equalizer'
import type { UserSettings } from '../settings'

type Props = {
  settings: UserSettings
  isPlaying: boolean
  equalizerRef: RefObject<ZiteWebAudioEqualizer | null>
  onUpdateSettings: (patch: Partial<UserSettings>) => void
  onClose?: () => void
  compact?: boolean
}

const BAR_COUNT = 28

export default function EqualizerStudio({
  settings,
  isPlaying,
  equalizerRef,
  onUpdateSettings,
  onClose,
  compact = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const applyPreset = (presetId: Exclude<EqPresetId, 'custom'>) => {
    const preset = VLC_EQ_PRESETS[presetId]
    onUpdateSettings({
      eqEnabled: true,
      eqPreset: presetId,
      eqPreamp: preset.preamp,
      eqBands: [...preset.bands],
    })
  }

  const updateBand = (index: number, db: number) => {
    const next = [...settings.eqBands]
    next[index] = db
    onUpdateSettings({
      eqEnabled: true,
      eqPreset: 'custom',
      eqBands: next,
    })
  }

  const resetAll = () => {
    onUpdateSettings({
      eqEnabled: true,
      eqPreset: 'flat',
      eqPreamp: 0,
      eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      bassBoost: 0,
    })
  }

  // Real 60fps HiDPI Spectrum Visualizer driven by AnalyserNode FFT
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let raf = 0
    const fft = new Uint8Array(new ArrayBuffer(64))
    const smoothed = new Float32Array(BAR_COUNT)
    const peaks = new Float32Array(BAR_COUNT)

    const draw = (nowMs: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const rect = canvas.getBoundingClientRect()
      const w = Math.max(200, Math.round(rect.width))
      const h = Math.max(54, Math.round(rect.height))
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      const vizOn = settings.visualizerEnabled
      const hasLiveFft = vizOn && isPlaying && Boolean(equalizerRef.current?.getSpectrum(fft))
      const t = nowMs * 0.001
      const bassFactor = settings.eqEnabled ? 1 + (settings.bassBoost / 12) * 0.32 : 1

      const padX = 6
      const gap = 3.5
      const barW = (w - padX * 2 - gap * (BAR_COUNT - 1)) / BAR_COUNT
      const maxBarH = h - 10

      for (let i = 0; i < BAR_COUNT; i += 1) {
        let level = 0.05

        if (vizOn && isPlaying) {
          if (hasLiveFft) {
            const bin = Math.min(fft.length - 1, Math.floor((i / BAR_COUNT) * 34))
            const raw = fft[bin] / 255
            const bandIdx = Math.min(9, Math.floor((i / BAR_COUNT) * 10))
            const bandBoost = settings.eqEnabled ? 1 + ((settings.eqBands[bandIdx] ?? 0) / 24) : 1
            const lowWeight = i < 6 ? bassFactor : 1
            level = Math.min(1, Math.max(0.06, raw * bandBoost * lowWeight))
          } else {
            // Smooth acoustic response when a stream runs in non-CORS fallback mode
            const bandIdx = Math.min(9, Math.floor((i / BAR_COUNT) * 10))
            const bandBoost = settings.eqEnabled ? 1 + ((settings.eqBands[bandIdx] ?? 0) / 26) : 1
            const lowWeight = i < 6 ? bassFactor : 1
            const wave =
              0.42 +
              0.24 * Math.sin(t * 4.4 + i * 0.48) +
              0.18 * Math.sin(t * 7.3 - i * 0.31) +
              0.12 * Math.cos(t * 2.6 + i * 0.85)
            const shape = 1 - Math.abs(i / BAR_COUNT - 0.32) * 0.55
            level = Math.min(0.96, Math.max(0.08, wave * shape * bandBoost * lowWeight))
          }
        }

        smoothed[i] = smoothed[i] * 0.72 + level * 0.28
        peaks[i] = Math.max(smoothed[i], peaks[i] - 0.012)

        const bh = Math.max(3, smoothed[i] * maxBarH)
        const x = padX + i * (barW + gap)
        const y = h - 4 - bh

        const grad = ctx.createLinearGradient(0, h - 4, 0, 6)
        grad.addColorStop(0, '#00993b')
        grad.addColorStop(0.55, '#00e65a')
        grad.addColorStop(1, '#7dffad')

        ctx.fillStyle = vizOn ? grad : 'rgba(255,255,255,0.12)'
        ctx.beginPath()
        ctx.roundRect(x, y, barW, bh, 2)
        ctx.fill()

        if (vizOn && isPlaying) {
          const py = h - 4 - Math.max(4, peaks[i] * maxBarH) - 2
          ctx.fillStyle = 'rgba(170, 255, 200, 0.82)'
          ctx.fillRect(x, py, barW, 1.8)
        }
      }

      if (vizOn && isPlaying) {
        raf = window.requestAnimationFrame(draw)
      }
    }

    raf = window.requestAnimationFrame(draw)
    return () => window.cancelAnimationFrame(raf)
  }, [equalizerRef, isPlaying, settings.bassBoost, settings.eqBands, settings.eqEnabled, settings.visualizerEnabled])

  const bassPct = Math.round((Math.max(0, Math.min(12, settings.bassBoost)) / 12) * 100)

  return (
    <section className={`eqs-panel ${compact ? 'is-compact' : ''}`} aria-label="Zite Sound and Equalizer Studio">
      {/* Studio Header */}
      <div className="eqs-head">
        <div className="eqs-title">
          <span className="eqs-logo" aria-hidden="true">
            <Sliders size={15} />
          </span>
          <div>
            <strong>Equalizer &amp; Sound</strong>
            <small>{settings.eqEnabled ? (settings.eqPreset === 'custom' ? 'Custom curve' : VLC_EQ_PRESETS[settings.eqPreset].label) : 'Bypassed'}</small>
          </div>
        </div>

        <div className="eqs-head-actions">
          <button
            type="button"
            className={`eqs-power ${settings.eqEnabled ? 'on' : ''}`}
            onClick={() => onUpdateSettings({ eqEnabled: !settings.eqEnabled })}
            aria-pressed={settings.eqEnabled}
          >
            {settings.eqEnabled ? 'ON' : 'OFF'}
          </button>
          <button type="button" className="eqs-icon-btn" onClick={resetAll} aria-label="Reset equalizer" title="Reset to Flat">
            <RotateCcw size={14} />
          </button>
          {onClose && (
            <button type="button" className="eqs-icon-btn" onClick={onClose} aria-label="Close equalizer">
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Live Spectrum Visualizer */}
      <div className="eqs-viz-box">
        <div className="eqs-viz-bar">
          <span className="eqs-viz-label">
            <AudioLines size={13} /> Spectrum Visualizer
          </span>
          <button
            type="button"
            className={`eqs-mini-pill ${settings.visualizerEnabled ? 'on' : ''}`}
            onClick={() => onUpdateSettings({ visualizerEnabled: !settings.visualizerEnabled })}
          >
            {settings.visualizerEnabled ? 'Live' : 'Off'}
          </button>
        </div>
        <canvas ref={canvasRef} className="eqs-viz-canvas" aria-hidden="true" />
      </div>

      {/* Presets Strip */}
      <div className="eqs-presets" role="group" aria-label="Equalizer presets">
        {(Object.keys(VLC_EQ_PRESETS) as Array<Exclude<EqPresetId, 'custom'>>).map((id) => (
          <button
            key={id}
            type="button"
            className={`eqs-preset ${settings.eqPreset === id && settings.eqEnabled ? 'active' : ''}`}
            onClick={() => applyPreset(id)}
          >
            {VLC_EQ_PRESETS[id].label}
          </button>
        ))}
      </div>

      {/* 10-Band Justified Graphic Equalizer */}
      <div className={`eqs-bands ${!settings.eqEnabled ? 'is-disabled' : ''}`} role="group" aria-label="10-band graphic equalizer">
        {VLC_EQ_BANDS.map((band, idx) => {
          const val = settings.eqBands[idx] ?? 0
          return (
            <label key={band.freq} className="eqs-band">
              <span className="eqs-db">{val > 0 ? `+${val}` : val}</span>
              <div className="eqs-slider-rail">
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={val}
                  disabled={!settings.eqEnabled}
                  onChange={(e) => updateBand(idx, Number(e.target.value))}
                  aria-label={`${band.label} band`}
                />
              </div>
              <span className="eqs-freq">{band.label.replace('Hz', '')}</span>
            </label>
          )
        })}
      </div>

      {/* Bass Booster + Data Saver Controls */}
      <div className="eqs-controls-grid">
        <div className="eqs-bass-box">
          <div className="eqs-control-top">
            <span className="eqs-control-label">
              <Volume2 size={14} /> Bass Booster
            </span>
            <strong className="eqs-control-val">
              {settings.bassBoost > 0 ? `+${settings.bassBoost} dB` : 'Off'}
            </strong>
          </div>
          <input
            type="range"
            className="eqs-bass-range"
            min={0}
            max={12}
            step={1}
            value={settings.bassBoost}
            disabled={!settings.eqEnabled}
            onChange={(e) => onUpdateSettings({ eqEnabled: true, bassBoost: Number(e.target.value) })}
            style={{ '--range-progress': `${bassPct}%` } as React.CSSProperties}
            aria-label="Bass Booster level"
          />
        </div>

        <div className="eqs-saver-box">
          <div className="eqs-saver-copy">
            <span className="eqs-control-label">
              <Wifi size={14} /> Data Saver Mode
            </span>
            <small>Lower network usage on mobile data</small>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.dataSaver}
            className={`settings-switch ${settings.dataSaver ? 'on' : ''}`}
            onClick={() => onUpdateSettings({ dataSaver: !settings.dataSaver })}
            aria-label="Toggle Data Saver Mode"
          >
            <span />
          </button>
        </div>
      </div>
    </section>
  )
}
