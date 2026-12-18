import { ArrowLeft, CirclePlus, Heart, Mic2, Pause, Play, Shuffle } from 'lucide-react'
import { getPodcastShow, podcastEpisodesForShow, podcastToTrack } from '../data/podcasts'
import type { Track } from '../data/tracks'

function shuffleCopy<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

type Props = {
  showId: string
  current: Track | null
  isPlaying: boolean
  liked: number[]
  onBack: () => void
  onPlayTrack: (track: Track) => void
  onPlayCollection: (tracks: Track[]) => void
  onToggleLike: (track: Track) => void
  onAddToQueue: (track: Track) => void
  coverFallback: (event: React.SyntheticEvent<HTMLImageElement>) => void
}

export default function PodcastView({
  showId,
  current,
  isPlaying,
  liked,
  onBack,
  onPlayTrack,
  onPlayCollection,
  onToggleLike,
  onAddToQueue,
  coverFallback,
}: Props) {
  const show = getPodcastShow(showId)
  if (!show) {
    return (
      <section className="art-page" aria-label="Podcast">
        <button type="button" className="art-back-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={18} />
        </button>
        <p className="art-empty">This podcast is not available.</p>
      </section>
    )
  }

  const episodes = podcastEpisodesForShow(show.id)
  const tracks = episodes.map(podcastToTrack)

  const handleShuffle = () => {
    if (tracks.length === 0) return
    onPlayCollection(shuffleCopy(tracks))
  }

  return (
    <section className="art-page" aria-label={`${show.name} Podcast`}>
      <header className="art-hero">
        <img className="art-hero-bg" src={show.cover} onError={coverFallback} alt="" aria-hidden="true" />
        <div className="art-hero-scrim" aria-hidden="true" />

        <button type="button" className="art-back-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={18} />
        </button>

        <div className="art-hero-body">
          <div className="art-avatar podcast-profile-avatar">
            {show.cover ? (
              <img src={show.cover} onError={coverFallback} alt={show.name} />
            ) : (
              <span>{show.name.charAt(0).toUpperCase()}</span>
            )}
          </div>
          <div className="art-hero-copy">
            <span className="art-verified">
              <Mic2 size={15} /> Podcast · {show.region === 'Africa' ? 'Africa' : 'Global'}
            </span>
            <h1>{show.name}</h1>
            <p>{show.description}</p>
            <div className="art-actions">
              <button
                type="button"
                className="zv-play-btn"
                disabled={tracks.length === 0}
                onClick={() => onPlayCollection(tracks)}
              >
                <Play size={16} fill="currentColor" /> Play
              </button>
              <button
                type="button"
                className="zv-ghost-btn"
                disabled={tracks.length === 0}
                onClick={handleShuffle}
              >
                <Shuffle size={14} /> Shuffle
              </button>
            </div>
          </div>
        </div>
      </header>

      <section className="podcast-host-card" aria-label="Podcast host">
        <span className="podcast-host-label">Hosted &amp; produced by</span>
        <strong>{show.host}</strong>
        {show.organization && show.organization !== show.host && <small>{show.organization}</small>}
        <small>
          {show.category} · {show.country} · {show.episodeCount} episodes · about 10 to 20 minutes each
        </small>
      </section>

      <section className="art-block">
        <div className="art-block-head">
          <h2>All Episodes</h2>
          <small>{episodes.length} episodes</small>
        </div>

        <div className="zv-list" role="list">
          {episodes.map((episode, idx) => {
            const track = tracks[idx]
            const active = current?.id === track.id && isPlaying
            const isLiked = liked.includes(track.id)
            return (
              <div key={episode.id} role="listitem" className={`zv-track ${current?.id === track.id ? 'is-current' : ''}`}>
                <button type="button" className="zv-track-main" onClick={() => onPlayTrack(track)}>
                  <span className="zv-track-idx">
                    {active ? <Pause size={14} fill="currentColor" /> : idx + 1}
                  </span>
                  <img className="zv-track-cover" src={episode.cover} onError={coverFallback} alt="" loading="lazy" />
                  <span className="zv-track-info">
                    <strong>{episode.episodeTitle}</strong>
                    <small>{show.name} · {show.host}</small>
                  </span>
                </button>
                <span className="zv-track-dur">{episode.duration}</span>
                <div className="zv-track-actions">
                  <button
                    type="button"
                    className={`zv-icon-btn ${isLiked ? 'liked' : ''}`}
                    onClick={() => onToggleLike(track)}
                    aria-label={isLiked ? `Unlike ${episode.episodeTitle}` : `Like ${episode.episodeTitle}`}
                  >
                    <Heart size={15} fill={isLiked ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    className="zv-icon-btn"
                    onClick={() => onAddToQueue(track)}
                    aria-label={`Add ${episode.episodeTitle} to queue`}
                  >
                    <CirclePlus size={15} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </section>
  )
}
