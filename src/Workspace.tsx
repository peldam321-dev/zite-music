import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from 'react'
import {
  Album,
  ArrowRight,
  AudioLines,
  BadgeCheck,
  BarChart2,
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Clock3,
  Download,
  FastForward,
  Compass,
  Crown,
  Gem,
  Heart,
  Home,
  LayoutGrid,
  Library,
  ListMusic,
  ListPlus,
  LogOut,
  Maximize2,
  Mic2,
  Pause,
  Play,
  Plus,
  Repeat1,
  Repeat2,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  TrendingUp,
  Upload,
  User as UserIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import './App.css'
import './desktop.css'
import ArtistView from './components/ArtistView'
import PodcastView from './components/PodcastView'
import CreateView from './components/CreateView'
import EqualizerStudio from './components/EqualizerStudio'
import FullScreenLyrics from './components/FullScreenLyrics'
import LibraryView from './components/LibraryView'
import LyricsPanel from './components/LyricsPanel'
import NowPlayingSheet from './components/NowPlayingSheet'
import NewReleasesView from './components/NewReleasesView'
import NigeriaTrend from './components/NigeriaTrend'
import ProfileView from './components/ProfileView'
import SettingsView from './components/SettingsView'
import TasteOnboarding, { loadTasteProfile, scoreTrackForTaste, type TasteProfile } from './components/TasteOnboarding'
import VibeView from './components/VibeView'
import { defaultProfileForUser, type UserProfile } from './profile'
import { ZiteWebAudioEqualizer } from './audio/equalizer'
import { buildRelatedFlow } from './audio/radioFlow'
import { getArtistPhoto } from './data/artistPhotos'
import { loadLibraryExtras, saveLibraryExtras } from './data/libraryStore'
import { PODCAST_SHOWS, podcastEpisodesForShow, podcastToTrack } from './data/podcasts'
import { DEFAULT_SETTINGS, mergeSettings, type SleepTimerMode, type UserSettings } from './settings'
import { clearLyricsCache, prefetchLyrics } from './lyrics/service'
import { recordVibeFeedback } from './vibe/store'
import { ZiteMark, ZiteWordmark } from './components/ZiteBrand'
import { readUserData, writeUserData, type AuthUser } from './auth'
import { showSystemNotification } from './native'
import { useLyricsSync } from './lyrics/useLyricsSync'
import { isPublicAuthPath, navigateTo, pageToPath, pathToPage, useRouterLocation } from './routes'
import { featuredGospelCatalog, tracks, type Track } from './data/tracks'
import {
  collectionById,
  collections,
  genres,
  genreByIdOrNull,
  matchesSearch,
  moodByIdOrNull,
  moods,
  subgenreCount,
  tracksForCollection,
  tracksForGenre,
  tracksForMood,
  tracksForSubgenre,
} from './data/catalog'
import { naijaGospelChartFor, naijaSongChartFor, trendingTopicById, trendingTopics } from './data/trending'
import { ROTATION_PERIODS, rotateRanked, rotateSelection, useRotationBucket } from './data/rotation'

// Some release artwork lives on rotating storage hosts. If one ever stops answering, swap in the
// Zite tile rather than leaving an empty frame in the page.
const FALLBACK_COVER = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' fill='%230e150f'/%3E%3Ccircle cx='50' cy='50' r='25' fill='none' stroke='%2300e65a' stroke-width='4'/%3E%3Cpath d='M44 38l18 12-18 12z' fill='%2300e65a'/%3E%3C/svg%3E"

const HERO_BANNERS = ['/hero-woman-exact.png', '/hero-mobile-exact.jpg', '/hero-zite-player.jpg'] as const

const AUDIUS_BACKUP_GATEWAYS = [
  'creatornode.audius.co',
  'audius-discovery-3.altego.net',
  'v.monophonic.digital',
] as const

const coverFallback = (event: SyntheticEvent<HTMLImageElement>) => {
  const image = event.currentTarget
  const src = image.currentSrc || image.src || ''

  // Self-heal rotating Audius content hosts before ever showing a fallback tile
  const cidMatch = src.match(/\/content\/([^/]+)\/(\d+x\d+\.jpg)/i)
  if (cidMatch) {
    const attempt = Number(image.dataset.gwAttempt || '0')
    if (attempt < AUDIUS_BACKUP_GATEWAYS.length) {
      image.dataset.gwAttempt = String(attempt + 1)
      const nextHost = AUDIUS_BACKUP_GATEWAYS[attempt]
      const size = cidMatch[2].toLowerCase() === '150x150.jpg' ? '480x480.jpg' : cidMatch[2]
      image.src = `https://${nextHost}/content/${cidMatch[1]}/${size}`
      return
    }
  }

  if (image.dataset.fallback) return
  image.dataset.fallback = 'true'
  image.src = FALLBACK_COVER
}


type Page = 'Home' | 'Discover' | 'Trending' | 'Mood' | 'Create' | 'Playlists' | 'Downloads' | 'Collection' | 'Liked songs' | 'Recently played' | string

// The catalogue holds two sources: contemporary full-length releases published on Audius
// (each stamped with its release year) and older Archive recordings at the end of the file.
// Home is built newest-first from the modern end, so the front page never leads with old sides.
// Releases are dated, but a hymn recorded in 1890 and uploaded last year still carries a fresh
// date, so the genre tag carries the rest of the signal: hymn, choral and classical tags read as
// older material and queue behind the contemporary ones.
const traditionalGenre = /classical|hymn|church|worship|choir|spoken|cinematic|soundtrack|orchestral|jazz|blues|bluegrass|folk|country/i

const eraScore = (track: Track) => (traditionalGenre.test(track.genre ?? '') ? 1 : 0)

// The phone home header greets by time of day. Read once at load so rendering stays pure.
const greeting = (() => {
  const hour = new Date().getHours()
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
})()

const modernTracks = tracks
  .filter((track) => track.album.includes('Audius'))
  .sort((first, second) => eraScore(first) - eraScore(second) || (second.year ?? 0) - (first.year ?? 0))
const modernGospel = modernTracks.filter((track) => track.category === 'Gospel')
const modernSecular = modernTracks.filter((track) => track.category === 'Secular')

/** Alternate two lists so neither category fills the whole front page on its own. */
const interleave = (first: Track[], second: Track[]) => {
  const merged: Track[] = []
  for (let index = 0; index < Math.max(first.length, second.length); index += 1) {
    if (first[index]) merged.push(first[index])
    if (second[index]) merged.push(second[index])
  }
  return merged
}

// Tracks pulled for their play counts on the source platform. They lead the front page so the
// first thing a listener sees is the most-played music in each genre, not just the newest upload.
const byPopularity = (first: Track, second: Track) => (second.plays ?? 0) - (first.plays ?? 0)

// Round-robin across the source regions so the front page samples Africa, the Americas, Europe
// and the rest of the world instead of letting one busy scene fill every slot. The last pool is
// the curated gospel block rather than the crawled one, whose devotional tags were unreliable.
const popularRegions = ['africa', 'america', 'europe', 'heritage']
const curatedGospel = modernGospel.filter((track) => !(track.plays ?? 0))
const popularPools = [
  ...popularRegions.map((region) => tracks.filter((track) => track.region === region).sort(byPopularity)),
  curatedGospel,
]
const popularFeed: Track[] = []
for (let index = 0; index < Math.max(...popularPools.map((pool) => pool.length)); index += 1) {
  for (const pool of popularPools) if (pool[index]) popularFeed.push(pool[index])
}
const modernFeed = interleave(modernGospel, modernSecular).filter((track) => !(track.plays ?? 0))
const feedTracks = [...popularFeed, ...modernFeed]

// Published in the last two years and climbing the source's live trending charts when it was
// pulled. The rank is stored on the track, so the hottest release leads the home page.
const trendingTracks = tracks
  .filter((track) => (track.trending ?? 0) > 0)
  .sort((first, second) => (first.trending ?? 0) - (second.trending ?? 0))

// Nigeria leads the front page. Every track below carries the country its artist published on
// their own profile, so these rows are location-verified rather than guessed from a genre tag.
// Gospel is the biggest block, and the rest is spread across genres so one sound does not stand
// in for the whole country.
const nigerianTracks = tracks.filter((track) => track.country === 'Nigeria').sort(byPopularity)
const nigerianGospel = nigerianTracks.filter((track) => track.category === 'Gospel')
const nigerianSecular = nigerianTracks.filter((track) => track.category === 'Secular')

/** Take a couple of tracks per genre so a row shows range instead of one scene repeated. */
const spreadByGenre = (list: Track[], perGenre: number) => {
  const counts = new Map<string, number>()
  const picked: Track[] = []
  for (const track of list) {
    const key = track.genre ?? 'other'
    const used = counts.get(key) ?? 0
    if (used >= perGenre) continue
    counts.set(key, used + 1)
    picked.push(track)
  }
  return picked.sort(byPopularity)
}

const nigeriaAcrossGenres = spreadByGenre(nigerianSecular, 2)
const naijaHeat = nigerianSecular
  .filter((track) => /afro|amapiano|dancehall|highlife/i.test(track.genre ?? ''))
  .sort(byPopularity)
  .slice(0, 10)
const internationalPicks = [
  ...tracks.filter((track) => track.region === 'africa' && track.country && track.country !== 'Nigeria').sort(byPopularity).slice(0, 3),
  ...tracks.filter((track) => (track.region === 'europe' || track.region === 'america') && track.category === 'Secular').sort(byPopularity).slice(0, 3),
]
// Nigerian gospel and secular tracks alternate, then a handful of records from elsewhere, then
// the rest of the catalogue. Set() drops the repeats that also arrive through feedTracks.
const homeFeed = [...new Set([...interleave(nigerianGospel, nigerianSecular), ...internationalPicks, ...feedTracks])]

// Artists that appear most often on the front page fill the right-hand "Popular artists" list.
const popularArtistsPool = (() => {
  const tally = new Map<string, { name: string; cover: string; count: number }>()
  for (const track of homeFeed) {
    const entry = tally.get(track.artist) ?? { name: track.artist, cover: getArtistPhoto(track.artist, track.cover), count: 0 }
    entry.count += 1
    tally.set(track.artist, entry)
  }
  return [...tally.values()].sort((first, second) => second.count - first.count).slice(0, 24)
})()


const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds)) return '0:00'
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

const pickRandomTrack = (pool: Track[]): Track => pool[Math.floor(Math.random() * pool.length)]

type ActivityKind = 'system' | 'playlist' | 'download' | 'upload' | 'like' | 'queue'
type ActivityEntry = { id: string; text: string; time: number; read: boolean; kind?: ActivityKind; important?: boolean }

const ACTIVITY_KINDS: ActivityKind[] = ['system', 'playlist', 'download', 'upload', 'like', 'queue']

const loadActivity = (userId: string): ActivityEntry[] => {
  const raw = readUserData<unknown>(userId, 'activity', [])
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      id: typeof item.id === 'string' ? item.id : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text: typeof item.text === 'string' ? item.text : '',
      time: typeof item.time === 'number' && Number.isFinite(item.time) ? item.time : Date.now(),
      read: item.read !== false,
      kind: ACTIVITY_KINDS.includes(item.kind as ActivityKind) ? (item.kind as ActivityKind) : undefined,
      important: item.important === true,
    }))
    .filter((item) => item.text.length > 0)
    .slice(0, 20)
}

const timeAgo = (time: number) => {
  const seconds = Math.round((Date.now() - time) / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return new Date(time).toLocaleDateString()
}

/** The phone home reads its labels from the mobile reference; desktop keeps its own copy. */
function useIsPhone() {
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches)
  useEffect(() => {
    const query = window.matchMedia('(max-width: 760px)')
    const listen = () => setPhone(query.matches)
    listen()
    query.addEventListener('change', listen)
    return () => query.removeEventListener('change', listen)
  }, [])
  return phone
}

