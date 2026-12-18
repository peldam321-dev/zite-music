import { useEffect, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Crown,
  Headphones,
  KeyRound,
  LogOut,
  RotateCcw,
  Shield,
  Sliders,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react'
import { requestPasswordReset, type AuthUser } from '../auth'
import { VLC_EQ_BANDS, VLC_EQ_PRESETS, type EqPresetId } from '../audio/equalizer'
import { syncDailyReminderNotification } from '../native'
import type { UserProfile } from '../profile'
import {
  STREAMING_QUALITIES,
  type AudioQuality,
  type LyricsSize,
  type SleepTimerMode,
  type UserSettings,
} from '../settings'

type SettingsSection = 'audio' | 'playback' | 'appearance' | 'account'

type Props = {
  user: AuthUser
  profile: UserProfile
  settings: UserSettings
  isPremium: boolean
  sleepTimerMode: SleepTimerMode
  sleepSecondsLeft: number | null
  stats: {
    liked: number
    downloads: number
    playlists: number
    recent: number
    uploads: number
  }
  onUpdateSettings: (patch: Partial<UserSettings>) => void
  onResetSettings: () => void
  onChangeSleepTimer: (mode: SleepTimerMode) => void
  onOpenProfile: () => void
  onOpenPremium: () => void
  onClearHistory: () => void
  onClearDownloads: () => void
  onClearLyricsCache: () => void
  onSignOut: () => void
  onToast: (message: string) => void
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const

const SLEEP_OPTIONS: { id: SleepTimerMode; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: '15', label: '15m' },
  { id: '30', label: '30m' },
  { id: '45', label: '45m' },
  { id: '60', label: '60m' },
  { id: 'track-end', label: 'Track end' },
]

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

function formatDb(value: number): string {
  if (value > 0) return `+${value}`
  return `${value}`
}

export default function SettingsView({
  user,
  profile,
  settings,
  isPremium,
  sleepTimerMode,
  sleepSecondsLeft,
  stats,
  onUpdateSettings,
  onChangeSleepTimer,
  onOpenProfile,
  onOpenPremium,
  onClearHistory,
  onClearDownloads,
  onClearLyricsCache,
  onSignOut,
  onToast,
}: Props) {
  const [section, setSection] = useState<SettingsSection>('audio')
  const [sendingReset, setSendingReset] = useState(false)
  const [presetPickerOpen, setPresetPickerOpen] = useState(false)

  useEffect(() => {
    if (!presetPickerOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresetPickerOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [presetPickerOpen])

  const activePresetLabel =
    settings.eqPreset === 'custom'
      ? 'Custom'
      : (VLC_EQ_PRESETS[settings.eqPreset]?.label ?? 'Flat')

  const initial = (profile.displayName || user.name || 'Z').trim().charAt(0).toUpperCase() || 'Z'

  const handlePresetChange = (presetId: EqPresetId) => {
    if (presetId === 'custom') return
    const preset = VLC_EQ_PRESETS[presetId]
    onUpdateSettings({
      eqEnabled: true,
      eqPreset: presetId,
      eqPreamp: preset.preamp,
      eqBands: [...preset.bands],
    })
  }

  const handleBandChange = (index: number, db: number) => {
    const nextBands = [...settings.eqBands]
    nextBands[index] = db
    onUpdateSettings({
      eqEnabled: true,
      eqPreset: 'custom',
      eqBands: nextBands,
    })
  }

  const resetEqualizer = () => {
    onUpdateSettings({
      eqPreset: 'flat',
      eqPreamp: 0,
      eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    })
    onToast('Equalizer reset to Flat')
  }

  const selectQuality = (quality: AudioQuality) => {
    if (quality === 'lossless' && !isPremium) {
      onOpenPremium()
      onToast('Lossless Hi-Fi is included with Zite Premium.')
      return
    }
    onUpdateSettings({ streamingQuality: quality, dataSaver: quality === 'low' ? settings.dataSaver : false })
  }

  const handlePasswordReset = async () => {
    if (!user.email || sendingReset) return
    setSendingReset(true)
    try {
      await requestPasswordReset(user.email)
      onToast(`Password reset link sent to ${user.email}`)
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Could not send reset email right now.')
    } finally {
      setSendingReset(false)
    }
  }

  return (
    <section className="zs2-page" aria-label="Settings">
      <header className="zs2-head">
        <h1>Settings</h1>
      </header>

      <div className="zs2-shell">
        <nav className="zs2-tabs" aria-label="Settings sections">
          <button type="button" className={section === 'audio' ? 'active' : ''} onClick={() => setSection('audio')}>
            <Sliders size={15} /> <span>Audio &amp; EQ</span>
          </button>
          <button type="button" className={section === 'playback' ? 'active' : ''} onClick={() => setSection('playback')}>
            <Headphones size={15} /> <span>Playback</span>
          </button>
          <button type="button" className={section === 'appearance' ? 'active' : ''} onClick={() => setSection('appearance')}>
            <Shield size={15} /> <span>Display</span>
          </button>
          <button type="button" className={section === 'account' ? 'active' : ''} onClick={() => setSection('account')}>
            <UserIcon size={15} /> <span>Account</span>
          </button>
        </nav>

        <div className="zs2-content">
          {section === 'audio' && (
            <>
              <div className="zs2-group">
                <p className="zs2-group-label">EQUALIZER</p>
                <div className="zs2-card">
                  <div className="zs2-eq-top">
                    <div className="zs2-copy">
                      <strong>10-Band Equalizer</strong>
                      <small>Live Web Audio frequency control</small>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.eqEnabled}
                      aria-label="Enable equalizer"
                      className={`zs2-switch ${settings.eqEnabled ? 'on' : ''}`}
                      onClick={() => onUpdateSettings({ eqEnabled: !settings.eqEnabled })}
                    >
                      <span />
                    </button>
                  </div>

                  <div className="zs2-eq-bar">
                    <button
                      type="button"
                      className="zs2-select zs2-select-btn"
                      onClick={() => setPresetPickerOpen(true)}
                      aria-haspopup="listbox"
                      aria-expanded={presetPickerOpen}
                      aria-label="Equalizer preset"
                    >
                      <span>{activePresetLabel}</span>
                      <ChevronDown size={15} />
                    </button>
                    <button type="button" className="zs2-btn-sm" onClick={resetEqualizer}>
                      <RotateCcw size={13} /> Flat
                    </button>
                  </div>

                  <div className={`zs2-eq-deck ${settings.eqEnabled ? '' : 'is-off'}`}>
                    <div className="zs2-eq-scale" aria-hidden="true">
                      <span>+12</span>
                      <span>0</span>
                      <span>-12</span>
                    </div>
                    <div className="zs2-eq-sliders">
                      <div className="zs2-eq-col is-preamp">
                        <span className="zs2-eq-val">{formatDb(settings.eqPreamp)}</span>
                        <div className="zs2-eq-slot">
                          <input
                            type="range"
                            min={-12}
                            max={12}
                            step={1}
                            value={settings.eqPreamp}
                            onChange={(e) => onUpdateSettings({ eqEnabled: true, eqPreamp: Number(e.target.value) })}
                            aria-label="Preamp"
                            className="zs2-vslider"
                          />
                        </div>
                        <span className="zs2-eq-hz">Pre</span>
                      </div>

                      <span className="zs2-eq-sep" aria-hidden="true" />

                      {VLC_EQ_BANDS.map((band, idx) => {
                        const val = settings.eqBands[idx] ?? 0
                        return (
                          <div className="zs2-eq-col" key={band.freq}>
                            <span className="zs2-eq-val">{formatDb(val)}</span>
                            <div className="zs2-eq-slot">
                              <input
                                type="range"
                                min={-12}
                                max={12}
                                step={1}
                                value={val}
                                onChange={(e) => handleBandChange(idx, Number(e.target.value))}
                                aria-label={`${band.label} band`}
                                className="zs2-vslider"
                              />
                            </div>
                            <span className="zs2-eq-hz">{band.label}</span>
                          </div>
                        )
                      })}
                    </div>

                    <div className="zs2-row" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                      <div className="zs2-copy">
                        <strong>Bass Booster</strong>
                        <small>{settings.bassBoost > 0 ? `+${settings.bassBoost} dB low-shelf studio boost` : 'Off · 85 Hz studio bass enhance'}</small>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={12}
                        step={1}
                        value={settings.bassBoost}
                        onChange={(e) => onUpdateSettings({ eqEnabled: true, bassBoost: Number(e.target.value) })}
                        aria-label="Bass Booster"
                        style={{ width: 130, accentColor: '#00e65a' }}
                      />
                    </div>

                    <div className="zs2-row">
                      <div className="zs2-copy">
                        <strong>Live Visualizer</strong>
                        <small>Real-time frequency spectrum bars in Equalizer</small>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={settings.visualizerEnabled}
                        aria-label="Live Visualizer"
                        className={`zs2-switch ${settings.visualizerEnabled ? 'on' : ''}`}
                        onClick={() => onUpdateSettings({ visualizerEnabled: !settings.visualizerEnabled })}
                      >
                        <span />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="zs2-group">
                <p className="zs2-group-label">STREAMING QUALITY</p>
                <div className="zs2-card">
                  <div className="zs2-row zs2-row-stack">
                    <div className="zs2-copy">
                      <strong>Audio Quality</strong>
                      <small>Bitrate for music and podcasts</small>
                    </div>
                    <div className="zs2-seg zs2-seg-4">
                      {STREAMING_QUALITIES.map((item) => (
                        <button
                          type="button"
                          key={item.id}
                          className={settings.streamingQuality === item.id ? 'active' : ''}
                          onClick={() => selectQuality(item.id)}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="zs2-row">
                    <div className="zs2-copy">
                      <strong>Data Saver</strong>
                      <small>Low bitrate (96 kbps) on mobile data</small>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.dataSaver}
                      aria-label="Data Saver"
                      className={`zs2-switch ${settings.dataSaver ? 'on' : ''}`}
                      onClick={() => {
                        const next = !settings.dataSaver
                        onUpdateSettings({ dataSaver: next, streamingQuality: next ? 'low' : 'high' })
                      }}
                    >
                      <span />
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {section === 'playback' && (
            <div className="zs2-group">
              <p className="zs2-group-label">PLAYBACK CONTROLS</p>
              <div className="zs2-card">
                <div className="zs2-row zs2-row-stack">
                  <div className="zs2-copy">
                    <strong>Playback Speed</strong>
                    <small>Adjust speed for podcasts or study</small>
                  </div>
                  <div className="zs2-seg zs2-seg-5">
                    {SPEED_OPTIONS.map((rate) => (
                      <button
                        type="button"
                        key={rate}
                        className={settings.playbackSpeed === rate ? 'active' : ''}
                        onClick={() => onUpdateSettings({ playbackSpeed: rate })}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="zs2-row zs2-row-stack">
                  <div className="zs2-copy">
                    <strong>
                      Sleep Timer
                      {sleepTimerMode !== 'off' && (
                        <em className="zs2-pill-live">
                          {sleepTimerMode === 'track-end'
                            ? 'End of track'
                            : sleepSecondsLeft !== null
                              ? formatCountdown(sleepSecondsLeft)
                              : `${sleepTimerMode}m`}
                        </em>
                      )}
                    </strong>
                    <small>Pause automatically after timer ends</small>
                  </div>
                  <div className="zs2-seg zs2-seg-6">
                    {SLEEP_OPTIONS.map((opt) => (
                      <button
                        type="button"
                        key={opt.id}
                        className={sleepTimerMode === opt.id ? 'active' : ''}
                        onClick={() => onChangeSleepTimer(opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="zs2-row">
                  <div className="zs2-copy">
                    <strong>Crossfade</strong>
                    <small>Fade out smoothly between songs</small>
                  </div>
                  <div className="zs2-slider-inline">
                    <input
                      type="range"
                      min={0}
                      max={12}
                      step={1}
                      value={settings.crossfadeSeconds}
                      onChange={(e) => onUpdateSettings({ crossfadeSeconds: Number(e.target.value) })}
                      aria-label="Crossfade seconds"
                    />
                    <span>{settings.crossfadeSeconds === 0 ? 'Off' : `${settings.crossfadeSeconds}s`}</span>
                  </div>
                </div>

                <div className="zs2-row">
                  <div className="zs2-copy">
                    <strong>Autoplay</strong>
                    <small>Continue with similar songs after queue</small>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.autoplay}
                    aria-label="Autoplay"
                    className={`zs2-switch ${settings.autoplay ? 'on' : ''}`}
                    onClick={() => onUpdateSettings({ autoplay: !settings.autoplay })}
                  >
                    <span />
                  </button>
                </div>

                <div className="zs2-row">
                  <div className="zs2-copy">
                    <strong>Normalize Volume</strong>
                    <small>Consistent loudness across all tracks</small>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.normalizeVolume}
                    aria-label="Normalize volume"
                    className={`zs2-switch ${settings.normalizeVolume ? 'on' : ''}`}
                    onClick={() => onUpdateSettings({ normalizeVolume: !settings.normalizeVolume })}
                  >
                    <span />
                  </button>
                </div>
              </div>
            </div>
          )}

          {section === 'appearance' && (
            <>
              <div className="zs2-group">
                <p className="zs2-group-label">LYRICS &amp; DISPLAY</p>
                <div className="zs2-card">
                  <div className="zs2-row zs2-row-stack">
                    <div className="zs2-copy">
                      <strong>Lyrics Size</strong>
                      <small>Text size for synced lyrics</small>
                    </div>
                    <div className="zs2-seg zs2-seg-3">
                      {(['compact', 'standard', 'large'] as LyricsSize[]).map((size) => (
                        <button
                          type="button"
                          key={size}
                          className={settings.lyricsSize === size ? 'active' : ''}
                          onClick={() => onUpdateSettings({ lyricsSize: size })}
                        >
                          {size.charAt(0).toUpperCase() + size.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="zs2-group">
                <p className="zs2-group-label">PRIVACY</p>
                <div className="zs2-card">
                  <div className="zs2-row">
                    <div className="zs2-copy">
                      <strong>Private Session</strong>
                      <small>Pause saving plays to Recently Played</small>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.privateSession}
                      aria-label="Private session"
                      className={`zs2-switch ${settings.privateSession ? 'on' : ''}`}
                      onClick={() => onUpdateSettings({ privateSession: !settings.privateSession })}
                    >
                      <span />
                    </button>
                  </div>

                  <div className="zs2-row">
                    <div className="zs2-copy">
                      <strong>Daily Music Reminders</strong>
                      <small>One gentle daily notification for new hits &amp; your Vibe</small>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.dailyReminders}
                      aria-label="Daily music reminders"
                      className={`zs2-switch ${settings.dailyReminders ? 'on' : ''}`}
                      onClick={() => {
                        const next = !settings.dailyReminders
                        onUpdateSettings({ dailyReminders: next })
                        void syncDailyReminderNotification(next).then((ok) => {
                          if (next && !ok) {
                            onToast('Enable notifications in your device settings to receive daily reminders.')
                          } else {
                            onToast(next ? 'Daily Zite reminders enabled' : 'Daily reminders turned off')
                          }
                        })
                      }}
                    >
                      <span />
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {section === 'account' && (
            <>
              <div className="zs2-group">
                <p className="zs2-group-label">PROFILE &amp; PLAN</p>
                <div className="zs2-card">
                  <div className="zs2-profile-row">
                    <span className="zs2-avatar">
                      {profile.avatar ? <img src={profile.avatar} alt={profile.displayName} /> : initial}
                    </span>
                    <div className="zs2-profile-copy">
                      <strong>{profile.displayName}</strong>
                      <small>@{profile.handle} · {user.email}</small>
                    </div>
                  </div>
                  <div className="zs2-profile-btns">
                    <button type="button" className="zs2-btn-sm" onClick={onOpenProfile}>Edit Profile</button>
                    <button type="button" className="zs2-btn-sm accent" onClick={onOpenPremium}>
                      <Crown size={13} /> {isPremium ? 'Zite Premium' : 'Upgrade Plan'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="zs2-group">
                <p className="zs2-group-label">STORAGE &amp; SECURITY</p>
                <div className="zs2-card">
                  <button type="button" className="zs2-link-row" onClick={onClearHistory}>
                    <span className="zs2-copy">
                      <strong>Clear Listening History</strong>
                      <small>{stats.recent} recent plays</small>
                    </span>
                    <Trash2 size={15} />
                  </button>
                  <button type="button" className="zs2-link-row" onClick={onClearLyricsCache}>
                    <span className="zs2-copy">
                      <strong>Clear Lyrics Cache</strong>
                      <small>Refresh synced lyrics on next play</small>
                    </span>
                    <RotateCcw size={15} />
                  </button>
                  <button type="button" className="zs2-link-row" onClick={onClearDownloads}>
                    <span className="zs2-copy">
                      <strong>Clear Saved Downloads</strong>
                      <small>{stats.downloads} offline tracks</small>
                    </span>
                    <Trash2 size={15} />
                  </button>
                  <button type="button" className="zs2-link-row" onClick={handlePasswordReset} disabled={sendingReset}>
                    <span className="zs2-copy">
                      <strong>{sendingReset ? 'Sending reset email…' : 'Change Password'}</strong>
                      <small>Email link to {user.email}</small>
                    </span>
                    <KeyRound size={15} />
                  </button>
                  <button type="button" className="zs2-link-row is-danger" onClick={onSignOut}>
                    <span className="zs2-copy">
                      <strong>Sign Out</strong>
                      <small>Sign out of Zite on this device</small>
                    </span>
                    <span className="zs2-danger-icons"><LogOut size={15} /><ChevronRight size={15} /></span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      {presetPickerOpen && (
        <div
          className="zs2-picker-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Choose Equalizer Preset"
          onClick={() => setPresetPickerOpen(false)}
        >
          <div className="zs2-picker-sheet" onClick={(e) => e.stopPropagation()}>
            <span className="zs2-picker-handle" aria-hidden="true" />
            <div className="zs2-picker-head">
              <div>
                <strong>Equalizer Preset</strong>
                <small>Tune Zite&apos;s 10-band sound profile</small>
              </div>
              <button
                type="button"
                className="zs2-picker-close"
                onClick={() => setPresetPickerOpen(false)}
                aria-label="Close presets"
              >
                <X size={16} />
              </button>
            </div>
            <div className="zs2-picker-list" role="listbox" aria-label="Equalizer presets">
              {Object.entries(VLC_EQ_PRESETS).map(([id, item]) => {
                const selected = settings.eqPreset === id
                return (
                  <button
                    key={id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`zs2-picker-opt ${selected ? 'selected' : ''}`}
                    onClick={() => {
                      handlePresetChange(id as EqPresetId)
                      setPresetPickerOpen(false)
                    }}
                  >
                    <span className="zs2-picker-label">{item.label}</span>
                    <span className="zs2-picker-radio" aria-hidden="true">
                      <i />
                    </span>
                  </button>
                )
              })}
              {settings.eqPreset === 'custom' && (
                <button
                  type="button"
                  role="option"
                  aria-selected="true"
                  className="zs2-picker-opt selected"
                  onClick={() => setPresetPickerOpen(false)}
                >
                  <span className="zs2-picker-label">Custom</span>
                  <span className="zs2-picker-radio" aria-hidden="true">
                    <i />
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
