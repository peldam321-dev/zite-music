export type LibraryFolder = {
  id: string
  name: string
  playlists: string[]
  createdAt: number
}

export type LibraryEvent = {
  id: string
  title: string
  venue: string
  city: string
  date: string
  category: string
}

export type PlaylistMeta = {
  kind: 'collab' | 'blend'
  subtitle: string
  inviteCode?: string
}

export type LibraryExtras = {
  followedArtists: string[]
  followedPodcastIds: number[]
  savedEvents: LibraryEvent[]
  folders: LibraryFolder[]
  playlistMeta: Record<string, PlaylistMeta>
}

export const FEATURED_EVENTS_AND_VENUES: LibraryEvent[] = [
  {
    id: 'evt-experience-lagos',
    title: 'The Experience Lagos',
    venue: 'Tafawa Balewa Square',
    city: 'Lagos, Nigeria',
    date: 'Dec · Live Gospel',
    category: 'Gospel Concert',
  },
  {
    id: 'evt-eko-afrobeats',
    title: 'Afrobeats Live Nights',
    venue: 'Eko Hotel & Suites',
    city: 'Victoria Island, Lagos',
    date: 'Upcoming · Live',
    category: 'Afrobeats',
  },
  {
    id: 'evt-o2-london',
    title: 'Africa to the World Live',
    venue: 'The O2 Arena',
    city: 'London, UK',
    date: 'Upcoming · Arena',
    category: 'Live Concert',
  },
  {
    id: 'evt-abuja-worship',
    title: 'Abuja Worship Encounter',
    venue: 'Transcorp Hilton',
    city: 'Abuja, Nigeria',
    date: 'Monthly · Live',
    category: 'Worship',
  },
  {
    id: 'evt-accra-afro',
    title: 'Accra Sound Sessions',
    venue: 'Independence Square',
    city: 'Accra, Ghana',
    date: 'Seasonal · Festival',
    category: 'Festival',
  },
  {
    id: 'evt-atlanta-live',
    title: 'Global Gospel & Soul',
    venue: 'State Farm Arena',
    city: 'Atlanta, USA',
    date: 'Tour · Live',
    category: 'Live Concert',
  },
]

const EMPTY_EXTRAS: LibraryExtras = {
  followedArtists: [],
  followedPodcastIds: [],
  savedEvents: [],
  folders: [],
  playlistMeta: {},
}

function storageKey(userId: string): string {
  return `zite.library.extras.v1.${userId || 'guest'}`
}

export function loadLibraryExtras(userId: string): LibraryExtras {
  if (typeof window === 'undefined') return { ...EMPTY_EXTRAS }
  try {
    const raw = window.localStorage.getItem(storageKey(userId))
    if (!raw) return { ...EMPTY_EXTRAS }
    const parsed = JSON.parse(raw) as Partial<LibraryExtras>
    return {
      followedArtists: Array.isArray(parsed.followedArtists) ? parsed.followedArtists : [],
      followedPodcastIds: Array.isArray(parsed.followedPodcastIds) ? parsed.followedPodcastIds : [],
      savedEvents: Array.isArray(parsed.savedEvents) ? parsed.savedEvents : [],
      folders: Array.isArray(parsed.folders) ? parsed.folders : [],
      playlistMeta: parsed.playlistMeta && typeof parsed.playlistMeta === 'object' ? parsed.playlistMeta : {},
    }
  } catch {
    return { ...EMPTY_EXTRAS }
  }
}

export function saveLibraryExtras(userId: string, next: LibraryExtras): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(next))
  } catch {
    // ignore storage quota errors
  }
}
