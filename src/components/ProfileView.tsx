import { useState, type ChangeEvent, type FormEvent, type SyntheticEvent } from 'react'
import {
  BadgeCheck,
  Camera,
  Check,
  Edit3,
  Heart,
  ListMusic,
  MapPin,
  Mic2,
  Play,
  Share2,
  Trash2,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react'
import type { AuthUser } from '../auth'
import type { Track } from '../data/tracks'
import type { BannerTheme, UserProfile } from '../profile'

const BANNER_OPTIONS: { id: BannerTheme; label: string }[] = [
  { id: 'emerald', label: 'Zite Emerald' },
  { id: 'midnight', label: 'Midnight Ocean' },
  { id: 'sunset', label: 'Afro Sunset' },
  { id: 'royal', label: 'Royal Violet' },
]

function resizeAvatarImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read image'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Invalid image'))
      img.onload = () => {
        const size = 480
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(typeof reader.result === 'string' ? reader.result : '')
          return
        }
        const minSide = Math.min(img.width, img.height)
        const sx = (img.width - minSide) / 2
        const sy = (img.height - minSide) / 2
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
        resolve(canvas.toDataURL('image/jpeg', 0.86))
      }
      if (typeof reader.result === 'string') img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

type Props = {
  user: AuthUser
  profile: UserProfile
  customTracks: Track[]
  likedTracks: Track[]
  playlists: string[]
  playlistTracks: Record<string, number[]>
  recentCount: number
  onSaveProfile: (next: UserProfile) => void
  onPlayTrack: (track: Track) => void
  onPlayCollection: (list: Track[]) => void
  onRemoveCustomTrack: (id: number) => void
  onOpenPlaylist: (name: string) => void
  onGoUpload: () => void
  onToast: (message: string) => void
  coverFallback: (event: SyntheticEvent<HTMLImageElement>) => void
}

