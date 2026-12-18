import './zite-brand.css'

/**
 * The signature Zite diamond + symmetric waveform mark with subtle,
 * luxury breathing motion on the acoustic bars and faceted gem.
 */
export function ZiteMark({ className = '' }: { className?: string }) {
  return (
    <svg className={`zite-mark ${className}`} viewBox="0 0 130 72" fill="none" aria-hidden="true">
      <g stroke="#00ed58" strokeWidth="2.35" strokeLinecap="round" strokeLinejoin="round">
        {/* Left symmetric waveform bars */}
        <path className="zm-bar zm-b1" d="M5 34v5" />
        <path className="zm-bar zm-b2" d="M12 25v23" />
        <path className="zm-bar zm-b3" d="M19 19v35" />
        <path className="zm-bar zm-b4" d="M26 27v19" />
        <path className="zm-bar zm-b5" d="M33 11v51" />
        <path className="zm-bar zm-b6" d="M40 23v27" />
        {/* Right symmetric waveform bars */}
        <path className="zm-bar zm-b6" d="M90 23v27" />
        <path className="zm-bar zm-b5" d="M97 11v51" />
        <path className="zm-bar zm-b4" d="M104 27v19" />
        <path className="zm-bar zm-b3" d="M111 19v35" />
        <path className="zm-bar zm-b2" d="M118 25v23" />
        <path className="zm-bar zm-b1" d="M125 34v5" />
        {/* Center faceted emerald diamond */}
        <g className="zm-gem">
          <path d="M65 3 91 35 65 68 39 35Z" />
          <path className="zm-facet" d="M65 3 65 68 M39 35 65 22 91 35 M39 35 65 48 91 35" />
        </g>
      </g>
    </svg>
  )
}

/**
 * Custom luxury Zite wordmark: architectural letterforms with a subtle,
 * sculpted emerald eighth-note accent replacing the dot of the "i".
 */
export function ZiteWordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`zite-word ${className}`} aria-label="Zite">
      <span aria-hidden="true">Z</span>
      <span className="zw-i" aria-hidden="true">
        ı
        <svg className="zw-note" viewBox="0 0 14 14" fill="none">
          <path
            d="M8.6 1.6v7.1a2.45 2.45 0 1 1-1.45-2.2V3.2l4.4-1.2v1.95l-2.95.8z"
            fill="#00e95a"
          />
        </svg>
      </span>
      <span aria-hidden="true">te</span>
    </span>
  )
}

/**
 * Full-screen logo-only animated Zite splash used during initial boot,
 * auth sign-in waiting, and route transitions (replaces generic spinners).
 */
export function ZiteSplash() {
  return (
    <div className="boot-screen" role="status" aria-label="Loading Zite">
      <div className="zite-splash">
        <ZiteMark className="zite-splash-mark" />
      </div>
    </div>
  )
}