function Workspace({ user, onSignOut }: { user: AuthUser; onSignOut: () => void }) {
  const isPhone = useIsPhone()
  const chartBucket = useRotationBucket(ROTATION_PERIODS.charts)
  const topicsBucket = useRotationBucket(ROTATION_PERIODS.topics)
  const editorialBucket = useRotationBucket(ROTATION_PERIODS.editorial)
  const moodBucket = useRotationBucket(ROTATION_PERIODS.moods)
  const { pathname, search } = useRouterLocation()
  const page: Page = (() => {
    if (import.meta.env.DEV) {
      const p = new URLSearchParams(search).get('page')
      if (p) return p
    }
    return isPublicAuthPath(pathname) ? 'Home' : pathToPage(pathname)
  })()
  const [history, setHistory] = useState<{ entries: Page[]; index: number }>(() => {
    const initial = isPublicAuthPath(pathname) ? 'Home' : pathToPage(pathname)
    return { entries: [initial], index: 0 }
  })
  const [query, setQuery] = useState('')
  const [current, setCurrent] = useState<Track | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [liked, setLiked] = useState<number[]>(() => readUserData(user.id, 'liked', []))
  const [recentTrackIds, setRecentTrackIds] = useState<number[]>(() => readUserData(user.id, 'recent', []))
  const [playlists, setPlaylists] = useState<string[]>(() => readUserData(user.id, 'playlists', ['Gospel praise', 'Sunday morning', 'Late night']))
  const [playlistTracks, setPlaylistTracks] = useState<Record<string, number[]>>(() => readUserData(user.id, 'playlist-tracks', {}))
  const [queue, setQueue] = useState<Track[]>(tracks.slice(1, 5))
  const [shuffle, setShuffle] = useState(false)
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('off')
  const [volume, setVolume] = useState(0.75)
  const [duration, setDuration] = useState(0)
  const [progress, setProgress] = useState(0)
  const [toast, setToast] = useState('')
  const [showQueue, setShowQueue] = useState(() => window.innerWidth > 1140)
  const [showPlaylistMenu, setShowPlaylistMenu] = useState(false)
  const [homeFilter, setHomeFilter] = useState<'All' | 'Liked songs'>('All')
  const [homeGenre, setHomeGenre] = useState<string>('All')
  const [chartTab, setChartTab] = useState<'trending' | 'songs' | 'gospel' | 'podcasts'>('trending')
  const [selectedTrend, setSelectedTrend] = useState('naija-gospel')
  const [discoverView, setDiscoverView] = useState<{ kind: 'genre' | 'mood' | 'collection' | 'all'; id: string } | null>(null)
  const [discoverSubgenre, setDiscoverSubgenre] = useState<string | null>(null)
  const [showActivity, setShowActivity] = useState(false)
  const [showProfileMenu, setShowProfileMenu] = useState(false)
  const [showNowPlaying, setShowNowPlaying] = useState(false)
  const [showEqualizerModal, setShowEqualizerModal] = useState(false)
  const [followedArtists, setFollowedArtists] = useState<string[]>(() => loadLibraryExtras(user.id).followedArtists)
  const [showLyrics, setShowLyrics] = useState(false)
  const [profile, setProfile] = useState<UserProfile>(() => readUserData(user.id, 'profile', defaultProfileForUser(user)))
  const [savedLyricsMap, setSavedLyricsMap] = useState<Record<number, string>>(() => readUserData(user.id, 'lyrics-map', {}))
  const [activity, setActivity] = useState<ActivityEntry[]>(() => loadActivity(user.id))
  const [pushNotification, setPushNotification] = useState<ActivityEntry | null>(null)
  const [heroIndex, setHeroIndex] = useState(0)
  const [heroPaused, setHeroPaused] = useState(false)
  const [showPlaylistDialog, setShowPlaylistDialog] = useState(false)
  const [selectedArtist, setSelectedArtist] = useState<string>('')
  const [tasteProfile, setTasteProfile] = useState<TasteProfile>(() => loadTasteProfile(user.id))
  const [selectedPodcast, setSelectedPodcast] = useState<string>('')
  const [playlistName, setPlaylistName] = useState('')
  const [playlistError, setPlaylistError] = useState('')
  const [settings, setSettings] = useState<UserSettings>(() => mergeSettings(readUserData<Partial<UserSettings>>(user.id, 'settings', DEFAULT_SETTINGS)))
  const [sleepTimerMode, setSleepTimerMode] = useState<SleepTimerMode>('off')
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number | null>(null)
  const [downloaded, setDownloaded] = useState<number[]>(() => readUserData(user.id, 'downloads', []))
  const [isPremium, setIsPremium] = useState<boolean>(() => readUserData(user.id, 'premium', false))
  const [showPremiumModal, setShowPremiumModal] = useState(false)
  const [customTracks, setCustomTracks] = useState<Track[]>(() => readUserData(user.id, 'custom-tracks', []))
  const carouselRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  const eqRef = useRef<ZiteWebAudioEqualizer | null>(null)
  const playTokenRef = useRef(0)
  const playHistoryRef = useRef<Track[]>([])
  const searchRef = useRef<HTMLInputElement>(null)

  const setPage = (next: Page) => {
    setQuery('')
    if (next !== 'Discover') { setDiscoverView(null); setDiscoverSubgenre(null) }
    if (next === page) return
    navigateTo(pageToPath(next))
    setHistory((previous) => {
      const entries = [...previous.entries.slice(0, previous.index + 1), next].slice(-40)
      return { entries, index: entries.length - 1 }
    })
  }

  const goBack = () => {
    if (history.index === 0) return
    const index = history.index - 1
    const target = history.entries[index]
    setHistory({ ...history, index })
    navigateTo(pageToPath(target))
    setQuery('')
  }

  const goForward = () => {
    if (history.index >= history.entries.length - 1) return
    const index = history.index + 1
    const target = history.entries[index]
    setHistory({ ...history, index })
    navigateTo(pageToPath(target))
    setQuery('')
  }

  const logActivity = (text: string, options?: { important?: boolean; kind?: ActivityKind }) => {
    const entry: ActivityEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      time: Date.now(),
      read: false,
      kind: options?.kind,
      important: options?.important === true,
    }
    setActivity((previous) => [entry, ...previous].slice(0, 20))
    if (entry.important) {
      setPushNotification(entry)
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        showSystemNotification('Zite', text, entry.id)
      }
    }
  }

  const markAllActivityRead = () => {
    setActivity((previous) => (previous.some((entry) => !entry.read) ? previous.map((entry) => (entry.read ? entry : { ...entry, read: true })) : previous))
  }

  const dismissActivity = (id: string) => {
    setActivity((previous) => previous.filter((entry) => entry.id !== id))
    setPushNotification((current) => (current?.id === id ? null : current))
  }

  const clearActivity = () => {
    setActivity([])
    setPushNotification(null)
  }

  const toggleActivity = () => {
    if (!showActivity) {
      markAllActivityRead()
      setPushNotification(null)
    }
    setShowActivity((open) => !open)
  }

  const openNotificationPanel = () => {
    setPushNotification(null)
    markAllActivityRead()
    setShowActivity(true)
  }

  const unreadActivityCount = activity.filter((entry) => !entry.read).length

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchRef.current?.focus()
        return
      }
      if (event.key === 'Escape') {
        setShowActivity(false)
        setShowProfileMenu(false)
        setShowPlaylistMenu(false)
        setShowPlaylistDialog(false)
        setShowPremiumModal(false)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 })
  }, [page, discoverView, discoverSubgenre])

  useEffect(() => writeUserData(user.id, 'activity', activity), [activity, user.id])
  useEffect(() => writeUserData(user.id, 'liked', liked), [liked, user.id])
  useEffect(() => writeUserData(user.id, 'recent', recentTrackIds), [recentTrackIds, user.id])
  useEffect(() => writeUserData(user.id, 'playlists', playlists), [playlists, user.id])
  useEffect(() => writeUserData(user.id, 'playlist-tracks', playlistTracks), [playlistTracks, user.id])
  useEffect(() => writeUserData(user.id, 'settings', settings), [settings, user.id])
  useEffect(() => writeUserData(user.id, 'downloads', downloaded), [downloaded, user.id])
  useEffect(() => writeUserData(user.id, 'premium', isPremium), [isPremium, user.id])
  useEffect(() => writeUserData(user.id, 'profile', profile), [profile, user.id])
  useEffect(() => writeUserData(user.id, 'lyrics-map', savedLyricsMap), [savedLyricsMap, user.id])
  useEffect(() => {
    // Persist URL-backed custom tracks (blob: URLs only live for the active browser session)
    writeUserData(user.id, 'custom-tracks', customTracks.filter((t) => !t.audio.startsWith('blob:')))
  }, [customTracks, user.id])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3000)
    return () => window.clearTimeout(timer)
  }, [toast])

  // Important notification pop-ups stay visible long enough to read, then clear themselves.
  useEffect(() => {
    if (!pushNotification) return
    const timer = window.setTimeout(() => setPushNotification(null), 6500)
    return () => window.clearTimeout(timer)
  }, [pushNotification])

  useEffect(() => {
    const audio = audioRef.current
    return () => {
      eqRef.current?.dispose()
      eqRef.current = null
      if (!audio) return
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
  }, [])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !current) return
    if (audio.dataset.trackId === String(current.id)) return
    playTokenRef.current += 1
    // Guarantee no other audio element on the page can ever play alongside the main player
    document.querySelectorAll('audio').forEach((el) => {
      if (el !== audio && !el.paused) el.pause()
    })
    audio.pause()
    audio.currentTime = 0
    audio.dataset.trackId = String(current.id)
    audio.dataset.retried = ''
    audio.dataset.corsRetried = ''
    audio.crossOrigin = 'anonymous'
    audio.src = current.audio
    audio.load()
    setProgress(0)
    setDuration(0)
  }, [current])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !current) return
    const token = ++playTokenRef.current
    if (isPlaying) {
      document.querySelectorAll('audio').forEach((el) => {
        if (el !== audio && !el.paused) el.pause()
      })
      void audio.play().catch((err: unknown) => {
        if (token !== playTokenRef.current) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setIsPlaying(false)
        setToast('Could not play this track. Try another.')
      })
    } else {
      audio.pause()
    }
  }, [current, isPlaying])

  const lyricsSync = useLyricsSync({
    track: current,
    audioRef,
    isPlaying,
    fallbackProgress: progress,
    actualDuration: duration > 0 ? duration : undefined,
    savedCustomLyrics: current ? savedLyricsMap[current.id] : undefined,
    enabled: Boolean(current),
  })

  const playerSubtitle = (() => {
    if (!current || lyricsSync.payload?.kind !== 'synced' || lyricsSync.payload.syncedLines.length === 0) return ''
    const lines = lyricsSync.payload.syncedLines
    const line = lyricsSync.activeLineIndex >= 0 ? lines[lyricsSync.activeLineIndex] : lines[0]
    return line?.text?.trim() || ''
  })()

  // Prefetch lyrics for the next queued track in the background so track switching is instant.
  useEffect(() => {
    if (!current) return
    const nextQueued = queue.find((item) => item.id !== current.id)
    if (!nextQueued) return
    const timer = window.setTimeout(() => {
      prefetchLyrics(nextQueued, savedLyricsMap[nextQueued.id])
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [current, queue, savedLyricsMap])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const normalizedVolume = settings.normalizeVolume ? Math.min(volume, 0.85) : volume
    audio.volume = normalizedVolume
  }, [volume, settings.normalizeVolume])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.playbackRate = settings.playbackSpeed
  }, [settings.playbackSpeed, current])

  // Real 10-band VLC Web Audio Equalizer + Bass Booster + Live Visualizer: attach on playback or when EQ settings change.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const hasCustomGain = settings.eqPreamp !== 0 || settings.bassBoost !== 0 || settings.eqBands.some((b) => b !== 0)
    if (!eqRef.current && (isPlaying || hasCustomGain) && settings.eqEnabled && !audio.dataset.corsRetried) {
      const instance = new ZiteWebAudioEqualizer()
      if (instance.attach(audio)) {
        eqRef.current = instance
      }
    }
    eqRef.current?.apply(settings.eqEnabled, settings.eqPreamp, settings.eqBands, settings.bassBoost)
  }, [isPlaying, settings.eqEnabled, settings.eqPreamp, settings.eqBands, settings.bassBoost])

  useEffect(() => {
    if (page !== 'Home' || query || heroPaused) return
    const id = window.setInterval(() => {
      setHeroIndex((index) => (index + 1) % HERO_BANNERS.length)
    }, 6000)
    return () => window.clearInterval(id)
  }, [page, query, heroPaused])

  const hasSleepCountdown = sleepSecondsLeft !== null
  useEffect(() => {
    if (!hasSleepCountdown) return
    const id = window.setInterval(() => {
      setSleepSecondsLeft((prev) => {
        if (prev === null) return null
        if (prev <= 1) {
          audioRef.current?.pause()
          setIsPlaying(false)
          setSleepTimerMode('off')
          setToast('Sleep timer ended — playback paused')
          return null
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [hasSleepCountdown])

  // Native lock-screen & OS notification bar media controls (Android APK, iOS, Windows, macOS)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !current) return
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: current.title,
        artist: current.artist,
        album: current.album || 'Zite Music',
        artwork: current.cover
          ? [
              { src: current.cover, sizes: '256x256', type: 'image/jpeg' },
              { src: current.cover, sizes: '512x512', type: 'image/jpeg' },
            ]
          : [],
      })
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused'
      navigator.mediaSession.setActionHandler('play', () => setIsPlaying(true))
      navigator.mediaSession.setActionHandler('pause', () => setIsPlaying(false))
      navigator.mediaSession.setActionHandler('previoustrack', () => playPrevious())
      navigator.mediaSession.setActionHandler('nexttrack', () => playNext(false))
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const el = audioRef.current
        if (!el) return
        const offset = details.seekOffset || 15
        const target = Math.min(el.duration || el.currentTime + offset, el.currentTime + offset)
        el.currentTime = target
        setProgress(target)
      })
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const el = audioRef.current
        if (!el) return
        const offset = details.seekOffset || 15
        const target = Math.max(0, el.currentTime - offset)
        el.currentTime = target
        setProgress(target)
      })
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        const el = audioRef.current
        if (!el || typeof details.seekTime !== 'number') return
        el.currentTime = details.seekTime
        setProgress(details.seekTime)
      })
      if (audioRef.current && Number.isFinite(audioRef.current.duration) && audioRef.current.duration > 0) {
        navigator.mediaSession.setPositionState({
          duration: audioRef.current.duration,
          playbackRate: audioRef.current.playbackRate || 1,
          position: Math.min(audioRef.current.currentTime, audioRef.current.duration),
        })
      }
    } catch {
      // ignore unsupported MediaSession actions
    }
  })

  const handleSleepTimer = (mode: SleepTimerMode) => {
    setSleepTimerMode(mode)
    if (mode === 'off') {
      setSleepSecondsLeft(null)
      setToast('Sleep timer turned off')
      return
    }
    if (mode === 'track-end') {
      setSleepSecondsLeft(null)
      setToast('Sleep timer set for end of current track')
      return
    }
    const minutes = Number(mode)
    setSleepSecondsLeft(minutes * 60)
    setToast(`Sleep timer set for ${minutes} minutes`)
  }

  const updateSettings = (patch: Partial<UserSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }))
  }

  const allTracks = useMemo(() => [...customTracks, ...tracks], [customTracks])

  const visibleTracks = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    let list = allTracks
    if (page === 'Liked songs') list = allTracks.filter((track) => liked.includes(track.id))
    else if (page === 'Recently played') list = recentTrackIds.map((id) => allTracks.find((track) => track.id === id)).filter((track): track is Track => Boolean(track))
    else if (playlists.includes(page)) list = allTracks.filter((track) => (playlistTracks[page] || []).includes(track.id))
    if (normalizedQuery) list = allTracks.filter((track) => matchesSearch(track, normalizedQuery))
    return list
  }, [allTracks, liked, page, playlists, playlistTracks, query, recentTrackIds])
  const recentTracks = recentTrackIds.map((id) => allTracks.find((track) => track.id === id)).filter((track): track is Track => Boolean(track))
  const likedTracks = useMemo(() => allTracks.filter((track) => liked.includes(track.id)), [allTracks, liked])
  const playlistSongs = (name: string) =>
    (playlistTracks[name] ?? [])
      .map((id) => allTracks.find((track) => track.id === id))
      .filter((track): track is Track => Boolean(track))
  const jumpBackIn = useMemo(
    () => [...recentTracks, ...likedTracks].filter((track, index, list) => list.findIndex((entry) => entry.id === track.id) === index).slice(0, 8),
    [recentTracks, likedTracks],
  )
  const personalizedFeed = useMemo(() => {
    if (tasteProfile.genres.length === 0 && tasteProfile.artists.length === 0 && !tasteProfile.otherGenre.trim()) {
      return homeFeed
    }
    return [...allTracks]
      .filter((t) => t.genre !== 'Podcast' || tasteProfile.genres.includes('Podcast'))
      .sort((a, b) => scoreTrackForTaste(b, tasteProfile) - scoreTrackForTaste(a, tasteProfile))
  }, [allTracks, tasteProfile])
  const homeBase = homeFilter === 'Liked songs'
    ? tracks.filter((track) => liked.includes(track.id))
    : personalizedFeed
  const homeTracks = homeBase.slice(0, 8)
  const mixTracks = homeBase.slice(8, 12)
  const freshTracks = homeBase.slice(12, 20)
  const moreTracks = homeBase.slice(20, 25)
  const heroTrack = homeTracks[0] ?? tracks[0]
  const heroSlides = homeTracks.slice(0, 3)
  // Recently played leads the row; the personalized feed fills the rest so the row is never half empty.
  const quickTracks = [...recentTracks, ...personalizedFeed]
    .filter((track, index, list) => list.findIndex((entry) => entry.id === track.id) === index)
    .slice(0, 10)

  const discoverGenreInfo = discoverView?.kind === 'genre' ? genreByIdOrNull(discoverView.id) : null
  const discoverCollection = discoverView?.kind === 'collection' ? collectionById(discoverView.id) : null
  const discoverMood = discoverView?.kind === 'mood' ? moodByIdOrNull(discoverView.id) : null
  const discoverSubgenreInfo = discoverGenreInfo && discoverSubgenre
    ? discoverGenreInfo.subgenres.find((entry) => entry.id === discoverSubgenre) ?? null
    : null
  const songChart = useMemo(() => naijaSongChartFor(chartBucket), [chartBucket])
  const gospelChart = useMemo(() => naijaGospelChartFor(chartBucket), [chartBucket])
  const risingTopics = useMemo(
    () => rotateRanked(trendingTopics, trendingTopics.length, 'trending-topics', topicsBucket).map((topic, index) => ({ ...topic, rank: index + 1 })),
    [topicsBucket],
  )
  const activeTrend = trendingTopicById(selectedTrend) ?? risingTopics[0] ?? null

  // Home is what Nigeria loves most: the records this listener already favourited come first inside
  // each row, then the most played gospel and secular Naija tracks in the catalogue.
  const naijaFavourites = useMemo(() => {
    const rank = (list: Track[]) =>
      [...list]
        .sort((first, second) =>
          Number(liked.includes(second.id)) - Number(liked.includes(first.id)) || byPopularity(first, second))
        .slice(0, 10)
    return { gospel: rank(nigerianGospel), secular: rank(nigerianSecular) }
  }, [liked])
  const editorsPicks = useMemo(() => {
    const pool = [
      ...featuredGospelCatalog,
      ...naijaHeat,
      ...internationalPicks,
      ...nigeriaAcrossGenres,
      ...naijaFavourites.gospel,
      ...trendingTracks,
    ]
      .filter((track, index, arr) => arr.findIndex((entry) => entry.id === track.id) === index)
      .slice(0, 90)
    return rotateSelection(pool, 12, 'editors-picks', editorialBucket)
  }, [editorialBucket, naijaFavourites])
  const featuredShelf = useMemo(
    () => rotateSelection([...featuredGospelCatalog, ...naijaHeat, ...internationalPicks], 12, 'featured-shelf', editorialBucket),
    [editorialBucket],
  )
  const africaShelf = useMemo(
    () => rotateSelection(tracksForCollection('african-heat'), 12, 'africa-shelf', editorialBucket),
    [editorialBucket],
  )
  const popularArtistsOfDay = useMemo(
    () => rotateRanked(popularArtistsPool, 6, 'popular-artists', editorialBucket),
    [editorialBucket],
  )
  const discoverTitle = discoverSubgenreInfo?.name ?? discoverGenreInfo?.name ?? discoverCollection?.name ?? discoverMood?.name ?? 'All songs'
  const discoverBlurb = discoverSubgenreInfo
    ? `${discoverSubgenreInfo.name} inside ${discoverGenreInfo?.name}.`
    : discoverCollection?.blurb ?? discoverMood?.blurb ?? discoverGenreInfo?.blurb ?? 'Every track in the catalogue, most played first.'
  const browseTracks = discoverView
    ? discoverView.kind === 'genre'
      ? discoverSubgenre ? tracksForSubgenre(discoverView.id, discoverSubgenre) : tracksForGenre(discoverView.id)
      : discoverView.kind === 'mood'
        ? rotateRanked(tracksForMood(discoverView.id), 250, `mood:${discoverView.id}`, moodBucket)
        : discoverView.kind === 'collection' ? tracksForCollection(discoverView.id) : tracks
    : tracks

  const playTrack = (track: Track, preserveQueue = false) => {
    // Track skip / replay feedback for ZITE Vibe personalization
    if (current && current.id !== track.id) {
      playHistoryRef.current = [...playHistoryRef.current.slice(-29), current]
      if (progress > 2 && progress < 20) {
        recordVibeFeedback(user.id, current.id, 'skipped')
      } else if (duration > 0 && progress / duration >= 0.75) {
        recordVibeFeedback(user.id, current.id, 'replayed')
      }
    } else if (current && current.id === track.id && progress > 15) {
      recordVibeFeedback(user.id, track.id, 'replayed')
    }

    if (!settings.privateSession) {
      setRecentTrackIds((previous) => [track.id, ...previous.filter((id) => id !== track.id)].slice(0, 30))
    }
    if (current?.id === track.id) {
      setIsPlaying((playing) => !playing)
      return
    }
    setCurrent(track)
    setProgress(0)
    setIsPlaying(true)
    if (preserveQueue) {
      setQueue((previous) => [track, ...previous.filter((queued) => queued.id !== track.id)])
    } else {
      // Spotify / Audiomack continuous channel flow: line up related tracks immediately
      const exclude = new Set<number>([track.id, ...playHistoryRef.current.slice(-8).map((t) => t.id)])
      const relatedFlow = buildRelatedFlow(track, allTracks, exclude, 15)
      setQueue([track, ...relatedFlow])
    }
  }

  const toggleShuffle = () => {
    setShuffle((prev) => {
      const next = !prev
      setToast(next ? 'Shuffle on' : 'Shuffle off')
      return next
    })
  }

  const cycleRepeat = () => {
    setRepeatMode((prev) => {
      const next = prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'
      setToast(next === 'all' ? 'Repeat all' : next === 'one' ? 'Repeat one song' : 'Repeat off')
      return next
    })
  }

  const playNext = (fromAutoEnd = false) => {
    if (current) {
      playHistoryRef.current = [...playHistoryRef.current.slice(-29), current]
    }
    const remaining = queue.filter((track) => track.id !== current?.id)
    let next: Track | null = null

    if (shuffle) {
      const pool = remaining.length > 0
        ? remaining
        : current
          ? buildRelatedFlow(current, allTracks, new Set([current.id, ...playHistoryRef.current.slice(-12).map((t) => t.id)]), 12)
          : allTracks
      if (pool.length > 0) {
        next = pickRandomTrack(pool)
      }
    } else if (remaining.length > 0) {
      next = remaining[0]
    } else if (repeatMode === 'all' && queue.length > 0) {
      next = queue[0]
    } else if ((!fromAutoEnd || settings.autoplay) && current) {
      const exclude = new Set<number>([current.id, ...playHistoryRef.current.slice(-15).map((t) => t.id)])
      const freshFlow = buildRelatedFlow(current, allTracks, exclude, 15)
      next = freshFlow[0] ?? allTracks[(allTracks.findIndex((t) => t.id === current.id) + 1 + allTracks.length) % allTracks.length]
    } else if (!fromAutoEnd || settings.autoplay) {
      next = allTracks[0] ?? null
    }

    if (!next) {
      setIsPlaying(false)
      return
    }

    // Advance queue and seamlessly top up the related channel flow when running low
    setQueue((previous) => {
      const withoutCurrent = current ? previous.filter((item) => item.id !== current.id) : previous
      const withoutNext = withoutCurrent.filter((item) => item.id !== next.id)
      const baseQueue = repeatMode === 'all' && current
        ? [next, ...withoutNext, current]
        : [next, ...withoutNext]

      if (baseQueue.length <= 3 && settings.autoplay) {
        const exclude = new Set<number>([
          ...baseQueue.map((t) => t.id),
          ...playHistoryRef.current.slice(-15).map((t) => t.id),
        ])
        const topUp = buildRelatedFlow(next, allTracks, exclude, 12)
        return [...baseQueue, ...topUp]
      }
      return baseQueue
    })

    if (!settings.privateSession) {
      setRecentTrackIds((previous) => [next.id, ...previous.filter((id) => id !== next.id)].slice(0, 30))
    }
    setCurrent(next)
    setProgress(0)
    setIsPlaying(true)
  }

  const playPrevious = () => {
    if (!current) {
      playTrack(tracks[0])
      return
    }
    if (progress > 3 && audioRef.current) {
      audioRef.current.currentTime = 0
      setProgress(0)
      return
    }
    const lastPlayed = playHistoryRef.current.pop()
    if (lastPlayed && lastPlayed.id !== current.id) {
      setCurrent(lastPlayed)
      setProgress(0)
      setIsPlaying(true)
      return
    }
    const currentIndex = allTracks.findIndex((track) => track.id === current.id)
    const previous = allTracks[(currentIndex - 1 + allTracks.length) % allTracks.length]
    setCurrent(previous)
    setProgress(0)
    setIsPlaying(true)
  }

  const toggleLike = (track: Track) => {
    const wasLiked = liked.includes(track.id)
    setLiked((previous) =>
      previous.includes(track.id) ? previous.filter((id) => id !== track.id) : [...previous, track.id],
    )
    logActivity(wasLiked ? `Removed “${track.title}” from Liked songs` : `Liked “${track.title}”`)
  }

  const addToQueue = (track: Track) => {
    if (queue.some((item) => item.id === track.id)) {
      setToast(`“${track.title}” is already in your queue`)
      return
    }
    setQueue((previous) => [...previous, track])
    setToast(`Added “${track.title}” to your queue`)
    logActivity(`Added “${track.title}” to your queue`)
  }

  const openArtist = (artistName: string) => {
    const clean = artistName.trim()
    if (!clean) return
    setSelectedArtist(clean)
    setShowNowPlaying(false)
    setShowLyrics(false)
    setQuery('')
    setPage('Artist')
  }

  const openPodcast = (showId: string) => {
    if (!showId) return
    setSelectedPodcast(showId)
    setSelectedArtist('')
    setShowNowPlaying(false)
    setShowLyrics(false)
    setQuery('')
    setPage('Podcast')
  }

  const playCollection = (list: Track[]) => {
    if (list.length === 0) return
    setQueue(list)
    playTrack(list[0], true)
  }


  const createPlaylist = () => {
    setPlaylistName('')
    setPlaylistError('')
    setShowPlaylistDialog(true)
  }

  const submitPlaylist = () => {
    const name = playlistName.trim()
    if (!name) {
      setPlaylistError('Give your playlist a name.')
      return
    }
    if (playlists.some((playlist) => playlist.toLowerCase() === name.toLowerCase())) {
      setPlaylistError('You already have a playlist with that name.')
      return
    }
    if (['Home', 'Discover', 'Trending', 'Collection', 'Liked songs', 'Recently played'].some((reserved) => reserved.toLowerCase() === name.toLowerCase())) {
      setPlaylistError('That name belongs to a built-in page. Try another.')
      return
    }
    setPlaylists((previous) => [...previous, name])
    setPlaylistTracks((previous) => ({ ...previous, [name]: [] }))
    setShowPlaylistDialog(false)
    setPage(name)
    logActivity(`Created the playlist “${name}”`, { important: true, kind: 'playlist' })
  }

  const addCurrentToPlaylist = (playlist: string) => {
    if (!current) {
      setToast('Play a song first, then add it to a playlist')
      return
    }
    if ((playlistTracks[playlist] || []).includes(current.id)) {
      setToast(`“${current.title}” is already in ${playlist}`)
      return
    }
    setPlaylistTracks((previous) => ({
      ...previous,
      [playlist]: [...(previous[playlist] || []), current.id],
    }))
    setToast(`Added to ${playlist}`)
    logActivity(`Added “${current.title}” to ${playlist}`)
  }

  const scrollCarousel = (direction: number) => {
    carouselRef.current?.scrollBy({ left: direction * 460, behavior: 'smooth' })
  }

  const toggleDownload = (track: Track) => {
    const saved = downloaded.includes(track.id)
    setDownloaded((previous) => (saved ? previous.filter((id) => id !== track.id) : [track.id, ...previous]))
    if (saved) {
      setToast(`Removed “${track.title}” from Downloads`)
      logActivity(`Removed “${track.title}” from Downloads`, { kind: 'download' })
    } else {
      logActivity(`Saved “${track.title}” to Downloads`, { important: true, kind: 'download' })
    }
  }

  const toggleFollowArtist = (artistName: string) => {
    const extras = loadLibraryExtras(user.id)
    const exists = extras.followedArtists.some((a) => a.toLowerCase() === artistName.toLowerCase())
    const nextArtists = exists
      ? extras.followedArtists.filter((a) => a.toLowerCase() !== artistName.toLowerCase())
      : [artistName, ...extras.followedArtists]
    saveLibraryExtras(user.id, { ...extras, followedArtists: nextArtists })
    setFollowedArtists(nextArtists)
    setToast(exists ? `Unfollowed ${artistName}` : `Following ${artistName}`)
  }

  // Preload next queued track's HD cover in background for instant, zero-lag skips (skipped when Data Saver is on)
  useEffect(() => {
    if (settings.dataSaver) return
    const nextCover = queue[0]?.cover
    if (!nextCover) return
    const img = new Image()
    img.decoding = 'async'
    img.src = nextCover
  }, [queue, settings.dataSaver])

  const openNowPlaying = () => {
    if (!current) {
      setCurrent(tracks[0])
      setProgress(0)
    }
    setShowNowPlaying(true)
  }

  const openLyrics = () => {
    if (!current) {
      setCurrent(tracks[0])
      setProgress(0)
    }
    setShowLyrics(true)
  }

  const seekTo = (time: number) => {
    setProgress(time)
    if (audioRef.current) audioRef.current.currentTime = time
  }

  const saveTrackLyrics = (trackId: number, text: string) => {
    setSavedLyricsMap((prev) => {
      const next = { ...prev }
      if (text) next[trackId] = text
      else delete next[trackId]
      return next
    })
    setCustomTracks((prev) => prev.map((t) => (t.id === trackId ? { ...t, lyrics: text || undefined } : t)))
    setToast(text ? 'Lyrics saved!' : 'Lyrics cleared')
  }

  const removeCustomTrack = (id: number) => {
    setCustomTracks((prev) => prev.filter((t) => t.id !== id))
    setToast('Removed release')
  }

  const downloadedTracks = useMemo(
    () => downloaded.map((id) => allTracks.find((track) => track.id === id)).filter(Boolean) as Track[],
    [downloaded, allTracks],
  )

  const homeGenreTracks = useMemo(() => {
    if (homeGenre === 'All') return []
    if (homeGenre === 'Gospel Praise') {
      return allTracks.filter((t) => t.category === 'Gospel' && /praise|joy|afrogospel|celebrate|smile|revolution|regular|everyday|hallelujah|light/i.test(`${t.subgenre ?? ''} ${t.mood} ${t.title}`))
    }
    if (homeGenre === 'Gospel Worship') {
      return allTracks.filter((t) => t.category === 'Gospel' && /worship|ebenezer|alagbada|fragrance|faithful|live for|omemma|hosanna|call me/i.test(`${t.subgenre ?? ''} ${t.mood} ${t.title}`))
    }
    return [...customTracks.filter((t) => (t.genre || '').toLowerCase().includes(homeGenre.toLowerCase())), ...tracksForGenre(homeGenre)]
  }, [allTracks, customTracks, homeGenre])


  const initial = (profile.displayName || user.name).trim().charAt(0).toUpperCase() || 'Z'
  const title = query.trim() ? 'Search results' : page
  const audioDuration = duration || (current ? Number(current.duration.split(':')[0]) * 60 + Number(current.duration.split(':')[1]) : 0)

  return (
    <div className={`app-shell ${showQueue ? '' : 'queue-closed'} ${current ? '' : 'no-track'}`} data-lyrics-size={settings.lyricsSize}>
      <header className="topbar">
        <div className="history-buttons">
          <button className="icon-button" onClick={goBack} disabled={history.index === 0} aria-label="Go back"><ChevronLeft /></button>
          <button className="icon-button" onClick={goForward} disabled={history.index >= history.entries.length - 1} aria-label="Go forward"><ChevronRight /></button>
        </div>
        <button
          className="home-pill"
          onClick={() => {
            if (isPhone) {
              setPage('Trending')
              setQuery('')
            } else {
              setPage('Home')
              setQuery('')
              setHomeFilter('All')
            }
          }}
          aria-label={isPhone ? 'Top Charts' : 'Zite home'}
        >
          <Home size={20} className="home-pill-icon" />
          <ZiteMark className="home-pill-gem" />
          <ZiteWordmark className="home-pill-word" />
        </button>
        <label className="search-box">
          <Search size={20} />
          <input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isPhone ? 'Search songs, artists, albums...' : 'Search for songs, artists, albums...'} aria-label="Search music" />
          {query && <button className="clear-search" onClick={() => setQuery('')} aria-label="Clear search"><X size={16} /></button>}
          <span className="search-divider" />
          <button className="browse-button" onClick={() => { setPage(isPhone ? 'Mood' : 'Discover'); setQuery('') }} aria-label={isPhone ? 'Zite Vibe' : 'Browse'}>{isPhone ? <AudioLines size={18} /> : <LayoutGrid size={19} />}</button>
        </label>
        <div className="topbar-actions">
          <div className="menu-wrap activity-wrap">
            <button
              type="button"
              className="icon-button bell-button"
              onClick={toggleActivity}
              aria-label={unreadActivityCount > 0 ? `Notifications, ${unreadActivityCount} unread` : 'Notifications'}
              aria-haspopup="dialog"
              aria-expanded={showActivity}
            >
              <Bell size={19} />
              {unreadActivityCount > 0 && <span className="badge">{unreadActivityCount > 9 ? '9+' : unreadActivityCount}</span>}
            </button>
            {showActivity && (
              <>
                <button type="button" className="menu-scrim" onClick={() => setShowActivity(false)} aria-label="Close notifications" />
                <div className="popover activity-popover" role="dialog" aria-label="Notifications">
                  <div className="popover-head">
                    <strong>Notifications</strong>
                    {activity.length > 0 && <button type="button" onClick={clearActivity}>Clear all</button>}
                  </div>
                  {activity.length === 0
                    ? <p className="popover-empty">You’re all caught up. Likes, queue additions, playlists, and downloads show up here.</p>
                    : (
                      <ul className="activity-list">
                        {activity.map((entry) => (
                          <li key={entry.id} className={`activity-item ${entry.read ? '' : 'is-unread'}`}>
                            <button type="button" className="activity-item-main" onClick={() => dismissActivity(entry.id)} title="Dismiss notification">
                              <span>{entry.text}</span>
                              <small>{timeAgo(entry.time)}</small>
                            </button>
                            <button
                              type="button"
                              className="activity-item-dismiss"
                              onClick={() => dismissActivity(entry.id)}
                              aria-label={`Dismiss notification: ${entry.text}`}
                            >
                              <X size={14} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                </div>
              </>
            )}
          </div>
          <div className="menu-wrap">
            <button className="avatar-button" onClick={() => setShowProfileMenu((open) => !open)} aria-label="Your account">
              <span className="avatar">
                {profile.avatar ? <img src={profile.avatar} alt={profile.displayName} className="avatar-img" /> : initial}
              </span>
              <ChevronDown size={14} className="avatar-chevron" />
            </button>
            {showProfileMenu && (
              <>
                <button className="menu-scrim" onClick={() => setShowProfileMenu(false)} aria-label="Close account menu" />
                <div className="popover profile-popover">
                  <div className="profile-head">
                    <span className="avatar">
                      {profile.avatar ? <img src={profile.avatar} alt="" className="avatar-img" /> : initial}
                    </span>
                    <div><strong>{profile.displayName}</strong><small>@{profile.handle}</small></div>
                  </div>
                  <button onClick={() => { setPage('Profile'); setQuery(''); setShowProfileMenu(false) }}><UserIcon size={16} /> Your profile</button>
                  <button onClick={() => { setPage('Trending'); setQuery(''); setShowProfileMenu(false) }}><TrendingUp size={16} /> Top Charts</button>
                  <button onClick={() => { setPage('New Releases'); setQuery(''); setShowProfileMenu(false) }}><Album size={16} /> New Releases</button>
                  <button onClick={() => { setPage('Create'); setQuery(''); setShowProfileMenu(false) }}><Upload size={16} /> Create</button>
                  <button onClick={() => { setPage('Downloads'); setQuery(''); setShowProfileMenu(false) }}><Download size={16} /> Downloads</button>
                  <button onClick={() => { setPage('Liked songs'); setQuery(''); setShowProfileMenu(false) }}><Heart size={16} /> Liked songs</button>
                  <button onClick={() => { setShowPremiumModal(true); setShowProfileMenu(false) }}><Crown size={16} /> {isPremium ? 'Zite Premium' : 'Go Premium'}</button>
                  <button onClick={() => { setPage('Settings'); setQuery(''); setShowProfileMenu(false) }}><SettingsIcon size={16} /> Settings</button>
                  <button className="sign-out" onClick={() => { audioRef.current?.pause(); setIsPlaying(false); setShowProfileMenu(false); onSignOut() }}><LogOut size={16} /> Sign out</button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <aside className="rail" aria-label="Library">
        <button className="rail-brand" onClick={() => { setPage('Home'); setQuery('') }} aria-label="Zite home">
          <ZiteMark className="rail-gem" />
          <ZiteWordmark className="rail-word" />
        </button>
        <nav className="nav-list" aria-label="Main navigation">
          <NavButton icon={<Home />} label="Home" active={page === 'Home'} onClick={() => { setPage('Home'); setQuery('') }} />
          <NavButton icon={<TrendingUp />} label="Top Charts" active={page === 'Trending'} onClick={() => { setPage('Trending'); setQuery('') }} />
          <NavButton icon={<Compass />} label="Explore" active={page === 'Discover'} onClick={() => { setPage('Discover'); setDiscoverView(null); setQuery('') }} />
          <NavButton icon={<AudioLines />} label="Zite Vibe" active={page === 'Mood'} onClick={() => { setPage('Mood'); setQuery('') }} />
          <NavButton icon={<Album />} label="Your Library" active={page === 'Collection'} onClick={() => { setPage('Collection'); setQuery('') }} />
          <NavButton icon={<Heart />} label="Liked Songs" active={page === 'Liked songs'} onClick={() => { setPage('Liked songs'); setQuery('') }} />
          <NavButton icon={<Download />} label="Downloads" active={page === 'Downloads'} onClick={() => { setPage('Downloads'); setQuery('') }} />
        </nav>
        <p className="rail-label">Browse</p>
        <div className="rail-links">
          <button className={page === 'New Releases' ? 'active' : ''} onClick={() => { setPage('New Releases'); setQuery('') }}><Album size={15} /> New Releases</button>
          <button onClick={() => { setPage('Discover'); setDiscoverView(null); setQuery(''); window.setTimeout(() => contentRef.current?.scrollTo({ top: 320, behavior: 'smooth' }), 60) }}><LayoutGrid size={15} /> Genres</button>
          <button className={page === 'Create' ? 'active' : ''} onClick={() => { setPage('Create'); setQuery('') }}><Upload size={15} /> Create</button>
          <button className={page === 'Profile' ? 'active' : ''} onClick={() => { setPage('Profile'); setQuery('') }}><UserIcon size={15} /> Creator Profile</button>
        </div>
        <div className="rail-premium">
          <strong><Crown size={16} /><span>{isPremium ? 'Zite Premium' : 'Go Premium'}</span></strong>
          <p>{isPremium ? 'Lossless audio & offline saves active.' : 'Enjoy ad-free music, higher quality and more.'}</p>
          <button onClick={() => setShowPremiumModal(true)}>{isPremium ? 'Manage Plan' : <>Upgrade Now <ArrowRight size={13} /></>}</button>
        </div>
        <div className="rail-bottom">
          <button className="rail-create" onClick={createPlaylist} aria-label="Create playlist"><Plus size={19} /></button>
          <button className="rail-avatar" onClick={() => setShowProfileMenu(true)} aria-label="Your account">{initial}</button>
        </div>
      </aside>

      <main className="main-panel">
        <div className="content-scroll" ref={contentRef}>
          {page === 'Home' && !query ? (
            <>
              <div
                className={`hero-wrap ${heroPaused ? 'is-paused' : ''}`}
                onMouseEnter={() => setHeroPaused(true)}
                onMouseLeave={() => setHeroPaused(false)}
              >
                <section
                  className={`hero hero-exact ${heroIndex % HERO_BANNERS.length === 2 ? 'hero-banner-full' : ''}`}
                  aria-label="Featured on Zite"
                >
                  <picture className="hero-picture">
                    <source media="(max-width: 760px)" srcSet="/hero-mobile-exact.jpg" />
                    <img
                      className={`hero-media hero-slide ${heroIndex % HERO_BANNERS.length === 0 ? 'is-active' : ''}`}
                      src="/hero-woman-exact.png"
                      alt=""
                    />
                  </picture>
                  <img
                    className={`hero-media hero-slide ${heroIndex % HERO_BANNERS.length === 1 ? 'is-active' : ''}`}
                    src="/hero-mobile-exact.jpg"
                    alt=""
                  />
                  <img
                    className={`hero-media hero-slide hero-slide3-bg ${heroIndex % HERO_BANNERS.length === 2 ? 'is-active' : ''}`}
                    src="/hero-zite-player-hd.jpg"
                    alt=""
                    aria-hidden="true"
                  />
                  <picture className="hero-picture">
                    <source media="(max-width: 760px)" srcSet="/hero-zite-player.jpg" />
                    <img
                      className={`hero-media hero-slide hero-slide3-fg ${heroIndex % HERO_BANNERS.length === 2 ? 'is-active' : ''}`}
                      src="/hero-zite-player-hd.jpg"
                      alt="Zite Player — Stream. Discover. Enjoy."
                    />
                  </picture>
                  {heroIndex % HERO_BANNERS.length === 2 && (
                    <button
                      type="button"
                      className="hero-full-hit"
                      onClick={() => playTrack(heroSlides[2] ?? heroTrack)}
                      aria-label="Play now with Zite Player"
                    />
                  )}
                  <div className="hero-copy">
                    <span className="hero-chip"><span className="chip-wide">Zite Music</span><span className="chip-phone">Feel the Music</span></span>
                    <h1>Stream. Discover.<span>Enjoy.</span></h1>
                    <p>Your favourite music, anytime, anywhere.</p>
                    <button className="hero-play" onClick={() => playTrack(heroSlides[heroIndex % (heroSlides.length || 1)] ?? heroTrack)}><Play size={15} fill="currentColor" /> Play Now</button>
                  </div>
                  <div className="hero-controls">
                    <button className="hero-arrow" onClick={() => setHeroIndex((index) => (index - 1 + HERO_BANNERS.length) % HERO_BANNERS.length)} aria-label="Previous banner"><ChevronLeft size={16} /></button>
                    <button className="hero-arrow" onClick={() => setHeroIndex((index) => (index + 1) % HERO_BANNERS.length)} aria-label="Next banner"><ChevronRight size={16} /></button>
                  </div>
                </section>
                <div className="hero-dots" role="tablist" aria-label="Featured banners">
                  {HERO_BANNERS.map((_, index) => {
                    const active = index === heroIndex % HERO_BANNERS.length
                    return (
                      <button
                        key={`hero-dot-${index}`}
                        role="tab"
                        aria-selected={active}
                        className={active ? 'on' : ''}
                        onClick={() => setHeroIndex(index)}
                        aria-label={`Banner ${index + 1}`}
                      >
                        {active && <span key={`bar-${heroIndex}`} className="hero-dot-fill" />}
                      </button>
                    )
                  })}
                </div>
              </div>

              <p className="mobile-greeting">Good <span>{greeting}</span></p>
              <div className="chips" role="tablist" aria-label="Home">
                {(['All', 'Liked songs'] as const).map((chip) => (
                  <button key={chip} role="tab" aria-selected={homeFilter === chip} className={`chip ${homeFilter === chip ? 'selected' : ''}`} onClick={() => setHomeFilter(chip)}>{chip}</button>
                ))}
              </div>

              <SectionHeading title="Recently Played" action="See all" onAction={() => setPage(recentTracks.length ? 'Recently played' : 'Discover')} />
              <div className="quick-grid">
                {quickTracks.map((track) => (
                  <button className="quick-card" key={track.id} onClick={() => playTrack(track)} aria-label={`Play ${track.title}`}>
                    <img onError={coverFallback} src={track.cover} alt="" />
                    <span className="quick-copy"><span className="quick-title">{track.title}</span><span className="quick-artist artist-link" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); openArtist(track.artist) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openArtist(track.artist) } }}>{track.artist}</span></span>
                    <span className="quick-play"><Play size={15} fill="currentColor" /></span>
                  </button>
                ))}
              </div>
              {homeTracks.length === 0 && <p className="home-empty">Nothing here yet — like a song from this collection and it will appear here.</p>}

              <section className="section-block">
                <SectionHeading title="Browse Categories" action="See all" onAction={() => { setPage('Discover'); setQuery('') }} />
                <div className="cat-grid">
                  <button className="cat-card" onClick={() => { setPage('Playlists'); setQuery('') }} style={{ '--cat-a': '#5b1fb8', '--cat-b': '#200c42', '--cat-art': 'url(/cat-playlists.jpg)' } as React.CSSProperties}><span className="cat-label">Playlists</span><img className="cat-art" onError={coverFallback} src={tracksForCollection('african-heat')[0]?.cover} alt="" loading="lazy" /><span className="cat-go"><ChevronRight size={14} /></span></button>
                  <button className="cat-card" onClick={() => { setPage('Trending'); setQuery('') }} style={{ '--cat-a': '#2d8a1e', '--cat-b': '#0d260b', '--cat-art': 'url(/cat-charts.jpg)' } as React.CSSProperties}><span className="cat-label">Top Charts</span><img className="cat-art" onError={coverFallback} src={songChart[0]?.cover} alt="" loading="lazy" /><span className="cat-go"><ChevronRight size={14} /></span></button>
                  <button className="cat-card" onClick={() => { setPage('New Releases'); setQuery('') }} style={{ '--cat-a': '#8c3b10', '--cat-b': '#2c1206', '--cat-art': 'url(/cat-new.jpg)' } as React.CSSProperties}><span className="cat-label">New Releases</span><img className="cat-art" onError={coverFallback} src={homeFeed[0]?.cover} alt="" loading="lazy" /><span className="cat-go"><ChevronRight size={14} /></span></button>
                  <button className="cat-card" onClick={() => { setPage('Mood'); setQuery('') }} style={{ '--cat-a': '#1754a8', '--cat-b': '#081b38', '--cat-art': 'url(/cat-mood.jpg)' } as React.CSSProperties}><span className="cat-label">Zite Vibe</span><img className="cat-art" onError={coverFallback} src={tracksForMood(moods[0]?.id ?? 'calm')[0]?.cover} alt="" loading="lazy" /><span className="cat-go"><ChevronRight size={14} /></span></button>
                </div>
              </section>

              <div className="genre-filter-bar" role="tablist" aria-label="Filter home by genre">
                {[
                  { id: 'All', label: 'All' },
                  { id: 'Gospel Praise', label: 'Gospel Praise' },
                  { id: 'Gospel Worship', label: 'Gospel Worship' },
                  { id: 'afrobeats', label: 'Afrobeats' },
                  { id: 'hip-hop', label: 'Hip-Hop & Rap' },
                  { id: 'rnb', label: 'R&B & Soul' },
                  { id: 'pop', label: 'Pop' },
                  { id: 'electronic', label: 'Electronic' },
                  { id: 'jazz', label: 'Jazz & Lo-Fi' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={homeGenre === tab.id}
                    className={`genre-pill ${homeGenre === tab.id ? 'active' : ''}`}
                    onClick={() => setHomeGenre(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {homeGenre !== 'All' ? (
                <section className="section-block">
                  <SectionHeading
                    title={genres.find((g) => g.id === homeGenre)?.name ?? homeGenre}
                    action={homeGenreTracks.length > 0 ? 'Play all' : 'Back to All'}
                    onAction={() => (homeGenreTracks.length > 0 ? playCollection(homeGenreTracks) : setHomeGenre('All'))}
                  />
                  <TrackTable tracks={homeGenreTracks.slice(0, 25)} current={current} isPlaying={isPlaying} liked={liked} onPlay={playTrack} onLike={toggleLike} onQueue={addToQueue} onOpenArtist={openArtist} />
                </section>
              ) : (
                <>
              <section className="section-block">
                <SectionHeading title="Trending Now" action="See all" onAction={() => setPage('Trending')} />
                <NigeriaTrend layout="strip" limit={10} currentTrackId={current?.id ?? null} isPlaying={isPlaying} onPlayTrack={playTrack} onOpenArtist={openArtist} />
              </section>

              <section className="section-block">
                <SectionHeading
                  title={jumpBackIn.length > 0 ? 'Jump Back In' : 'Featured Releases'}
                  action="See all"
                  onAction={() => setPage(jumpBackIn.length > 0 ? 'Recently played' : 'Discover')}
                />
                <div className="luxury-shelf">
                  {(jumpBackIn.length > 0 ? jumpBackIn : [...customTracks, ...featuredShelf]).slice(0, 10).map((track) => {
                    const active = current?.id === track.id
                    return (
                      <button
                        type="button"
                        key={track.id}
                        className={`luxury-card ${active ? 'is-current' : ''}`}
                        onClick={() => playTrack(track)}
                      >
                        <span className="luxury-card-art">
                          <img onError={coverFallback} src={track.cover} alt="" loading="lazy" decoding="async" />
                          <span className="luxury-card-play" aria-hidden="true">
                            {active && isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                          </span>
                        </span>
                        <strong className="luxury-card-title">{track.title}</strong>
                        <small className="luxury-card-sub artist-link" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); openArtist(track.artist) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openArtist(track.artist) } }}>{track.artist}</small>
                      </button>
                    )
                  })}
                </div>
              </section>

              <section className="section-block">
                <SectionHeading
                  title="Editors' Global Picks"
                  action="Explore all"
                  onAction={() => { setPage('Discover'); setDiscoverView(null) }}
                />
                <div className="luxury-shelf">
                  {editorsPicks.map((track) => {
                      const active = current?.id === track.id
                      return (
                        <button
                          type="button"
                          key={track.id}
                          className={`luxury-card ${active ? 'is-current' : ''}`}
                          onClick={() => playTrack(track)}
                        >
                          <span className="luxury-card-art">
                            <img onError={coverFallback} src={track.cover} alt="" loading="lazy" decoding="async" />
                            <span className="luxury-card-play" aria-hidden="true">
                              {active && isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                            </span>
                          </span>
                          <strong className="luxury-card-title">{track.title}</strong>
                          <small className="luxury-card-sub artist-link" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); openArtist(track.artist) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openArtist(track.artist) } }}>{track.artist}</small>
                        </button>
                      )
                    })}
                </div>
              </section>

              <section className="section-block">
                <SectionHeading
                  title="Podcasts & Shows"
                  action="See all"
                  onAction={() => { setPage('Collection'); setQuery('') }}
                />
                <div className="podcast-shelf">
                  {PODCAST_SHOWS.map((show) => {
                    const episodes = podcastEpisodesForShow(show.id)
                    const latest = episodes[0]
                    const active = episodes.some((episode) => episode.id === current?.id)
                    return (
                      <button
                        type="button"
                        key={`pod-${show.id}`}
                        className={`podcast-card ${active ? 'is-current' : ''}`}
                        onClick={() => openPodcast(show.id)}
                      >
                        <span className="podcast-art">
                          <img onError={coverFallback} src={show.cover} alt={show.name} loading="lazy" decoding="async" />
                          <span className="podcast-badge"><Mic2 size={11} /> {show.region === 'Africa' ? 'AFRICA' : 'GLOBAL'}</span>
                          <span className="podcast-dur">{show.episodeCount} episodes</span>
                          <span className="podcast-play" aria-hidden="true">
                            {active && isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                          </span>
                        </span>
                        <span className="podcast-meta">
                          <span className="podcast-tag">{show.category}</span>
                          <strong className="podcast-title">{show.name}</strong>
                          <small className="podcast-host">{show.host}{latest ? ` · ${latest.duration}` : ''}</small>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </section>

              <section className="section-block">
                <div className="section-heading">
                  <h2>Made for you</h2>
                  <div className="carousel-buttons">
                    <button onClick={() => scrollCarousel(-1)} aria-label="Scroll left"><ChevronLeft size={17} /></button>
                    <button onClick={() => scrollCarousel(1)} aria-label="Scroll right"><ChevronRight size={17} /></button>
                  </div>
                </div>
                <div className="promo-scroller" ref={carouselRef}>
                  <article className="promo-card">
                    <div className="promo-copy">
                      <span className="promo-step"><span className="live-dot" /> 01 — DAILY MIX</span>
                      <h3>Find your kind of quiet.</h3>
                      <p>Soft edges, warm light, and songs that feel like exhaling.</p>
                      <div className="promo-actions">
                        <button className="promo-primary" onClick={() => playTrack(heroTrack)}><Play size={15} fill="currentColor" /> Play the mix</button>
                        <button className="promo-secondary" onClick={() => setPage('Discover')}>Show more</button>
                      </div>
                    </div>
                    <div className="promo-art"><img onError={coverFallback} src={heroTrack.cover} alt="" /></div>
                  </article>
                  {mixTracks.map((track, index) => (
                    <article className="mix-card" key={track.id}>
                      <button className="mix-cover" onClick={() => playTrack(track)} aria-label={`Play ${track.title}`}>
                        <img onError={coverFallback} src={track.cover} alt={`${track.album} cover`} />
                        <span className="cover-play"><Play size={18} fill="currentColor" /></span>
                      </button>
                      <button className="mix-title" onClick={() => playTrack(track)}>{['Golden hour glow', 'The long way home', 'A little daydream', 'Sunday soft'][index]}</button>
                      <p>{track.mood} · Zite mix</p>
                    </article>
                  ))}
                </div>
              </section>

              {freshTracks.length > 0 && (
                <section className="section-block">
                  <SectionHeading title="Popular right now" action="Show all" onAction={() => setPage('Discover')} />
                  <TrackTable tracks={freshTracks} current={current} isPlaying={isPlaying} liked={liked} onPlay={playTrack} onLike={toggleLike} onQueue={addToQueue} onOpenArtist={openArtist} compact />
                </section>
              )}

              <section className="section-block">
                <SectionHeading title={recentTracks.length ? 'Recently played' : 'A few more for you'} action="Show all" onAction={() => setPage(recentTracks.length ? 'Recently played' : 'Discover')} />
                <TrackTable tracks={recentTracks.length ? recentTracks.slice(0, 5) : moreTracks.length ? moreTracks : tracks.slice(0, 5)} current={current} isPlaying={isPlaying} liked={liked} onPlay={playTrack} onLike={toggleLike} onQueue={addToQueue} onOpenArtist={openArtist} compact />
              </section>
                </>
              )}
            </>
          ) : page === 'New Releases' && !query ? (
            <NewReleasesView
              current={current}
              isPlaying={isPlaying}
              liked={liked}
              customTracks={customTracks}
              fallbackTracks={modernTracks}
              onPlayTrack={playTrack}
              onPlayCollection={playCollection}
              onToggleLike={toggleLike}
              onAddToQueue={addToQueue}
              onOpenArtist={openArtist}
              coverFallback={coverFallback}
            />
          ) : page === 'Create' && !query ? (
            <CreateView
              creatorName={profile.displayName || user.name || 'Zite Creator'}
              current={current}
              isPlaying={isPlaying}
              customTracks={customTracks}
              onPublish={(created, publishedLyrics) => {
                setCustomTracks((prev) => [created, ...prev])
                if (publishedLyrics) {
                  setSavedLyricsMap((prev) => ({ ...prev, [created.id]: publishedLyrics }))
                }
                logActivity(`Published “${created.title}” to Zite!`, { important: true, kind: 'upload' })
                playTrack(created)
              }}
              onPlayTrack={playTrack}
              onPlayCollection={playCollection}
              onRemoveTrack={removeCustomTrack}
              coverFallback={coverFallback}
            />
          ) : page === 'Profile' && !query ? (
            <ProfileView
              user={user}
              profile={profile}
              customTracks={customTracks}
              likedTracks={likedTracks}
              playlists={playlists}
              playlistTracks={playlistTracks}
              recentCount={recentTrackIds.length}
              onSaveProfile={setProfile}
              onPlayTrack={playTrack}
              onPlayCollection={playCollection}
              onRemoveCustomTrack={removeCustomTrack}
              onOpenPlaylist={(name) => { setPage(name); setQuery('') }}
              onGoUpload={() => { setPage('Create'); setQuery('') }}
              onToast={setToast}
              coverFallback={coverFallback}
            />
          ) : page === 'Playlists' && !query ? (
            <section className="playlists-view">
              <div className="section-heading">
                <h2>Your Playlists</h2>
                <button onClick={createPlaylist}><Plus size={14} /> New playlist</button>
              </div>
              <div className="mood-grid">
                {playlists.map((pl) => {
                  const ids = playlistTracks[pl] || []
                  const plTracks = ids.map((id) => tracks.find((t) => t.id === id)).filter(Boolean) as Track[]
                  return (
                    <button key={pl} className="mood-card" onClick={() => setPage(pl)}>
                      <span className="mood-count">{plTracks.length}</span>
                      <strong>{pl}</strong>
                      <small>{plTracks.length === 0 ? 'Empty playlist — add songs from any track' : `${plTracks[0].title} & more`}</small>
                    </button>
                  )
                })}
                <button className="mood-card" onClick={createPlaylist}>
                  <span className="mood-count">+</span>
                  <strong>Create Playlist</strong>
                  <small>Start a fresh custom mix</small>
                </button>
              </div>
            </section>
          ) : page === 'Downloads' && !query ? (
            <section className="downloads-view">
              <div className="section-heading">
                <h2>Downloads</h2>
                {downloadedTracks.length > 0 && <button onClick={() => playCollection(downloadedTracks)}>Play all</button>}
              </div>
              {downloadedTracks.length > 0 ? (
                <TrackTable tracks={downloadedTracks} current={current} isPlaying={isPlaying} liked={liked} onPlay={playTrack} onLike={toggleLike} onQueue={addToQueue} onOpenArtist={openArtist} />
              ) : (
                <div className="empty-state">
                  <div><Download size={24} /></div>
                  <h3>No saved downloads yet</h3>
                  <p>Open any song in Now Playing and click Save to Downloads to keep it ready here.</p>
                  <button className="text-button" onClick={() => setPage('Home')}>Browse Home <ChevronRight size={15} /></button>
                </div>
              )}
            </section>
          ) : page === 'Mood' && !query ? (
            <VibeView
              userId={user.id}
              current={current}
              isPlaying={isPlaying}
              liked={liked}
              recentIds={recentTrackIds}
              allTracks={allTracks}
              onPlayTrack={playTrack}
              onPlayCollection={playCollection}
              onToggleLike={toggleLike}
              onAddToQueue={addToQueue}
              onOpenMoodDiscover={(moodId) => { setPage('Discover'); setDiscoverView({ kind: 'mood', id: moodId }) }}
              onOpenArtist={openArtist}
              coverFallback={coverFallback}
            />
          ) : page === 'Trending' && !query ? (
            <section className="trending-view charts-pro">
              <header className="trending-head">
                <p className="eyebrow"><span className="live-dot" /> TRENDING IN NIGERIA</p>
                <h1>What Naija<br /><span>is playing.</span></h1>
                <p className="trending-intro">Nigeria’s biggest Afrobeats, Gospel, and trending records — updated live.</p>
                <div className="trending-actions">
                  <button type="button" className="promo-primary" onClick={() => playCollection(songChart.slice(0, 10))}><Play size={15} fill="currentColor" /> Play the top 10</button>
                  <button type="button" className="promo-secondary" onClick={() => playCollection(gospelChart.slice(0, 10))}><Sparkles size={15} /> Gospel on repeat</button>
                </div>
              </header>

              <div className="charts-tabs" role="tablist" aria-label="Top charts categories">
                <button type="button" role="tab" aria-selected={chartTab === 'trending'} className={chartTab === 'trending' ? 'active' : ''} onClick={() => setChartTab('trending')}>
                  Top 10 Trending
                </button>
                <button type="button" role="tab" aria-selected={chartTab === 'songs'} className={chartTab === 'songs' ? 'active' : ''} onClick={() => setChartTab('songs')}>
                  Top 10 Songs
                </button>
                <button type="button" role="tab" aria-selected={chartTab === 'gospel'} className={chartTab === 'gospel' ? 'active' : ''} onClick={() => setChartTab('gospel')}>
                  Top 10 Gospel
                </button>
                <button type="button" role="tab" aria-selected={chartTab === 'podcasts'} className={chartTab === 'podcasts' ? 'active' : ''} onClick={() => setChartTab('podcasts')}>
                  Top Podcasts
                </button>
              </div>

              {chartTab === 'trending' && (
                <section className="section-block">
                  <SectionHeading title="Top 10 Trending Now" />
                  <NigeriaTrend limit={10} currentTrackId={current?.id ?? null} isPlaying={isPlaying} onPlayTrack={playTrack} onOpenArtist={openArtist} />
                </section>
              )}

              {chartTab === 'songs' && (
                <section className="section-block">
                  <SectionHeading title="Top 10 Most Played" action="Play all" onAction={() => playCollection(songChart.slice(0, 10))} />
                  <TrackTable tracks={songChart.slice(0, 10)} current={current} isPlaying={isPlaying} liked={liked} onPlay={playTrack} onLike={toggleLike} onQueue={addToQueue} onOpenArtist={openArtist} compact />
                </section>
              )}

              {chartTab === 'gospel' && (
                <section className="section-block">
                  <SectionHeading title="Top 10 Gospel & Worship" action="Play all" onAction={() => playCollection(gospelChart.slice(0, 10))} />
                  <TrackTable tracks={gospelChart.slice(0, 10)} current={current} isPlaying={isPlaying} liked={liked} onPlay={playTrack} onLike={toggleLike} onQueue={addToQueue} onOpenArtist={openArtist} compact />
                </section>
              )}

              {chartTab === 'podcasts' && (
                <section className="section-block">
                  <SectionHeading title="Top Podcasts — Africa & Global" action="Play latest" onAction={() => playCollection(PODCAST_SHOWS.map((show) => { const first = podcastEpisodesForShow(show.id)[0]; return first ? podcastToTrack(first) : null }).filter((track): track is Track => track !== null))} />
                  <ol className="ng-list ng-list-pro">
                    {PODCAST_SHOWS.slice(0, 10).map((show, idx) => {
                      const episodes = podcastEpisodesForShow(show.id)
                      const latest = episodes[0]
                      if (!latest) return null
                      const active = current?.id === latest.id && isPlaying
                      return (
                        <li
                          className={`ng-row ng-row-pro ${idx < 3 ? 'is-top3' : ''} ${active ? 'is-playing' : ''}`}
                          key={`chart-pod-${show.id}`}
                          role="button"
                          tabIndex={0}
                          onClick={() => openPodcast(show.id)}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPodcast(show.id) } }}
                        >
                          <span className={`ng-rank ${idx === 0 ? 'rank-one' : ''}`}>{String(idx + 1).padStart(2, '0')}</span>
                          <img className="ng-art" src={show.cover} onError={coverFallback} alt="" loading="lazy" decoding="async" />
                          <span className="ng-copy">
                            <strong>{show.name}</strong>
                            <small>{show.host}{show.organization && show.organization !== show.host ? ` · ${show.organization}` : ''} · {show.region} · {show.category} · {episodes.length} episodes</small>
                          </span>
                          <span className="ng-plays"><strong>{latest.duration}</strong></span>
                          <button
                            type="button"
                            className={`ng-play ${active ? 'is-playing' : ''}`}
                            onClick={(e) => { e.stopPropagation(); playTrack(podcastToTrack(latest)) }}
                            aria-label={active ? `Pause ${show.name}` : `Play latest ${show.name}`}
                          >
                            {active ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
                          </button>
                        </li>
                      )
                    })}
                  </ol>
                </section>
              )}

              <section className="section-block">
                <SectionHeading
                  title="Rising Sounds"
                  action={activeTrend && activeTrend.tracks.length > 0 ? 'Play mix' : undefined}
                  onAction={activeTrend && activeTrend.tracks.length > 0 ? () => playCollection(activeTrend.tracks.slice(0, 10)) : undefined}
                />
                <div className="charts-waves" role="tablist" aria-label="Rising sounds">
                  {risingTopics.map((topic) => (
                    <button
                      type="button"
                      key={topic.id}
                      className={`wave-pill ${activeTrend?.id === topic.id ? 'active' : ''}`}
                      onClick={() => setSelectedTrend(topic.id)}
                    >
                      <span>#{topic.tag}</span>
                      {topic.rising && <em>Rising</em>}
                    </button>
                  ))}
                </div>
                {activeTrend && activeTrend.tracks.length > 0 && (
                  <div className="luxury-shelf" style={{ marginTop: 14 }}>
                    {activeTrend.tracks.slice(0, 10).map((track) => {
                      const active = current?.id === track.id
                      return (
                        <button
                          type="button"
                          key={track.id}
                          className={`luxury-card ${active ? 'is-current' : ''}`}
                          onClick={() => playTrack(track)}
                        >
                          <span className="luxury-card-art">
                            <img onError={coverFallback} src={track.cover} alt="" loading="lazy" decoding="async" />
                            <span className="luxury-card-play" aria-hidden="true">
                              {active && isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                            </span>
                          </span>
                          <strong className="luxury-card-title">{track.title}</strong>
                          <small className="luxury-card-sub artist-link" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); openArtist(track.artist) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openArtist(track.artist) } }}>{track.artist}</small>
                        </button>
                      )
                    })}
                  </div>
                )}
              </section>
            </section>
          ) : page === 'Discover' && !query ? (
            <section className="browse-view">
              {discoverView ? (
                <>
                  <div className="browse-toolbar">
                    <button className="browse-back" onClick={() => { setDiscoverView(null); setDiscoverSubgenre(null) }}><ChevronLeft size={15} /> Browse</button>
                    <div className="browse-toolbar-title">
                      <p className="eyebrow">{discoverView.kind === 'genre' ? 'GENRE' : discoverView.kind === 'mood' ? 'MOOD' : discoverView.kind === 'collection' ? 'COLLECTION' : 'CATALOGUE'}</p>
                      <h1>{discoverTitle}<span>.</span></h1>
                      <p className="welcome-subtitle">{discoverBlurb}</p>
                    </div>
                  </div>
                  {discoverGenreInfo && (
                    <div className="subgenre-row">
                      <button className={`filter-chip ${discoverSubgenre === null ? 'selected' : ''}`} onClick={() => setDiscoverSubgenre(null)}>All</button>
                      {discoverGenreInfo.subgenres.map((subgenre) => {
                        const count = subgenreCount(discoverGenreInfo.id, subgenre.id)
                        if (!count) return null
                        return <button key={subgenre.id} className={`filter-chip ${discoverSubgenre === subgenre.id ? 'selected' : ''}`} onClick={() => setDiscoverSubgenre(subgenre.id)}>{subgenre.name}</button>
                      })}
                    </div>
                  )}
                  <TrackTable
                    tracks={browseTracks.slice(0, 250)}
                    current={current}
                    isPlaying={isPlaying}
                    liked={liked}
                    onPlay={playTrack}
                    onLike={toggleLike}
                    onQueue={addToQueue}
                    onOpenArtist={openArtist}
                  />
                  {browseTracks.length > 250 && <p className="browse-note">Showing the first 250 of {browseTracks.length.toLocaleString()} — search to narrow it down.</p>}
                  {browseTracks.length === 0 && <p className="browse-note">Nothing in this collection yet. It fills up as the catalogue grows.</p>}
                </>
              ) : (
                <>
                  <header className="browse-head">
                    <p className="eyebrow">DISCOVER</p>
                    <h1>Explore Zite<span>.</span></h1>
                    <p className="welcome-subtitle">Curated collections, genres, and global sounds — tailored for every moment.</p>
                  </header>

                  <section className="section-block">
                    <SectionHeading title="Straight from Africa" action="Show all" onAction={() => setDiscoverView({ kind: 'collection', id: 'african-heat' })} />
                    <div className="africa-row">
                      {africaShelf.map((track) => (
                        <button className="africa-card" key={track.id} onClick={() => playTrack(track)} aria-label={`Play ${track.title}`}>
                          <span className="africa-art">
                            <img onError={coverFallback} src={track.cover} alt="" loading="lazy" decoding="async" />
                            <span className="cover-play"><Play size={16} fill="currentColor" /></span>
                          </span>
                          <strong>{track.title}</strong>
                          <small><span className="artist-link" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); openArtist(track.artist) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openArtist(track.artist) } }}>{track.artist}</span>{track.country ? ` · ${track.country}` : ''}</small>
                        </button>
                      ))}
                    </div>
                  </section>

                  <SectionHeading title="Collections" />
                  <div className="collection-grid">
                    {collections.filter((collection) => tracksForCollection(collection.id).length > 0).map((collection) => (
                      <button
                        key={collection.id}
                        className="collection-card"
                        onClick={() => setDiscoverView({ kind: 'collection', id: collection.id })}
                        style={{ '--tile-a': collection.colors[0], '--tile-b': collection.colors[1] } as React.CSSProperties}
                      >
                        <span className="collection-art">
                          {tracksForCollection(collection.id).slice(0, 3).map((track) => <img onError={coverFallback} key={track.id} src={track.cover} alt="" loading="lazy" decoding="async" />)}
                        </span>
                        <span className="collection-copy">
                          <strong>{collection.name}</strong>
                          <span>{collection.blurb}</span>
                        </span>
                      </button>
                    ))}
                  </div>

                  <SectionHeading title="Genres" />
                  <div className="browse-grid">
                    <button className="browse-tile" onClick={() => { setDiscoverSubgenre(null); setDiscoverView({ kind: 'all', id: 'all' }) }} style={{ '--tile-a': '#0b3a1e', '--tile-b': '#157a3c' } as React.CSSProperties}>
                      <span className="browse-tile-name">All Music</span>
                      <span className="browse-tile-art">{tracks.slice(0, 2).map((track) => <img onError={coverFallback} key={track.id} src={track.cover} alt="" loading="lazy" decoding="async" />)}</span>
                    </button>
                    {genres.map((genre) => (
                      <button
                        key={genre.id}
                        className="browse-tile"
                        onClick={() => { setDiscoverSubgenre(null); setDiscoverView({ kind: 'genre', id: genre.id }) }}
                        style={{ '--tile-a': genre.colors[0], '--tile-b': genre.colors[1] } as React.CSSProperties}
                      >
                        <span className="browse-tile-name">{genre.name}</span>
                        <span className="browse-tile-art">{tracksForGenre(genre.id).slice(0, 2).map((track) => <img onError={coverFallback} key={track.id} src={track.cover} alt="" loading="lazy" decoding="async" />)}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
          ) : page === 'Podcast' && selectedPodcast && !query ? (
            <PodcastView
              showId={selectedPodcast}
              current={current}
              isPlaying={isPlaying}
              liked={liked}
              onBack={goBack}
              onPlayTrack={playTrack}
              onPlayCollection={playCollection}
              onToggleLike={toggleLike}
              onAddToQueue={addToQueue}
              coverFallback={coverFallback}
            />
          ) : page === 'Artist' && selectedArtist && !query ? (
            <ArtistView
              userId={user.id}
              artistName={selectedArtist}
              allTracks={allTracks}
              current={current}
              isPlaying={isPlaying}
              liked={liked}
              onBack={goBack}
              onPlayTrack={playTrack}
              onPlayCollection={playCollection}
              onToggleLike={toggleLike}
              onAddToQueue={addToQueue}
              onOpenArtist={openArtist}
              onToast={setToast}
              creatorProfile={{ name: profile.displayName || user.name || '', avatar: profile.avatar }}
              coverFallback={coverFallback}
            />
          ) : page === 'Collection' && !query ? (
            <LibraryView
              userId={user.id}
              profile={profile}
              playlists={playlists}
              playlistSongs={playlistSongs}
              likedCount={likedTracks.length}
              allTracks={allTracks}
              recentTracks={recentTracks}
              likedTracks={likedTracks}
              onOpenLiked={() => { setPage('Liked songs'); setQuery('') }}
              onOpenPlaylist={(name) => { setPage(name); setQuery('') }}
              onCreatePlaylist={createPlaylist}
              onCreateNamedPlaylist={(name, trackIds = [], toastMessage) => {
                const clean = name.trim()
                if (!clean) return false
                if (playlists.some((pl) => pl.toLowerCase() === clean.toLowerCase())) return false
                if (['Home', 'Discover', 'Trending', 'Collection', 'Liked songs', 'Recently played', 'Create', 'Settings', 'Profile', 'New Releases', 'Mood', 'Downloads', 'Playlists'].some((r) => r.toLowerCase() === clean.toLowerCase())) return false
                setPlaylists((previous) => [...previous, clean])
                setPlaylistTracks((previous) => ({ ...previous, [clean]: trackIds }))
                logActivity(toastMessage || `Created “${clean}”`, { important: true, kind: 'playlist' })
                if (trackIds.length > 0) {
                  setPage(clean)
                  setQuery('')
                }
                return true
              }}
              onImportLocalTracks={(imported) => {
                if (imported.length === 0) return
                setCustomTracks((prev) => [...imported, ...prev])
                logActivity(`Imported ${imported.length} ${imported.length === 1 ? 'track' : 'tracks'}`, { important: true, kind: 'upload' })
                playTrack(imported[0])
              }}
              onOpenCreatorStudio={() => { setPage('Create'); setQuery('') }}
              onOpenProfile={() => { setPage('Profile'); setQuery('') }}
              onPlayTrack={playTrack}
              onOpenPodcast={openPodcast}
              onSearchArtist={openArtist}
              onToast={setToast}
              coverFallback={coverFallback}
            />
          ) : page === 'Settings' && !query ? (
            <SettingsView
              user={user}
              profile={profile}
              settings={settings}
              isPremium={isPremium}
              sleepTimerMode={sleepTimerMode}
              sleepSecondsLeft={sleepSecondsLeft}
              stats={{
                liked: liked.length,
                downloads: downloaded.length,
                playlists: playlists.length,
                recent: recentTrackIds.length,
                uploads: customTracks.length,
              }}
              onUpdateSettings={updateSettings}
              onResetSettings={() => setSettings(DEFAULT_SETTINGS)}
              onChangeSleepTimer={handleSleepTimer}
              onOpenProfile={() => { setPage('Profile'); setQuery('') }}
              onOpenPremium={() => setShowPremiumModal(true)}
              onClearHistory={() => {
                setRecentTrackIds([])
                setActivity([])
                setToast('Listening history cleared')
              }}
              onClearDownloads={() => {
                setDownloaded([])
                setToast('Saved downloads cleared')
              }}
              onClearLyricsCache={() => {
                clearLyricsCache()
                setToast('Lyrics cache cleared')
              }}
              onSignOut={() => {
                audioRef.current?.pause()
                setIsPlaying(false)
                onSignOut()
              }}
              onToast={setToast}
            />
          ) : (
            <section className="library-view">
              <div className="library-heading">
                <p className="eyebrow">{query ? 'YOUR SEARCH' : page === 'Liked songs' ? 'YOUR COLLECTION' : playlists.includes(page) ? 'PLAYLIST' : 'YOUR MUSIC'}</p>
                <h1>{title}<span>.</span></h1>
                <p className="welcome-subtitle">{query ? `Songs, artists and albums matching “${query}”` : `${visibleTracks.length} ${visibleTracks.length === 1 ? 'track' : 'tracks'} to make the moment yours`}</p>
              </div>
              <TrackTable tracks={visibleTracks} current={current} isPlaying={isPlaying} liked={liked} onPlay={playTrack} onLike={toggleLike} onQueue={addToQueue} onOpenArtist={openArtist} />
              {visibleTracks.length === 0 && <div className="empty-state"><div><Search size={24} /></div><h3>{query ? 'No matches just yet' : page === 'Recently played' ? 'Nothing in your history yet' : 'This is your blank canvas'}</h3><p>{query ? 'Try another song, artist, album, or mood.' : page === 'Recently played' ? 'Your listening history will show up here as you play songs.' : 'Add songs as you explore and build this collection.'}</p>{!query && <button className="text-button" onClick={() => setPage('Discover')}>Discover something new <ChevronRight size={15} /></button>}</div>}
            </section>
          )}
        </div>
      </main>

      <nav className="mobile-nav" aria-label="Main navigation">
        <NavButton icon={<Home fill={page === 'Home' && !query ? 'currentColor' : 'none'} />} label="Home" active={page === 'Home' && !query} onClick={() => { setPage('Home'); setQuery('') }} />
        <NavButton icon={<Compass />} label="Explore" active={(page === 'Discover' || page === 'Trending' || page === 'New Releases') && !query} onClick={() => { setPage('Discover'); setQuery('') }} />
        <NavButton icon={<AudioLines />} label="Vibe" active={page === 'Mood' && !query} onClick={() => { setPage('Mood'); setQuery('') }} />
        <NavButton icon={<Library />} label="Library" active={(page === 'Collection' || page === 'Liked songs' || page === 'Downloads' || playlists.includes(page)) && !query} onClick={() => { setPage('Collection'); setQuery('') }} />
        <NavButton icon={<BarChart2 />} label="Profile" active={(page === 'Profile' || page === 'Settings' || page === 'Create') && !query} onClick={() => { setPage('Profile'); setQuery('') }} />
      </nav>

      <aside className={`queue-panel ${showQueue ? '' : 'queue-collapsed'}`} aria-label="Now playing and queue">
        <div className="panel-heading">
          <h2>Now playing</h2>
          <span className={`np-eq ${isPlaying ? 'is-playing' : ''}`} aria-hidden="true"><i /><i /><i /><i /></span>
        </div>
        <div className="feature-art">
          <img onError={coverFallback} src={(current || tracks[0]).cover} alt="" />
          <span className={`equalizer ${isPlaying ? 'is-playing' : ''}`}><i /><i /><i /><i /></span>
        </div>
        <div className="feature-meta">
          <div>
            <strong>{current?.title || tracks[0].title}</strong>
            <span>{current ? <><button type="button" className="artist-link" onClick={() => openArtist(current.artist)}>{current.artist}</button> | {current.album}</> : 'Pick a song to begin'}</span>
          </div>
          <div className="feature-actions">
            <button className={`icon-button ${current && liked.includes(current.id) ? 'liked' : ''}`} onClick={() => { if (current) toggleLike(current) }} disabled={!current} aria-label="Like song"><Heart size={18} fill={current && liked.includes(current.id) ? 'currentColor' : 'none'} /></button>
            <button className="icon-button" onClick={() => setShowPlaylistMenu(!showPlaylistMenu)} aria-label="Add current song to a playlist"><ListPlus size={18} /></button>
            <button className="icon-button" onClick={() => setShowQueue(false)} aria-label="Close panel"><X size={18} /></button>
            {showPlaylistMenu && (
              <>
                <button className="menu-scrim" onClick={() => setShowPlaylistMenu(false)} aria-label="Close playlist menu" />
                <div className="playlist-menu">
                  <span>ADD TO PLAYLIST</span>
                  {playlists.length ? playlists.map((playlist) => <button key={playlist} onClick={() => { addCurrentToPlaylist(playlist); setShowPlaylistMenu(false) }}>{playlist}</button>) : <small>Create a playlist first</small>}
                  <button onClick={() => { setShowPlaylistMenu(false); createPlaylist() }}><Plus size={14} /> New playlist</button>
                </div>
              </>
            )}
          </div>
        </div>
        <div className="np-progress-mini">
          <div className="progress-row">
            <span>{formatTime(progress)}</span>
            <input
              aria-label="Track progress"
              type="range"
              min="0"
              max={audioDuration || 1}
              value={Math.min(progress, audioDuration || 1)}
              onChange={(event) => seekTo(Number(event.target.value))}
              style={{ '--range-progress': `${audioDuration ? (progress / audioDuration) * 100 : 0}%` } as React.CSSProperties}
            />
            <span>{current ? current.duration : '0:00'}</span>
          </div>
        </div>
        {current && (
          <LyricsPanel
            key={`side:${current.id}:${savedLyricsMap[current.id] ?? current.lyrics ?? ''}`}
            track={current}
            sync={lyricsSync}
            savedLyrics={savedLyricsMap[current.id]}
            compact
            onSeek={seekTo}
            onSaveLyrics={saveTrackLyrics}
            onExpand={openLyrics}
          />
        )}
        <div className="np-controls-mini">
          <button className={`icon-button control-secondary ${shuffle ? 'control-active' : ''}`} onClick={toggleShuffle} aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'} title={shuffle ? 'Shuffle: On' : 'Shuffle: Off'}><Shuffle size={16} /></button>
          <button className="icon-button control-secondary" onClick={playPrevious} aria-label="Previous track"><SkipBack size={17} fill="currentColor" /></button>
          <button className="np-play" onClick={() => current ? setIsPlaying(!isPlaying) : playTrack(tracks[0])} aria-label={isPlaying ? 'Pause' : 'Play'}>{isPlaying ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button>
          <button className="icon-button control-secondary" onClick={() => playNext(false)} aria-label="Next track"><SkipForward size={17} fill="currentColor" /></button>
          <button className={`icon-button control-secondary ${repeatMode !== 'off' ? 'control-active' : ''}`} onClick={cycleRepeat} aria-label={`Repeat mode: ${repeatMode}`} title={repeatMode === 'one' ? 'Repeat One' : repeatMode === 'all' ? 'Repeat All' : 'Repeat Off'}>{repeatMode === 'one' ? <Repeat1 size={16} /> : <Repeat2 size={16} />}</button>
        </div>
        <div className={`wave ${isPlaying ? 'is-playing' : ''}`} aria-hidden="true">{Array.from({ length: 26 }, (_, index) => <i key={index} />)}</div>

        <div className="panel-sub-head"><span>Popular Artists</span><button onClick={() => { setPage('Discover'); setQuery('') }}>See all <ArrowRight size={12} /></button></div>
        <ul className="popular-list">
          {popularArtistsOfDay.slice(0, 5).map((artist) => (
            <li key={artist.name}>
              <button onClick={() => openArtist(artist.name)}>
                <img onError={coverFallback} src={artist.cover} alt="" loading="lazy" decoding="async" />
                <span className="popular-copy"><strong>{artist.name} <BadgeCheck size={13} className="verified-badge" /></strong></span>
              </button>
            </li>
          ))}
        </ul>

        <button className="premium-banner" onClick={() => setShowPremiumModal(true)}>
          <Gem size={22} className="premium-gem" />
          <span><strong>{isPremium ? 'Zite Premium' : 'Upgrade to'}</strong><small>{isPremium ? 'Active Plan' : 'Zite Premium'}</small></span>
          <ArrowRight size={16} className="premium-arrow" />
        </button>

        {queue.filter((track) => track.id !== current?.id).length > 0 && (
          <>
            <div className="queue-list-heading"><span>UP NEXT</span><button onClick={() => setQueue(current ? [current] : [])}>Clear</button></div>
            <div className="queue-list">
              {queue.filter((track) => track.id !== current?.id).map((track, index) => (
                <div className="queue-item" key={`${track.id}-${index}`}>
                  <button className="queue-track" onClick={() => playTrack(track)}><img onError={coverFallback} src={track.cover} alt="" loading="lazy" decoding="async" /><span><strong>{track.title}</strong><small className="artist-link" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); openArtist(track.artist) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openArtist(track.artist) } }}>{track.artist}</small></span></button>
                  <button className="icon-button subtle queue-remove" onClick={() => setQueue((previous) => previous.filter((item) => item.id !== track.id))} aria-label={`Remove ${track.title} from queue`}><X size={15} /></button>
                </div>
              ))}
            </div>
          </>
        )}
      </aside>
      {!showQueue && <button className="show-queue" onClick={() => setShowQueue(true)}><ListMusic size={17} /> Up next</button>}

      <footer className={`player-bar ${playerSubtitle ? 'has-subtitle' : ''}`}>
        <audio
          ref={audioRef}
          onTimeUpdate={(event) => {
            const el = event.currentTarget
            setProgress(el.currentTime)
            if (settings.crossfadeSeconds > 0 && Number.isFinite(el.duration) && el.duration > settings.crossfadeSeconds) {
              const remaining = el.duration - el.currentTime
              const baseVol = settings.normalizeVolume ? Math.min(volume, 0.85) : volume
              if (remaining <= settings.crossfadeSeconds && remaining > 0) {
                el.volume = Math.max(0.05, baseVol * (remaining / settings.crossfadeSeconds))
              } else {
                el.volume = baseVol
              }
            }
          }}
          onLoadedMetadata={(event) => {
            setDuration(event.currentTarget.duration)
            event.currentTarget.playbackRate = settings.playbackSpeed
          }}
          onEnded={() => {
            if (sleepTimerMode === 'track-end') {
              setIsPlaying(false)
              setSleepTimerMode('off')
              setToast('Sleep timer ended — playback paused')
              return
            }
            if (repeatMode === 'one' && audioRef.current) {
              audioRef.current.currentTime = 0
              setProgress(0)
              void audioRef.current.play().catch(() => {})
            } else {
              playNext(true)
            }
          }}
          onError={(event) => {
            const audio = event.currentTarget
            if (!current || audio.dataset.trackId !== String(current.id)) return
            // If a third-party podcast/audio host rejects CORS, retry immediately without crossOrigin
            if (!audio.dataset.corsRetried && audio.crossOrigin) {
              const token = ++playTokenRef.current
              audio.dataset.corsRetried = '1'
              audio.pause()
              audio.removeAttribute('crossorigin')
              audio.src = current.audio
              audio.load()
              if (isPlaying) {
                void audio.play().catch((err: unknown) => {
                  if (token !== playTokenRef.current) return
                  if (err instanceof DOMException && err.name === 'AbortError') return
                  setIsPlaying(false)
                })
              }
              return
            }
            if (!audio.dataset.retried && current.audio.includes('api.audius.co')) {
              const token = ++playTokenRef.current
              audio.dataset.retried = '1'
              audio.pause()
              audio.src = current.audio.replace('api.audius.co', 'discoveryprovider.audius.co')
              audio.load()
              if (isPlaying) {
                void audio.play().catch((err: unknown) => {
                  if (token !== playTokenRef.current) return
                  if (err instanceof DOMException && err.name === 'AbortError') return
                  setIsPlaying(false)
                  setToast('Audio stream temporarily busy — try again.')
                })
              }
              return
            }
            if (isPlaying) { setIsPlaying(false); setToast('Audio stream unavailable right now. Try another song.') }
          }}
        />
        <div className="player-track">
          <button className="player-open" onClick={openNowPlaying} aria-label={current ? `Open now playing: ${current.title}` : 'Open now playing'}>
            <span className="mini-art">
              <img onError={coverFallback} src={(current || tracks[0]).cover} alt="" />
              {isPlaying && <span className="mini-eq" aria-hidden="true"><i /><i /><i /></span>}
            </span>
            <span className="player-track-text"><strong>{current?.title || 'Pick a song to begin'}</strong><span>{current ? <span className="artist-link" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); openArtist(current.artist) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openArtist(current.artist) } }}>{current.artist}</span> : 'Zite is better with music'}</span></span>
          </button>
          {current && <button className={`icon-button player-lyrics ${showLyrics ? 'control-active' : ''}`} onClick={openLyrics} aria-label="Open full-screen lyrics" title="Lyrics"><Mic2 size={17} /></button>}
          {current && <button className={`icon-button player-like ${liked.includes(current.id) ? 'liked' : ''}`} onClick={() => toggleLike(current)} aria-label="Like current song"><Heart size={17} fill={liked.includes(current.id) ? 'currentColor' : 'none'} /></button>}
          <button className="icon-button player-add" onClick={() => { if (current) addToQueue(current) }} disabled={!current} aria-label="Add current song to queue"><CirclePlus size={17} /></button>
        </div>
        <div className="player-center">
          <div className="player-controls">
            <button className={`icon-button control-secondary ${shuffle ? 'control-active' : ''}`} onClick={toggleShuffle} aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'} title={shuffle ? 'Shuffle: On' : 'Shuffle: Off'}><Shuffle size={17} /></button>
            <button className="icon-button control-secondary player-skip-btn" onClick={playPrevious} aria-label="Previous track" title="Previous"><SkipBack size={17} fill="currentColor" /></button>
            <button className="main-play-button" onClick={() => current ? setIsPlaying(!isPlaying) : playTrack(tracks[0])} aria-label={isPlaying ? 'Pause' : 'Play'}>{isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button>
            <button
              className="icon-button control-secondary player-skip-btn player-fwd-btn"
              onClick={() => {
                const el = audioRef.current
                if (!el) return
                const target = Math.min(audioDuration || el.currentTime + 15, el.currentTime + 15)
                el.currentTime = target
                setProgress(target)
              }}
              aria-label="Forward 15 seconds"
              title="Forward 15s"
            >
              <FastForward size={16} fill="currentColor" />
            </button>
            <button className="icon-button control-secondary player-skip-btn" onClick={() => playNext(false)} aria-label="Next track" title="Next"><SkipForward size={17} fill="currentColor" /></button>
            <button className={`icon-button control-secondary ${repeatMode !== 'off' ? 'control-active' : ''}`} onClick={cycleRepeat} aria-label={`Repeat mode: ${repeatMode}`} title={repeatMode === 'one' ? 'Repeat One' : repeatMode === 'all' ? 'Repeat All' : 'Repeat Off'}>{repeatMode === 'one' ? <Repeat1 size={17} /> : <Repeat2 size={17} />}</button>
          </div>
          <div className="progress-row"><span>{formatTime(progress)}</span><input aria-label="Track progress" type="range" min="0" max={audioDuration || 1} value={Math.min(progress, audioDuration || 1)} onChange={(event) => { const time = Number(event.target.value); setProgress(time); if (audioRef.current) audioRef.current.currentTime = time }} style={{ '--range-progress': `${audioDuration ? (progress / audioDuration) * 100 : 0}%` } as React.CSSProperties} /><span>{current ? current.duration : '0:00'}</span></div>
        </div>
        <div className="player-tools"><button className={`icon-button control-secondary eq-toggle ${showEqualizerModal || (settings.eqEnabled && (settings.eqPreset !== 'flat' || settings.bassBoost > 0)) ? 'control-active' : ''}`} onClick={() => setShowEqualizerModal((v) => !v)} aria-label="Open Equalizer & Visualizer" title="Equalizer & Sound"><Sliders size={17} /></button><button className={`icon-button control-secondary lyrics-toggle ${showLyrics ? 'control-active' : ''}`} onClick={openLyrics} aria-label="Open full-screen lyrics" title="Lyrics"><Mic2 size={17} /></button><div className="volume-control"><button className="icon-button control-secondary" onClick={() => setVolume(volume === 0 ? 0.75 : 0)} aria-label={volume === 0 ? 'Unmute' : 'Mute'}>{volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}</button><input aria-label="Volume" type="range" min="0" max="1" step="0.01" value={volume} onChange={(event) => setVolume(Number(event.target.value))} style={{ '--range-progress': `${volume * 100}%` } as React.CSSProperties} /></div><button className="icon-button control-secondary queue-toggle" onClick={() => setShowQueue(!showQueue)} aria-label="Toggle queue"><ListMusic size={18} /></button><button className="icon-button control-secondary expand-toggle" onClick={openNowPlaying} aria-label="Expand now playing"><Maximize2 size={16} /></button></div>
        {playerSubtitle && (
          <button type="button" className="player-subtitle" onClick={openLyrics} title="Open full-screen lyrics" aria-label="Current lyric">
            {playerSubtitle}
          </button>
        )}
      </footer>
      {showNowPlaying && current && (
        <NowPlayingSheet
          track={current}
          allTracks={allTracks}
          isPlaying={isPlaying}
          progress={progress}
          duration={audioDuration}
          isLiked={liked.includes(current.id)}
          isDownloaded={downloaded.includes(current.id)}
          shuffle={shuffle}
          repeatMode={repeatMode}
          lyricsSync={lyricsSync}
          playerSubtitle={playerSubtitle}
          settings={settings}
          equalizerRef={eqRef}
          isFollowingArtist={followedArtists.some((a) => a.toLowerCase() === current.artist.toLowerCase())}
          onClose={() => setShowNowPlaying(false)}
          onTogglePlay={() => setIsPlaying(!isPlaying)}
          onPrevious={playPrevious}
          onNext={() => playNext(false)}
          onSeek={seekTo}
          onToggleLike={() => toggleLike(current)}
          onToggleDownload={() => toggleDownload(current)}
          onAddToQueue={() => addToQueue(current)}
          onOpenQueue={() => { setShowNowPlaying(false); setShowQueue(true) }}
          onToggleShuffle={toggleShuffle}
          onCycleRepeat={cycleRepeat}
          onOpenLyrics={() => setShowLyrics(true)}
          onOpenArtist={(name) => { setShowNowPlaying(false); openArtist(name) }}
          onToggleFollowArtist={toggleFollowArtist}
          onPlayCollection={(list) => { setShowNowPlaying(false); playCollection(list) }}
          onUpdateSettings={updateSettings}
          onShare={() => {
            const shareText = `Listening to ${current.title} by ${current.artist} on Zite`
            const shareUrl = window.location.origin
            if (navigator.share) {
              void navigator.share({ title: current.title, text: shareText, url: shareUrl }).catch(() => {})
            } else if (navigator.clipboard) {
              void navigator.clipboard.writeText(`${shareText} — ${shareUrl}`)
              setToast('Song link copied to clipboard')
            }
          }}
          formatTime={formatTime}
          coverFallback={coverFallback}
        />
      )}
      {showEqualizerModal && (
        <div
          className="eqs-modal-scrim"
          role="dialog"
          aria-modal="true"
          aria-label="Zite Equalizer and Visualizer"
          onClick={(event) => { if (event.target === event.currentTarget) setShowEqualizerModal(false) }}
        >
          <div className="eqs-modal-wrap">
            <EqualizerStudio
              settings={settings}
              isPlaying={isPlaying}
              equalizerRef={eqRef}
              onUpdateSettings={updateSettings}
              onClose={() => setShowEqualizerModal(false)}
            />
          </div>
        </div>
      )}
      {showLyrics && current && (
        <FullScreenLyrics
          track={current}
          sync={lyricsSync}
          isPlaying={isPlaying}
          duration={audioDuration}
          isLiked={liked.includes(current.id)}
          savedLyrics={savedLyricsMap[current.id]}
          onClose={() => setShowLyrics(false)}
          onTogglePlay={() => setIsPlaying((playing) => !playing)}
          onPrevious={playPrevious}
          onNext={() => playNext(false)}
          onSeek={seekTo}
          onToggleLike={() => toggleLike(current)}
          onSaveLyrics={saveTrackLyrics}
          onOpenArtist={openArtist}
          coverFallback={coverFallback}
        />
      )}
      {showPremiumModal && (
        <div className="modal-scrim" onClick={(event) => { if (event.target === event.currentTarget) setShowPremiumModal(false) }}>
          <div className="modal-card premium-modal" role="dialog" aria-modal="true" aria-label="Zite Premium">
            <span className="mood-badge"><Crown size={13} /> Zite Premium</span>
            <h3>Upgrade your listening</h3>
            <p>Experience Zite with lossless studio audio, zero interruptions, offline downloads, and unlimited Zite Vibe sessions.</p>
            <ul className="premium-perks">
              <li><Check size={15} /> Ad-free streaming across Desktop & Mobile</li>
              <li><Check size={15} /> High-resolution lossless audio quality</li>
              <li><Check size={15} /> Unlimited Offline Downloads & Custom Playlists</li>
              <li><Check size={15} /> Full Zite Vibe smart recommendations</li>
            </ul>
            <div className="modal-actions">
              <button type="button" className="promo-secondary" onClick={() => setShowPremiumModal(false)}>Close</button>
              <button
                type="button"
                className="promo-primary"
                onClick={() => {
                  const next = !isPremium
                  setIsPremium(next)
                  setShowPremiumModal(false)
                  setToast(next ? 'Welcome to Zite Premium!' : 'Switched back to Zite Free')
                }}
              >
                {isPremium ? 'Cancel Premium' : 'Activate Free Trial'}
              </button>
            </div>
          </div>
        </div>
      )}
      {showPlaylistDialog && (
        <div className="modal-scrim" onClick={(event) => { if (event.target === event.currentTarget) setShowPlaylistDialog(false) }}>
          <form className="modal-card" onSubmit={(event) => { event.preventDefault(); submitPlaylist() }}>
            <h3>New playlist</h3>
            <p>Name it, then add songs from any list.</p>
            <input
              autoFocus
              value={playlistName}
              onChange={(event) => { setPlaylistName(event.target.value); setPlaylistError('') }}
              placeholder="Sunday morning"
              aria-label="Playlist name"
            />
            {playlistError && <p className="modal-error" role="alert">{playlistError}</p>}
            <div className="modal-actions">
              <button type="button" className="modal-ghost" onClick={() => setShowPlaylistDialog(false)}>Cancel</button>
              <button type="submit" className="modal-primary">Create playlist</button>
            </div>
          </form>
        </div>
      )}
      {!tasteProfile.completed && recentTrackIds.length === 0 && liked.length === 0 && (
        <TasteOnboarding
          userId={user.id}
          userName={profile.displayName || user.name || ''}
          allTracks={allTracks}
          onFinish={(next) => {
            setTasteProfile(next)
            if (next.genres.length > 0 || next.artists.length > 0) {
              setToast('Your Zite feed is now tuned to your taste')
            }
          }}
          coverFallback={coverFallback}
        />
      )}
      {pushNotification && (
        <div className="zite-notif-layer">
          <div key={pushNotification.id} className="zite-notif-pop" role="alert" aria-live="assertive">
            <button type="button" className="zite-notif-main" onClick={openNotificationPanel} aria-label={`Open notifications: ${pushNotification.text}`}>
              <span className="zite-notif-icon" aria-hidden="true"><Bell size={17} /></span>
              <span className="zite-notif-copy">
                <span className="zite-notif-top"><strong>Zite</strong><small>now</small></span>
                <span className="zite-notif-text">{pushNotification.text}</span>
              </span>
            </button>
            <button type="button" className="zite-notif-close" onClick={() => setPushNotification(null)} aria-label="Dismiss notification">
              <X size={15} />
            </button>
            <span className="zite-notif-progress" aria-hidden="true" />
          </div>
        </div>
      )}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span>{toast}</span>
          <button type="button" className="toast-close" onClick={() => setToast('')} aria-label="Dismiss message">
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  )
}