export default function ProfileView({
  user,
  profile,
  customTracks,
  likedTracks,
  playlists,
  playlistTracks,
  recentCount,
  onSaveProfile,
  onPlayTrack,
  onPlayCollection,
  onRemoveCustomTrack,
  onOpenPlaylist,
  onGoUpload,
  onToast,
  coverFallback,
}: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<UserProfile>(profile)
  const [tab, setTab] = useState<'releases' | 'playlists' | 'liked'>('releases')

  const openEdit = () => {
    setDraft(profile)
    setEditing(true)
  }

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const dataUrl = await resizeAvatarImage(file)
      setDraft((prev) => ({ ...prev, avatar: dataUrl }))
    } catch {
      onToast('Could not load that image. Try a JPG or PNG.')
    }
  }

  const handleSave = (event: FormEvent) => {
    event.preventDefault()
    const cleanName = draft.displayName.trim() || user.name || 'Zite Listener'
    const cleanHandle = draft.handle.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 24) || 'ziteuser'
    onSaveProfile({
      ...draft,
      displayName: cleanName.slice(0, 50),
      handle: cleanHandle,
      bio: draft.bio.trim().slice(0, 180),
      location: draft.location.trim().slice(0, 50),
    })
    setEditing(false)
    onToast('Profile updated!')
  }

  const handleShare = async () => {
    const shareText = `Listen to ${profile.displayName} (@${profile.handle}) on Zite — ${window.location.origin}/profile`
    try {
      if (navigator.share) {
        await navigator.share({ title: `${profile.displayName} on Zite`, text: shareText, url: `${window.location.origin}/profile` })
        return
      }
      await navigator.clipboard.writeText(shareText)
      onToast('Profile link copied to clipboard!')
    } catch {
      onToast(`@${profile.handle} · ${window.location.origin}/profile`)
    }
  }

  const initial = (profile.displayName || user.name || 'Z').trim().charAt(0).toUpperCase() || 'Z'

  return (
    <section className="profile-view">
      <div className={`profile-hero banner-${profile.banner}`}>
        <div className="profile-hero-inner">
          <div className="profile-avatar-lg">
            {profile.avatar ? (
              <img src={profile.avatar} alt={profile.displayName} />
            ) : (
              <span>{initial}</span>
            )}
          </div>
          <div className="profile-identity">
            <span className="profile-role-pill">
              {profile.role === 'creator' ? <BadgeCheck size={14} /> : <UserIcon size={13} />}
              {profile.role === 'creator' ? 'Zite Artist & Creator' : 'Zite Listener'}
            </span>
            <h1>{profile.displayName}</h1>
            <p className="profile-handle">
              @{profile.handle}
              {profile.location && (
                <>
                  {' · '}
                  <MapPin size={12} style={{ display: 'inline', verticalAlign: '-2px' }} /> {profile.location}
                </>
              )}
            </p>
            {profile.bio && <p className="profile-bio">{profile.bio}</p>}
            <div className="profile-hero-actions">
              <button type="button" className="promo-primary" onClick={onGoUpload}>
                <Upload size={15} /> Upload Song
              </button>
              <button type="button" className="promo-secondary" onClick={openEdit}>
                <Edit3 size={14} /> Edit Profile
              </button>
              <button type="button" className="promo-secondary" onClick={() => void handleShare()}>
                <Share2 size={14} /> Share
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="profile-stats">
        <div className="profile-stat">
          <strong>{customTracks.length}</strong>
          <span>Releases</span>
        </div>
        <div className="profile-stat">
          <strong>{playlists.length}</strong>
          <span>Playlists</span>
        </div>
        <div className="profile-stat">
          <strong>{likedTracks.length}</strong>
          <span>Liked Songs</span>
        </div>
        <div className="profile-stat">
          <strong>{recentCount}</strong>
          <span>Played</span>
        </div>
      </div>

      <div className="profile-tabs" role="tablist" aria-label="Profile sections">
        <button type="button" role="tab" aria-selected={tab === 'releases'} className={tab === 'releases' ? 'active' : ''} onClick={() => setTab('releases')}>
          My Releases ({customTracks.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'playlists'} className={tab === 'playlists' ? 'active' : ''} onClick={() => setTab('playlists')}>
          Playlists ({playlists.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'liked'} className={tab === 'liked' ? 'active' : ''} onClick={() => setTab('liked')}>
          Liked ({likedTracks.length})
        </button>
      </div>

      {tab === 'releases' && (
        <div className="profile-section">
          {customTracks.length > 0 ? (
            <>
              <div className="section-heading">
                <h2>Uploaded Releases</h2>
                <button type="button" onClick={() => onPlayCollection(customTracks)}>Play all</button>
              </div>
              <div className="upload-list">
                {customTracks.map((t) => (
                  <div className="upload-row" key={t.id}>
                    <button type="button" className="upload-row-main" onClick={() => onPlayTrack(t)}>
                      <img src={t.cover} onError={coverFallback} alt="" />
                      <span>
                        <strong>{t.title}</strong>
                        <small>
                          {t.artist} · {t.subgenre || t.genre}
                          {t.lyrics ? ' · Lyrics' : ''}
                        </small>
                      </span>
                    </button>
                    {t.lyrics && <span className="lyrics-mini-tag" title="Has lyrics"><Mic2 size={12} /></span>}
                    <span className="upload-dur">{t.duration}</span>
                    <button type="button" className="icon-button subtle" onClick={() => onRemoveCustomTrack(t.id)} aria-label={`Remove ${t.title}`}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="empty-state">
              <div><Upload size={24} /></div>
              <h3>Publish your first song on Zite</h3>
              <p>Upload your audio, cover art, and synced lyrics to build your artist catalogue just like Spotify and Audiomack.</p>
              <button type="button" className="promo-primary" style={{ marginTop: 14 }} onClick={onGoUpload}>
                <Upload size={15} /> Upload a Song
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'playlists' && (
        <div className="profile-section">
          <div className="mood-grid">
            {playlists.map((pl) => {
              const count = (playlistTracks[pl] || []).length
              return (
                <button type="button" className="mood-card" key={pl} onClick={() => onOpenPlaylist(pl)}>
                  <ListMusic size={20} style={{ color: '#00e65a', marginBottom: 6 }} />
                  <strong>{pl}</strong>
                  <span>{count} {count === 1 ? 'song' : 'songs'}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {tab === 'liked' && (
        <div className="profile-section">
          {likedTracks.length > 0 ? (
            <div className="upload-list">
              {likedTracks.slice(0, 20).map((t) => (
                <div className="upload-row" key={t.id}>
                  <button type="button" className="upload-row-main" onClick={() => onPlayTrack(t)}>
                    <img src={t.cover} onError={coverFallback} alt="" />
                    <span><strong>{t.title}</strong><small>{t.artist} · {t.genre || t.category}</small></span>
                  </button>
                  <button type="button" className="icon-button subtle" onClick={() => onPlayTrack(t)} aria-label={`Play ${t.title}`}>
                    <Play size={15} fill="currentColor" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <div><Heart size={24} /></div>
              <h3>No liked songs yet</h3>
              <p>Tap the heart on any song you love and it will show up on your profile.</p>
            </div>
          )}
        </div>
      )}

      {editing && (
        <div className="modal-scrim" onClick={(event) => { if (event.target === event.currentTarget) setEditing(false) }}>
          <form className="modal-card profile-edit-modal" onSubmit={handleSave}>
            <div className="profile-modal-head">
              <h3>Edit Profile</h3>
              <button type="button" className="icon-button subtle" onClick={() => setEditing(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <div className="profile-avatar-picker">
              <div className="profile-avatar-preview">
                {draft.avatar ? <img src={draft.avatar} alt="" /> : <span>{(draft.displayName || 'Z').charAt(0).toUpperCase()}</span>}
              </div>
              <div className="profile-avatar-btns">
                <label className="promo-secondary" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Camera size={14} /> Change Photo
                  <input type="file" accept="image/*" onChange={(e) => void handleAvatarChange(e)} style={{ display: 'none' }} />
                </label>
                {draft.avatar && (
                  <button type="button" className="modal-ghost" onClick={() => setDraft((p) => ({ ...p, avatar: '' }))}>
                    Remove
                  </button>
                )}
              </div>
            </div>

            <label className="upload-field">
              <span>Display Name</span>
              <input value={draft.displayName} onChange={(e) => setDraft((p) => ({ ...p, displayName: e.target.value }))} maxLength={50} placeholder="Your artist or display name" />
            </label>

            <label className="upload-field">
              <span>Username (@handle)</span>
              <input value={draft.handle} onChange={(e) => setDraft((p) => ({ ...p, handle: e.target.value }))} maxLength={24} placeholder="yourhandle" />
            </label>

            <label className="upload-field">
              <span>Account Type</span>
              <select value={draft.role} onChange={(e) => setDraft((p) => ({ ...p, role: e.target.value === 'listener' ? 'listener' : 'creator' }))}>
                <option value="creator">Artist / Creator (Upload music &amp; lyrics)</option>
                <option value="listener">Listener</option>
              </select>
            </label>

            <label className="upload-field">
              <span>Location</span>
              <input value={draft.location} onChange={(e) => setDraft((p) => ({ ...p, location: e.target.value }))} maxLength={50} placeholder="e.g. Lagos, Nigeria" />
            </label>

            <label className="upload-field">
              <span>Bio</span>
              <textarea
                rows={3}
                value={draft.bio}
                onChange={(e) => setDraft((p) => ({ ...p, bio: e.target.value }))}
                maxLength={180}
                placeholder="Tell listeners about your sound, playlists, or ministry…"
              />
            </label>

            <div className="upload-field">
              <span>Cover Style</span>
              <div className="genre-picker-chips">
                {BANNER_OPTIONS.map((opt) => (
                  <button
                    type="button"
                    key={opt.id}
                    className={`genre-pill ${draft.banner === opt.id ? 'active' : ''}`}
                    onClick={() => setDraft((p) => ({ ...p, banner: opt.id }))}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="modal-actions">
              <button type="button" className="modal-ghost" onClick={() => setEditing(false)}>Cancel</button>
              <button type="submit" className="modal-primary"><Check size={15} /> Save Profile</button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
