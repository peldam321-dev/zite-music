import { useEffect, useMemo, useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react'
import {
  Bookmark,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Folder,
  FolderPlus,
  Heart,
  ListMusic,
  MapPin,
  Mic2,
  Pin,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { getArtistPhoto } from '../data/artistPhotos'
import {
  FEATURED_EVENTS_AND_VENUES,
  loadLibraryExtras,
  saveLibraryExtras,
  type LibraryEvent,
  type LibraryExtras,
  type LibraryFolder,
} from '../data/libraryStore'
import { PODCAST_SHOWS, podcastEpisodesForShow, type PodcastShow } from '../data/podcasts'
import type { Track } from '../data/tracks'
import type { UserProfile } from '../profile'

type LibraryFilter = 'all' | 'playlists' | 'podcasts' | 'artists' | 'events'

type ActiveSheet =
  | null
  | 'create-menu'
  | 'collab'
  | 'blend'
  | 'folder'
  | 'add-artists'
  | 'add-podcasts'
  | 'add-events'
  | 'import-music'

type ArtistEntry = {
  name: string
  cover: string
  tracks: Track[]
}

type BlendTaste = 'afrobeats' | 'gospel' | 'chill' | 'global'

const BLEND_TASTES: Array<{ id: BlendTaste; label: string }> = [
  { id: 'afrobeats', label: 'Afrobeats & Party' },
  { id: 'gospel', label: 'Gospel & Worship' },
  { id: 'chill', label: 'Chill & R&B' },
  { id: 'global', label: 'Global Hits' },
]

function BlendLogoIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="9.2" cy="12" r="5.6" stroke="currentColor" strokeWidth="2" />
      <circle cx="14.8" cy="12" r="5.6" stroke="currentColor" strokeWidth="2" />
    </svg>
  )
}

function formatAudioDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '3:30'
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

function probeDuration(url: string): Promise<string> {
  return new Promise((resolve) => {
    const audio = new Audio(url)
    const done = () => resolve(formatAudioDuration(audio.duration))
    const timer = window.setTimeout(() => resolve('3:30'), 2200)
    audio.addEventListener('loadedmetadata', () => {
      window.clearTimeout(timer)
      done()
    })
    audio.addEventListener('error', () => {
      window.clearTimeout(timer)
      resolve('3:30')
    })
  })
}