function NavButton({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) {
  return <button className={`nav-button ${active ? 'active' : ''}`} onClick={onClick} title={label}>{icon}<span>{label}</span></button>
}

function SectionHeading({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return <div className="section-heading"><h2>{title}</h2>{action && <button onClick={onAction}>{action}<ChevronRight size={15} /></button>}</div>
}

function TrackTable({ tracks: songList, current, isPlaying, liked, onPlay, onLike, onQueue, onOpenArtist, compact = false }: {
  tracks: Track[]
  current: Track | null
  isPlaying: boolean
  liked: number[]
  onPlay: (track: Track) => void
  onLike: (track: Track) => void
  onQueue: (track: Track) => void
  onOpenArtist?: (artistName: string) => void
  compact?: boolean
}) {
  return (
    <div className={`track-table ${compact ? 'compact' : ''}`}>
      <div className="track-table-head"><span>#</span><span>TITLE</span><span>ALBUM</span><span><Clock3 size={14} /></span><span /></div>
      {songList.map((track, index) => {
        const active = current?.id === track.id
        return <div className={`track-row ${active ? 'is-current' : ''}`} key={track.id}>
          <button className="row-number" onClick={() => onPlay(track)} aria-label={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}>{active && isPlaying ? <span className="mini-bars"><i /><i /><i /></span> : <><span className="number-text">{String(index + 1).padStart(2, '0')}</span><Play className="row-play" size={15} fill="currentColor" /></>}</button>
          <div className="row-title" role="button" tabIndex={0} onClick={() => onPlay(track)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPlay(track) } }}>
            <img onError={coverFallback} src={track.cover} alt="" loading="lazy" decoding="async" />
            <span>
              <strong>{track.title}</strong>
              {onOpenArtist ? (
                <button
                  type="button"
                  className="row-artist-link"
                  onClick={(e) => { e.stopPropagation(); onOpenArtist(track.artist) }}
                >
                  {track.artist}
                </button>
              ) : (
                <small>{track.artist}</small>
              )}
            </span>
          </div>
          <span className="row-album">{track.album}</span>
          <span className="row-duration">{track.duration}</span>
          <div className="row-actions"><button className={`icon-button row-like ${liked.includes(track.id) ? 'liked' : ''}`} onClick={() => onLike(track)} aria-label={liked.includes(track.id) ? 'Unlike song' : 'Like song'}><Heart size={16} fill={liked.includes(track.id) ? 'currentColor' : 'none'} /></button><button className="icon-button row-add" onClick={() => onQueue(track)} aria-label={`Add ${track.title} to queue`}><ListPlus size={17} /></button></div>
        </div>
      })}
    </div>
  )
}

export default Workspace