function createUniqueId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`
}

type Props = {
  userId: string
  profile: UserProfile
  playlists: string[]
  playlistSongs: (name: string) => Track[]
  likedCount: number
  allTracks: Track[]
  recentTracks: Track[]
  likedTracks: Track[]
  onOpenLiked: () => void
  onOpenPlaylist: (name: string) => void
  onCreatePlaylist: () => void
  onCreateNamedPlaylist: (name: string, trackIds?: number[], toastMessage?: string) => boolean
  onImportLocalTracks: (imported: Track[]) => void
  onOpenCreatorStudio: () => void
  onOpenProfile: () => void
  onPlayTrack: (track: Track) => void
  onOpenPodcast: (showId: string) => void
  onSearchArtist: (artistName: string) => void
  onToast: (message: string) => void
  coverFallback: (event: SyntheticEvent<HTMLImageElement>) => void
}

export default function LibraryView({
  userId,
  profile,
  playlists,
  playlistSongs,
  likedCount,
  allTracks,
  recentTracks,
  likedTracks,
  onOpenLiked,
  onOpenPlaylist,
  onCreatePlaylist,
  onCreateNamedPlaylist,
  onImportLocalTracks,
  onOpenCreatorStudio,
  onOpenProfile,
  onPlayTrack: _onPlayTrack,
  onOpenPodcast,
  onSearchArtist,
  onToast,
  coverFallback,
}: Props) {
  const [filter, setFilter] = useState<LibraryFilter>('all')
  const [showSearch, setShowSearch] = useState(false)
  const [libQuery, setLibQuery] = useState('')
  const [sheet, setSheet] = useState<ActiveSheet>(null)
  const [sheetSearch, setSheetSearch] = useState('')
  const [expandedFolderId, setExpandedFolderId] = useState<string | null>(null)

  const [extras, setExtras] = useState<LibraryExtras>(() => loadLibraryExtras(userId))

  // Collaborative Playlist form
  const [collabName, setCollabName] = useState('')
  const [collabFriend, setCollabFriend] = useState('')
  const [collabError, setCollabError] = useState('')

  // Blend form
  const [blendFriend, setBlendFriend] = useState('')
  const [blendTaste, setBlendTaste] = useState<BlendTaste>('afrobeats')
  const [blendError, setBlendError] = useState('')

  // Folder form
  const [folderName, setFolderName] = useState('')
  const [folderSelection, setFolderSelection] = useState<string[]>([])
  const [folderError, setFolderError] = useState('')

  // Custom Event / Venue form
  const [eventTitle, setEventTitle] = useState('')
  const [eventVenue, setEventVenue] = useState('')
  const [eventCity, setEventCity] = useState('')
  const [eventDate, setEventDate] = useState('')

  // Import state
  const [importing, setImporting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    saveLibraryExtras(userId, extras)
  }, [userId, extras])

  useEffect(() => {
    if (!sheet) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheet(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheet])

  const openSheet = (next: ActiveSheet) => {
    setSheetSearch('')
    setCollabError('')
    setBlendError('')
    setFolderError('')
    setSheet(next)
  }

  const toggleFilter = (next: Exclude<LibraryFilter, 'all'>) => {
    setFilter((current) => (current === next ? 'all' : next))
  }

  // Build full catalog artist directory for both Library display & Add Artists sheet
  const allCatalogArtists = useMemo<ArtistEntry[]>(() => {
    const byArtist = new Map<string, ArtistEntry>()
    const seedOrder = [...likedTracks, ...recentTracks, ...allTracks]
    for (const track of seedOrder) {
      const name = track.artist.trim()
      if (!name) continue
      const existing = byArtist.get(name)
      if (existing) {
        if (!existing.tracks.some((t) => t.id === track.id)) {
          existing.tracks.push(track)
        }
      } else {
        byArtist.set(name, { name, cover: getArtistPhoto(name, track.cover), tracks: [track] })
      }
    }
    return [...byArtist.values()]
  }, [likedTracks, recentTracks, allTracks])

  // Followed artists appear first (pinned), followed by curated catalog artists
  const artists = useMemo<ArtistEntry[]>(() => {
    const followedSet = new Set(extras.followedArtists)
    const followed = allCatalogArtists.filter((a) => followedSet.has(a.name))
    const rest = allCatalogArtists.filter((a) => !followedSet.has(a.name))
    return [...followed, ...rest].slice(0, 24)
  }, [allCatalogArtists, extras.followedArtists])

  // Followed podcasts appear first
  const orderedPodcasts = useMemo<PodcastShow[]>(() => {
    const followedSet = new Set(extras.followedPodcastIds)
    const isFollowed = (show: PodcastShow) => podcastEpisodesForShow(show.id).some((ep) => followedSet.has(ep.id))
    const followed = PODCAST_SHOWS.filter(isFollowed)
    const rest = PODCAST_SHOWS.filter((show) => !isFollowed(show))
    return [...followed, ...rest]
  }, [extras.followedPodcastIds])

  const q = libQuery.trim().toLowerCase()
  const visiblePlaylists = useMemo(
    () => (q ? playlists.filter((name) => name.toLowerCase().includes(q)) : playlists),
    [playlists, q],
  )
  const visibleFolders = useMemo(
    () =>
      q
        ? extras.folders.filter(
            (f) =>
              f.name.toLowerCase().includes(q) ||
              f.playlists.some((p) => p.toLowerCase().includes(q)),
          )
        : extras.folders,
    [extras.folders, q],
  )
  const visibleArtists = useMemo(
    () => (q ? artists.filter((a) => a.name.toLowerCase().includes(q)) : artists),
    [artists, q],
  )
  const visiblePodcasts = useMemo<PodcastShow[]>(
    () =>
      q
        ? orderedPodcasts.filter(
            (show) =>
              show.name.toLowerCase().includes(q) ||
              show.host.toLowerCase().includes(q) ||
              show.organization.toLowerCase().includes(q) ||
              show.category.toLowerCase().includes(q) ||
              show.region.toLowerCase().includes(q),
          )
        : orderedPodcasts,
    [orderedPodcasts, q],
  )
  const visibleEvents = useMemo(
    () =>
      q
        ? extras.savedEvents.filter(
            (ev) =>
              ev.title.toLowerCase().includes(q) ||
              ev.venue.toLowerCase().includes(q) ||
              ev.city.toLowerCase().includes(q),
          )
        : extras.savedEvents,
    [extras.savedEvents, q],
  )

  const toggleFollowArtist = (artistName: string) => {
    setExtras((prev) => {
      const exists = prev.followedArtists.includes(artistName)
      const followedArtists = exists
        ? prev.followedArtists.filter((a) => a !== artistName)
        : [artistName, ...prev.followedArtists]
      onToast(exists ? `Removed ${artistName} from Your Library` : `Added ${artistName} to Your Library`)
      return { ...prev, followedArtists }
    })
  }

  const toggleFollowPodcast = (show: PodcastShow) => {
    const episodeIds = podcastEpisodesForShow(show.id).map((ep) => ep.id)
    setExtras((prev) => {
      const exists = episodeIds.some((id) => prev.followedPodcastIds.includes(id))
      const followedPodcastIds = exists
        ? prev.followedPodcastIds.filter((id) => !episodeIds.includes(id))
        : [...episodeIds, ...prev.followedPodcastIds]
      onToast(exists ? `Removed ${show.name}` : `Added ${show.name} to Your Library`)
      return { ...prev, followedPodcastIds }
    })
  }

  const toggleSaveEvent = (ev: LibraryEvent) => {
    setExtras((prev) => {
      const exists = prev.savedEvents.some((item) => item.id === ev.id)
      const savedEvents = exists
        ? prev.savedEvents.filter((item) => item.id !== ev.id)
        : [ev, ...prev.savedEvents]
      onToast(exists ? `Removed “${ev.title}”` : `Saved “${ev.title}” to Your Library`)
      return { ...prev, savedEvents }
    })
  }

  const handleAddCustomEvent = () => {
    const cleanTitle = eventTitle.trim()
    const cleanVenue = eventVenue.trim()
    if (!cleanTitle || !cleanVenue) {
      onToast('Enter both an event name and a venue')
      return
    }
    const created: LibraryEvent = {
      id: createUniqueId('evt'),
      title: cleanTitle,
      venue: cleanVenue,
      city: eventCity.trim() || 'Live Venue',
      date: eventDate.trim() || 'Upcoming',
      category: 'Live Event',
    }
    setExtras((prev) => ({ ...prev, savedEvents: [created, ...prev.savedEvents] }))
    setEventTitle('')
    setEventVenue('')
    setEventCity('')
    setEventDate('')
    onToast(`Added “${cleanTitle}” to Your Library`)
  }

  const handleCreateCollab = () => {
    const name = collabName.trim()
    if (!name) {
      setCollabError('Give your collaborative playlist a name.')
      return
    }
    const inviteCode = Math.random().toString(36).slice(2, 8).toUpperCase()
    const friend = collabFriend.trim()
    const ok = onCreateNamedPlaylist(name, [], `Collaborative playlist “${name}” created`)
    if (!ok) {
      setCollabError('A playlist with that name already exists or is reserved.')
      return
    }
    setExtras((prev) => ({
      ...prev,
      playlistMeta: {
        ...prev.playlistMeta,
        [name]: {
          kind: 'collab',
          subtitle: friend ? `Collaborative · You & ${friend}` : `Collaborative · Invite #${inviteCode}`,
          inviteCode,
        },
      },
    }))
    setCollabName('')
    setCollabFriend('')
    setSheet(null)
  }

  const handleCreateBlend = () => {
    const friend = blendFriend.trim()
    if (!friend) {
      setBlendError('Enter a friend’s name to blend with.')
      return
    }
    const baseName = `Blend · ${profile.displayName.split(' ')[0] || 'You'} + ${friend}`
    const name = playlists.some((p) => p.toLowerCase() === baseName.toLowerCase())
      ? `${baseName} (${playlists.length + 1})`
      : baseName

    // Build a genuine 12-track blend mixing user's liked/recent tracks with complementary catalog tracks
    const userSeeds = [...likedTracks, ...recentTracks]
    const tasteFilter = (t: Track) => {
      const blob = `${t.genre} ${t.subgenre} ${t.mood} ${t.country}`.toLowerCase()
      if (blendTaste === 'gospel') return t.category === 'Gospel' || blob.includes('worship') || blob.includes('gospel')
      if (blendTaste === 'afrobeats') return blob.includes('afro') || blob.includes('nigeria') || blob.includes('amapiano')
      if (blendTaste === 'chill') return blob.includes('chill') || blob.includes('r&b') || blob.includes('soul') || blob.includes('quiet')
      return t.genre !== 'Podcast'
    }
    const friendPool = allTracks.filter((t) => t.genre !== 'Podcast' && tasteFilter(t))
    const fallbackPool = allTracks.filter((t) => t.genre !== 'Podcast')
    const picked: number[] = []
    const addUnique = (t: Track | undefined) => {
      if (t && !picked.includes(t.id)) picked.push(t.id)
    }

    for (let i = 0; i < 6; i += 1) {
      addUnique(userSeeds[i])
      addUnique(friendPool[i] ?? fallbackPool[i])
    }
    for (const t of [...friendPool, ...fallbackPool]) {
      if (picked.length >= 12) break
      addUnique(t)
    }

    const ok = onCreateNamedPlaylist(name, picked, `Created Blend with ${friend} (${picked.length} tracks)`)
    if (!ok) {
      setBlendError('Could not create Blend with that name. Try another.')
      return
    }
    const tasteLabel = BLEND_TASTES.find((t) => t.id === blendTaste)?.label ?? 'Mixed'
    setExtras((prev) => ({
      ...prev,
      playlistMeta: {
        ...prev.playlistMeta,
        [name]: {
          kind: 'blend',
          subtitle: `Blend · ${tasteLabel} · ${picked.length} songs`,
        },
      },
    }))
    setBlendFriend('')
    setSheet(null)
  }

  const handleCreateFolder = () => {
    const name = folderName.trim()
    if (!name) {
      setFolderError('Give your folder a name.')
      return
    }
    if (extras.folders.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
      setFolderError('You already have a folder with that name.')
      return
    }
    const created: LibraryFolder = {
      id: createUniqueId('fld'),
      name,
      playlists: folderSelection,
      createdAt: Date.now(),
    }
    setExtras((prev) => ({ ...prev, folders: [created, ...prev.folders] }))
    setFolderName('')
    setFolderSelection([])
    setSheet(null)
    onToast(`Created folder “${name}”`)
  }

  const handleDeleteFolder = (folderId: string) => {
    setExtras((prev) => ({
      ...prev,
      folders: prev.folders.filter((f) => f.id !== folderId),
    }))
    if (expandedFolderId === folderId) setExpandedFolderId(null)
    onToast('Folder removed')
  }

  const handleImportFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).filter((f) => f.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|flac)$/i.test(f.name))
    event.target.value = ''
    if (files.length === 0) {
      onToast('Select one or more audio files (.mp3, .wav, .m4a)')
      return
    }
    setImporting(true)
    try {
      const baseId = Date.now()
      const imported: Track[] = []
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i]
        const objectUrl = URL.createObjectURL(file)
        const duration = await probeDuration(objectUrl)
        const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || `Imported Track ${i + 1}`
        imported.push({
          id: baseId + i,
          title: cleanTitle,
          artist: profile.displayName || 'Local Library',
          album: 'Imported Music',
          duration,
          mood: 'Imported',
          category: 'Secular',
          genre: 'Imported',
          subgenre: 'Local File',
          country: 'Local',
          region: 'africa',
          year: new Date().getFullYear(),
          plays: 1,
          cover: '/cat-mood.jpg',
          audio: objectUrl,
        })
      }
      onImportLocalTracks(imported)
      setSheet(null)
      onToast(`Imported ${imported.length} ${imported.length === 1 ? 'track' : 'tracks'} into Zite`)
    } finally {
      setImporting(false)
    }
  }

  const copyInviteLink = (name: string, inviteCode?: string) => {
    const url = `${window.location.origin}/?collab=${encodeURIComponent(inviteCode || name)}`
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url).then(() => onToast('Invite link copied'))
    } else {
      onToast(`Share code: ${inviteCode || name}`)
    }
  }

  const initial = (profile.displayName || 'Z').trim().charAt(0).toUpperCase() || 'Z'
  const showLiked = (filter === 'all' || filter === 'playlists') && (!q || 'liked songs'.includes(q))
  const showEpisodesPinned = (filter === 'all' || filter === 'podcasts') && (!q || 'your episodes podcasts'.includes(q))

  const sq = sheetSearch.trim().toLowerCase()
  const filteredSheetArtists = useMemo(
    () => (sq ? allCatalogArtists.filter((a) => a.name.toLowerCase().includes(sq)) : allCatalogArtists),
    [allCatalogArtists, sq],
  )
  const filteredSheetPodcasts = useMemo(
    () =>
      sq
        ? PODCAST_SHOWS.filter(
            (show) =>
              show.name.toLowerCase().includes(sq) ||
              show.host.toLowerCase().includes(sq) ||
              show.organization.toLowerCase().includes(sq) ||
              show.region.toLowerCase().includes(sq),
          )
        : PODCAST_SHOWS,
    [sq],
  )

  return (
    <section className="lib-view" aria-label="Your Library">
      <header className="lib-head">
        <div className="lib-head-left">
          <button type="button" className="lib-avatar" onClick={onOpenProfile} aria-label="Open your profile">
            {profile.avatar ? <img src={profile.avatar} alt={profile.displayName} /> : <span>{initial}</span>}
          </button>
          <h1>Your Library</h1>
        </div>
        <div className="lib-head-actions">
          <button
            type="button"
            className={`lib-icon-btn ${showSearch ? 'active' : ''}`}
            onClick={() => {
              setShowSearch((open) => !open)
              if (showSearch) setLibQuery('')
            }}
            aria-label="Search Your Library"
          >
            <Search size={21} />
          </button>
          <button
            type="button"
            className={`lib-icon-btn ${sheet === 'create-menu' ? 'active' : ''}`}
            onClick={() => openSheet('create-menu')}
            aria-label="Create playlist, collaborative playlist, blend, or folder"
          >
            <Plus size={24} />
          </button>
        </div>
      </header>

      {showSearch && (
        <div className="lib-search-row">
          <Search size={16} />
          <input
            autoFocus
            value={libQuery}
            onChange={(e) => setLibQuery(e.target.value)}
            placeholder="Search playlists, folders, podcasts, artists, or events..."
            aria-label="Filter library"
          />
          {libQuery && (
            <button type="button" onClick={() => setLibQuery('')} aria-label="Clear filter">
              <X size={15} />
            </button>
          )}
        </div>
      )}

      <div className="lib-chips" role="tablist" aria-label="Filter Your Library">
        {filter !== 'all' && (
          <button
            type="button"
            className="lib-chip lib-chip-clear"
            onClick={() => setFilter('all')}
            aria-label="Clear filter"
          >
            <X size={14} />
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'playlists'}
          className={`lib-chip ${filter === 'playlists' ? 'active' : ''}`}
          onClick={() => toggleFilter('playlists')}
        >
          Playlists
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'podcasts'}
          className={`lib-chip ${filter === 'podcasts' ? 'active' : ''}`}
          onClick={() => toggleFilter('podcasts')}
        >
          Podcasts
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'artists'}
          className={`lib-chip ${filter === 'artists' ? 'active' : ''}`}
          onClick={() => toggleFilter('artists')}
        >
          Artists
        </button>
        {extras.savedEvents.length > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'events'}
            className={`lib-chip ${filter === 'events' ? 'active' : ''}`}
            onClick={() => toggleFilter('events')}
          >
            Events
          </button>
        )}
      </div>

      <div className="lib-list" role="list">
        {showLiked && (
          <button type="button" role="listitem" className="lib-row" onClick={onOpenLiked}>
            <span className="lib-thumb lib-thumb-liked">
              <Heart size={24} fill="currentColor" />
            </span>
            <span className="lib-row-copy">
              <strong>Liked Songs</strong>
              <small>
                <Pin size={12} className="lib-pin" />
                Playlist · {profile.displayName}
                {likedCount > 0 ? ` · ${likedCount} ${likedCount === 1 ? 'song' : 'songs'}` : ''}
              </small>
            </span>
          </button>
        )}

        {showEpisodesPinned && (
          <button
            type="button"
            role="listitem"
            className="lib-row"
            onClick={() => setFilter((cur) => (cur === 'podcasts' ? 'all' : 'podcasts'))}
          >
            <span className="lib-thumb lib-thumb-episodes">
              <Bookmark size={24} fill="currentColor" />
            </span>
            <span className="lib-row-copy">
              <strong>Your Episodes</strong>
              <small>
                <Pin size={12} className="lib-pin" />
                Playlist · Saved &amp; streamed episodes
              </small>
            </span>
          </button>
        )}

        {/* Saved Playlist Folders */}
        {(filter === 'all' || filter === 'playlists') &&
          visibleFolders.map((folder) => {
            const open = expandedFolderId === folder.id
            const validPlaylists = folder.playlists.filter((p) => playlists.includes(p))
            return (
              <div key={folder.id} className="lib-folder-wrap">
                <div className="lib-row lib-folder-row">
                  <button
                    type="button"
                    className="lib-folder-main"
                    onClick={() => setExpandedFolderId(open ? null : folder.id)}
                  >
                    <span className="lib-thumb lib-thumb-square lib-thumb-folder">
                      <Folder size={24} />
                    </span>
                    <span className="lib-row-copy">
                      <strong>{folder.name}</strong>
                      <small>
                        Folder · {validPlaylists.length} {validPlaylists.length === 1 ? 'playlist' : 'playlists'}
                      </small>
                    </span>
                    {open ? <ChevronDown size={17} className="lib-chevron" /> : <ChevronRight size={17} className="lib-chevron" />}
                  </button>
                  <button
                    type="button"
                    className="lib-row-mini-btn"
                    onClick={() => handleDeleteFolder(folder.id)}
                    aria-label={`Remove folder ${folder.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                {open && (
                  <div className="lib-folder-children">
                    {validPlaylists.length > 0 ? (
                      validPlaylists.map((pl) => (
                        <button
                          key={`${folder.id}-${pl}`}
                          type="button"
                          className="lib-folder-child"
                          onClick={() => onOpenPlaylist(pl)}
                        >
                          <ListMusic size={15} />
                          <span>{pl}</span>
                          <ChevronRight size={14} />
                        </button>
                      ))
                    ) : (
                      <small className="lib-folder-empty">No playlists in this folder yet.</small>
                    )}
                  </div>
                )}
              </div>
            )
          })}

        {(filter === 'all' || filter === 'playlists') &&
          visiblePlaylists.map((playlist) => {
            const songs = playlistSongs(playlist)
            const meta = extras.playlistMeta[playlist]
            return (
              <div key={`pl-${playlist}`} role="listitem" className="lib-row lib-row-with-action">
                <button
                  type="button"
                  className="lib-row-main"
                  onClick={() => onOpenPlaylist(playlist)}
                >
                  <span
                    className={`lib-thumb ${
                      meta?.kind === 'blend'
                        ? 'lib-thumb-blend'
                        : meta?.kind === 'collab'
                          ? 'lib-thumb-collab'
                          : 'lib-thumb-square'
                    }`}
                  >
                    {songs[0] ? (
                      <img src={songs[0].cover} onError={coverFallback} alt="" loading="lazy" decoding="async" />
                    ) : meta?.kind === 'blend' ? (
                      <BlendLogoIcon />
                    ) : meta?.kind === 'collab' ? (
                      <Users size={22} />
                    ) : (
                      <ListMusic size={22} />
                    )}
                  </span>
                  <span className="lib-row-copy">
                    <strong>{playlist}</strong>
                    <small>{meta?.subtitle || `Playlist · ${profile.displayName}`}</small>
                  </span>
                </button>
                {meta?.kind === 'collab' && (
                  <button
                    type="button"
                    className="lib-row-mini-btn"
                    onClick={() => copyInviteLink(playlist, meta.inviteCode)}
                    aria-label={`Copy invite link for ${playlist}`}
                    title="Copy invite link"
                  >
                    <Copy size={14} />
                  </button>
                )}
              </div>
            )
          })}

        {(filter === 'all' || filter === 'artists') &&
          visibleArtists.map((artist, idx) => {
            const isFollowed = extras.followedArtists.includes(artist.name)
            return (
              <button
                type="button"
                role="listitem"
                key={`artist-${artist.name}`}
                className="lib-row"
                onClick={() => onSearchArtist(artist.name)}
              >
                <span className="lib-thumb lib-thumb-circle">
                  <img src={artist.cover} onError={coverFallback} alt={artist.name} loading="lazy" decoding="async" />
                </span>
                <span className="lib-row-copy">
                  <strong>{artist.name}</strong>
                  <small>
                    {(isFollowed || (idx === 0 && filter === 'all')) && <Pin size={12} className="lib-pin" />}
                    {isFollowed ? 'Artist · Following' : 'Artist'}
                  </small>
                </span>
              </button>
            )
          })}

        {(filter === 'podcasts' || filter === 'all') &&
          (filter === 'podcasts' ? visiblePodcasts : visiblePodcasts.slice(0, 4)).map((show) => {
            const episodeIds = podcastEpisodesForShow(show.id).map((ep) => ep.id)
            const isFollowed = episodeIds.some((id) => extras.followedPodcastIds.includes(id))
            return (
              <button
                type="button"
                role="listitem"
                key={`pod-${show.id}`}
                className="lib-row"
                onClick={() => onOpenPodcast(show.id)}
              >
                <span className="lib-thumb lib-thumb-square">
                  <img src={show.cover} onError={coverFallback} alt="" loading="lazy" decoding="async" />
                </span>
                <span className="lib-row-copy">
                  <strong>{show.name}</strong>
                  <small>
                    <Mic2 size={11} className="lib-pin" />
                    Podcast{isFollowed ? ' · Following' : ''} · {show.region} · {show.host}
                  </small>
                </span>
                <span className="lib-row-play" aria-hidden="true">
                  <ChevronRight size={15} />
                </span>
              </button>
            )
          })}

        {/* Saved Events & Venues */}
        {(filter === 'all' || filter === 'events') &&
          visibleEvents.map((ev) => (
            <div key={ev.id} role="listitem" className="lib-row lib-row-with-action">
              <div className="lib-row-main">
                <span className="lib-thumb lib-thumb-square lib-thumb-event">
                  <Calendar size={22} />
                </span>
                <span className="lib-row-copy">
                  <strong>{ev.title}</strong>
                  <small>
                    <MapPin size={11} className="lib-pin" />
                    {ev.venue} · {ev.city} · {ev.date}
                  </small>
                </span>
              </div>
              <button
                type="button"
                className="lib-row-mini-btn"
                onClick={() => toggleSaveEvent(ev)}
                aria-label={`Remove ${ev.title}`}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}

        {/* Spotify-style functional Library quick-add actions */}
        {!q && (
          <div className="lib-add-rows" aria-label="Add to Your Library">
            <button type="button" className="lib-row" onClick={() => openSheet('add-artists')}>
              <span className="lib-thumb lib-thumb-add lib-thumb-circle">
                <Plus size={26} />
              </span>
              <span className="lib-row-copy">
                <strong>Add artists</strong>
              </span>
            </button>

            <button type="button" className="lib-row" onClick={() => openSheet('add-podcasts')}>
              <span className="lib-thumb lib-thumb-add lib-thumb-square">
                <Plus size={26} />
              </span>
              <span className="lib-row-copy">
                <strong>Add podcasts</strong>
              </span>
            </button>

            <button type="button" className="lib-row" onClick={() => openSheet('add-events')}>
              <span className="lib-thumb lib-thumb-add lib-thumb-square">
                <Plus size={26} />
              </span>
              <span className="lib-row-copy">
                <strong>Add events and venues</strong>
              </span>
            </button>

            <button type="button" className="lib-row" onClick={() => openSheet('import-music')}>
              <span className="lib-thumb lib-thumb-add lib-thumb-square">
                <Plus size={26} />
              </span>
              <span className="lib-row-copy">
                <strong>Import your music</strong>
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Hidden multi-file input for Import Your Music */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
        multiple
        hidden
        onChange={(e) => void handleImportFiles(e)}
      />

      {/* ==================== MODAL / BOTTOM SHEETS ==================== */}
      {sheet && (
        <div
          className="zs2-picker-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setSheet(null)}
        >
          <div className="zs2-picker-sheet lib-sheet" onClick={(e) => e.stopPropagation()}>
            <span className="zs2-picker-handle" aria-hidden="true" />

            {/* 1. + Create Menu (Spotify-style: Playlist, Collaborative Playlist, Blend, Folder) */}
            {sheet === 'create-menu' && (
              <>
                <div className="zs2-picker-head">
                  <div>
                    <strong>Create</strong>
                    <small>Build playlists, blends, and folders in Zite</small>
                  </div>
                  <button type="button" className="zs2-picker-close" onClick={() => setSheet(null)} aria-label="Close">
                    <X size={16} />
                  </button>
                </div>
                <div className="lib-create-list">
                  <button
                    type="button"
                    className="lib-create-item"
                    onClick={() => {
                      setSheet(null)
                      onCreatePlaylist()
                    }}
                  >
                    <span className="lib-create-icon">
                      <ListMusic size={21} />
                    </span>
                    <span className="lib-create-copy">
                      <strong>Playlist</strong>
                      <small>Create a playlist with songs or episodes</small>
                    </span>
                  </button>

                  <button type="button" className="lib-create-item" onClick={() => openSheet('collab')}>
                    <span className="lib-create-icon is-collab">
                      <Users size={21} />
                    </span>
                    <span className="lib-create-copy">
                      <strong>Collaborative Playlist</strong>
                      <small>Invite friends and build a playlist together</small>
                    </span>
                  </button>

                  <button type="button" className="lib-create-item" onClick={() => openSheet('blend')}>
                    <span className="lib-create-icon is-blend">
                      <BlendLogoIcon />
                    </span>
                    <span className="lib-create-copy">
                      <strong>Blend</strong>
                      <small>Combine your favourite music with friends</small>
                    </span>
                  </button>

                  <button type="button" className="lib-create-item" onClick={() => openSheet('folder')}>
                    <span className="lib-create-icon is-folder">
                      <FolderPlus size={21} />
                    </span>
                    <span className="lib-create-copy">
                      <strong>Folder</strong>
                      <small>Organise your playlists into a folder</small>
                    </span>
                  </button>
                </div>
              </>
            )}

            {/* 2. Collaborative Playlist Creator */}
            {sheet === 'collab' && (
              <>
                <div className="zs2-picker-head">
                  <div>
                    <strong>Collaborative Playlist</strong>
                    <small>Share an invite link so friends can add songs</small>
                  </div>
                  <button type="button" className="zs2-picker-close" onClick={() => setSheet(null)} aria-label="Close">
                    <X size={16} />
                  </button>
                </div>
                <div className="lib-sheet-form">
                  <div className="cs-field">
                    <label htmlFor="lib-collab-name">Playlist name</label>
                    <input
                      id="lib-collab-name"
                      className="cs-input"
                      autoFocus
                      value={collabName}
                      onChange={(e) => { setCollabName(e.target.value); setCollabError('') }}
                      placeholder="e.g. Friday Roadtrip Mix"
                    />
                  </div>
                  <div className="cs-field">
                    <label htmlFor="lib-collab-friend">Collaborator name or @handle (optional)</label>
                    <input
                      id="lib-collab-friend"
                      className="cs-input"
                      value={collabFriend}
                      onChange={(e) => setCollabFriend(e.target.value)}
                      placeholder="e.g. @tunde or Grace"
                    />
                  </div>
                  {collabError && <p className="cs-error">{collabError}</p>}
                  <button type="button" className="zv-play-btn lib-sheet-submit" onClick={handleCreateCollab}>
                    <Users size={15} /> Create Collaborative Playlist
                  </button>
                </div>
              </>
            )}

            {/* 3. Blend Creator */}
            {sheet === 'blend' && (
              <>
                <div className="zs2-picker-head">
                  <div>
                    <strong>Create a Blend</strong>
                    <small>Merge your taste with a friend into a live playlist</small>
                  </div>
                  <button type="button" className="zs2-picker-close" onClick={() => setSheet(null)} aria-label="Close">
                    <X size={16} />
                  </button>
                </div>
                <div className="lib-sheet-form">
                  <div className="cs-field">
                    <label htmlFor="lib-blend-friend">Friend’s name</label>
                    <input
                      id="lib-blend-friend"
                      className="cs-input"
                      autoFocus
                      value={blendFriend}
                      onChange={(e) => { setBlendFriend(e.target.value); setBlendError('') }}
                      placeholder="e.g. Chidi, Sarah..."
                    />
                  </div>
                  <div className="cs-field">
                    <label>Blend sound focus</label>
                    <div className="lib-pill-grid">
                      {BLEND_TASTES.map((taste) => (
                        <button
                          key={taste.id}
                          type="button"
                          className={`lib-pill-choice ${blendTaste === taste.id ? 'active' : ''}`}
                          onClick={() => setBlendTaste(taste.id)}
                        >
                          {taste.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {blendError && <p className="cs-error">{blendError}</p>}
                  <button type="button" className="zv-play-btn lib-sheet-submit" onClick={handleCreateBlend}>
                    <BlendLogoIcon /> Create Blend Playlist
                  </button>
                </div>
              </>
            )}

            {/* 4. Folder Creator */}
            {sheet === 'folder' && (
              <>
                <div className="zs2-picker-head">
                  <div>
                    <strong>Create Folder</strong>
                    <small>Group your playlists neatly inside Your Library</small>
                  </div>
                  <button type="button" className="zs2-picker-close" onClick={() => setSheet(null)} aria-label="Close">
                    <X size={16} />
                  </button>
                </div>
                <div className="lib-sheet-form">
                  <div className="cs-field">
                    <label htmlFor="lib-folder-name">Folder name</label>
                    <input
                      id="lib-folder-name"
                      className="cs-input"
                      autoFocus
                      value={folderName}
                      onChange={(e) => { setFolderName(e.target.value); setFolderError('') }}
                      placeholder="e.g. Sunday Worship, Workout, Chill..."
                    />
                  </div>
                  {playlists.length > 0 && (
                    <div className="cs-field">
                      <label>Include playlists (optional)</label>
                      <div className="lib-check-list">
                        {playlists.map((pl) => {
                          const checked = folderSelection.includes(pl)
                          return (
                            <button
                              key={pl}
                              type="button"
                              className={`lib-check-row ${checked ? 'selected' : ''}`}
                              onClick={() =>
                                setFolderSelection((prev) =>
                                  prev.includes(pl) ? prev.filter((x) => x !== pl) : [...prev, pl],
                                )
                              }
                            >
                              <span>{pl}</span>
                              <span className="lib-check-box">{checked && <Check size={13} />}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                  {folderError && <p className="cs-error">{folderError}</p>}
                  <button type="button" className="zv-play-btn lib-sheet-submit" onClick={handleCreateFolder}>
                    <FolderPlus size={15} /> Create Folder
                  </button>
                </div>
              </>
            )}

            {/* 5. Add Artists Sheet */}
            {sheet === 'add-artists' && (
              <>
                <div className="zs2-picker-head">
                  <div>
                    <strong>Add Artists</strong>
                    <small>Follow artists to pin them in Your Library</small>
                  </div>
                  <button type="button" className="zs2-picker-close" onClick={() => setSheet(null)} aria-label="Close">
                    <X size={16} />
                  </button>
                </div>
                <div className="lib-sheet-search">
                  <Search size={15} />
                  <input
                    value={sheetSearch}
                    onChange={(e) => setSheetSearch(e.target.value)}
                    placeholder="Search artists..."
                    aria-label="Search artists"
                  />
                </div>
                <div className="zs2-picker-list">
                  {filteredSheetArtists.map((artist) => {
                    const followed = extras.followedArtists.includes(artist.name)
                    return (
                      <button
                        key={artist.name}
                        type="button"
                        className={`lib-pick-row ${followed ? 'selected' : ''}`}
                        onClick={() => toggleFollowArtist(artist.name)}
                      >
                        <img className="lib-pick-avatar is-circle" src={artist.cover} onError={coverFallback} alt="" />
                        <span className="lib-pick-copy">
                          <strong>{artist.name}</strong>
                          <small>{artist.tracks.length} {artist.tracks.length === 1 ? 'track' : 'tracks'}</small>
                        </span>
                        <span className={`lib-follow-pill ${followed ? 'on' : ''}`}>
                          {followed ? <><Check size={13} /> Following</> : 'Follow'}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </>
            )}

            {/* 6. Add Podcasts Sheet */}
            {sheet === 'add-podcasts' && (
              <>
                <div className="zs2-picker-head">
                  <div>
                    <strong>Add Podcasts</strong>
                    <small>Follow African &amp; international podcast shows</small>
                  </div>
                  <button type="button" className="zs2-picker-close" onClick={() => setSheet(null)} aria-label="Close">
                    <X size={16} />
                  </button>
                </div>
                <div className="lib-sheet-search">
                  <Search size={15} />
                  <input
                    value={sheetSearch}
                    onChange={(e) => setSheetSearch(e.target.value)}
                    placeholder="Search podcasts or hosts..."
                    aria-label="Search podcasts"
                  />
                </div>
                <div className="zs2-picker-list">
                  {filteredSheetPodcasts.map((show) => {
                    const episodeIds = podcastEpisodesForShow(show.id).map((ep) => ep.id)
                    const followed = episodeIds.some((id) => extras.followedPodcastIds.includes(id))
                    return (
                      <button
                        key={show.id}
                        type="button"
                        className={`lib-pick-row ${followed ? 'selected' : ''}`}
                        onClick={() => toggleFollowPodcast(show)}
                      >
                        <img className="lib-pick-avatar" src={show.cover} onError={coverFallback} alt="" />
                        <span className="lib-pick-copy">
                          <strong>{show.name}</strong>
                          <small>{show.host}{show.organization && show.organization !== show.host ? ` · ${show.organization}` : ''} · {show.region}</small>
                        </span>
                        <span className={`lib-follow-pill ${followed ? 'on' : ''}`}>
                          {followed ? <><Check size={13} /> Following</> : 'Follow'}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </>
            )}

            {/* 7. Add Events & Venues Sheet */}
            {sheet === 'add-events' && (
              <>
                <div className="zs2-picker-head">
                  <div>
                    <strong>Events &amp; Venues</strong>
                    <small>Save live concerts or add your own venue</small>
                  </div>
                  <button type="button" className="zs2-picker-close" onClick={() => setSheet(null)} aria-label="Close">
                    <X size={16} />
                  </button>
                </div>
                <div className="zs2-picker-list">
                  {FEATURED_EVENTS_AND_VENUES.map((ev) => {
                    const saved = extras.savedEvents.some((s) => s.id === ev.id)
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        className={`lib-pick-row ${saved ? 'selected' : ''}`}
                        onClick={() => toggleSaveEvent(ev)}
                      >
                        <span className="lib-pick-icon">
                          <Calendar size={18} />
                        </span>
                        <span className="lib-pick-copy">
                          <strong>{ev.title}</strong>
                          <small>{ev.venue} · {ev.city}</small>
                        </span>
                        <span className={`lib-follow-pill ${saved ? 'on' : ''}`}>
                          {saved ? <><Check size={13} /> Saved</> : 'Save'}
                        </span>
                      </button>
                    )
                  })}

                  <div className="lib-custom-event">
                    <p>ADD CUSTOM EVENT OR VENUE</p>
                    <input
                      className="cs-input"
                      value={eventTitle}
                      onChange={(e) => setEventTitle(e.target.value)}
                      placeholder="Event name (e.g. Lagos Praise Night)"
                    />
                    <input
                      className="cs-input"
                      value={eventVenue}
                      onChange={(e) => setEventVenue(e.target.value)}
                      placeholder="Venue (e.g. Landmark Centre)"
                    />
                    <div className="lib-custom-event-row">
                      <input
                        className="cs-input"
                        value={eventCity}
                        onChange={(e) => setEventCity(e.target.value)}
                        placeholder="City"
                      />
                      <input
                        className="cs-input"
                        value={eventDate}
                        onChange={(e) => setEventDate(e.target.value)}
                        placeholder="Date"
                      />
                    </div>
                    <button type="button" className="zv-play-btn lib-sheet-submit" onClick={handleAddCustomEvent}>
                      <Plus size={15} /> Save Event to Library
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* 8. Import Your Music Sheet */}
            {sheet === 'import-music' && (
              <>
                <div className="zs2-picker-head">
                  <div>
                    <strong>Import Your Music</strong>
                    <small>Play MP3, WAV, or M4A audio files from your device</small>
                  </div>
                  <button type="button" className="zs2-picker-close" onClick={() => setSheet(null)} aria-label="Close">
                    <X size={16} />
                  </button>
                </div>
                <div className="lib-sheet-form">
                  <button
                    type="button"
                    className="lib-import-drop"
                    disabled={importing}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={26} />
                    <strong>{importing ? 'Importing audio files…' : 'Choose audio files from device'}</strong>
                    <small>Select one or multiple MP3, WAV, M4A, or FLAC files</small>
                  </button>
                  <button
                    type="button"
                    className="zv-ghost-btn lib-sheet-submit"
                    onClick={() => {
                      setSheet(null)
                      onOpenCreatorStudio()
                    }}
                  >
                    Open Full Creator Studio (with Artwork &amp; Lyrics)
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
