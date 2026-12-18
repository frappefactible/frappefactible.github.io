import { useEffect, useRef } from 'react'
import { animate, createScope, spring } from 'animejs'
import { toast } from 'sonner'
import { kindLabel } from '../data/tracks'
import type { Track, TrackKind } from '../data/tracks'

interface Props {
  track: Track
  reduced: boolean
  onClose: () => void
  onNote: (id: string, note: string) => void
  onKind: (id: string, kind: TrackKind) => void
  onFavorite: (id: string) => void
  onRemove: (id: string) => void
}

export function TrackTicket({
  track,
  reduced,
  onClose,
  onNote,
  onKind,
  onFavorite,
  onRemove,
}: Props) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'Tab') {
        const focusables = root.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input, textarea, a[href], iframe',
        )
        if (!focusables?.length) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    if (reduced || !root.current) return
    const scope = createScope({ root: root.current })
    scope.add(() => {
      animate('.track-ticket-card', {
        opacity: [0, 1],
        y: [40, 0],
        rotate: [-2, 0],
        ease: spring({ bounce: 0.4, duration: 620 }),
      })
    })
    return () => scope.revert()
  }, [reduced])

  return (
    <div ref={root} className="fixed inset-0 z-[92] grid place-items-center p-3 md:p-6">
      <button
        type="button"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/85 backdrop-blur-md"
        aria-label="Cerrar ficha de track"
      />
      <div className="track-ticket-card ticket relative z-10 grid max-h-[92vh] w-full max-w-3xl overflow-y-auto md:grid-cols-[200px_1fr_88px]">
        <img src={track.coverUrl} alt={`Portada de ${track.title}`} className="h-full w-full object-cover" />

        <div className="p-5 md:p-6">
          <div className="mono text-neon">FICHA SONORA — ADMISIÓN ÚNICA</div>
          <h2 className="display mt-2 text-3xl leading-none text-bone md:text-4xl">{track.title}</h2>
          <div className="mono mt-2 text-muted">{track.artist || kindLabel[track.kind]}</div>

          <div className="mt-4 grid grid-cols-3 gap-px border border-white/10 bg-white/10 text-xs">
            {[
              ['FORMATO', kindLabel[track.kind]],
              ['AÑO', new Date(track.addedAt).getFullYear().toString()],
              ['FAVORITO', track.favorite ? 'SÍ' : 'NO'],
            ].map(([label, value]) => (
              <div key={label} className="bg-ink-2 p-3">
                <div className="mono text-muted">{label}</div>
                <div className="mt-1 text-sm text-bone">{value}</div>
              </div>
            ))}
          </div>

          <div className="mt-4 border border-white/10">
            <iframe
              title={`Reproductor de ${track.title}`}
              src={track.embedUrl}
              width="100%"
              height="152"
              frameBorder="0"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              className="block"
            />
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {(Object.keys(kindLabel) as TrackKind[]).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => onKind(track.id, kind)}
                aria-pressed={track.kind === kind}
                className={`border px-3 py-2 mono ${
                  track.kind === kind
                    ? 'border-neon bg-neon/15 text-neon'
                    : 'border-white/15 text-muted hover:text-bone'
                }`}
              >
                {kindLabel[kind]}
              </button>
            ))}
          </div>

          <label htmlFor="track-note" className="mono mt-4 block text-neon">RESEÑA</label>
          <textarea
            id="track-note"
            value={track.note}
            onChange={(event) => onNote(track.id, event.target.value)}
            rows={2}
            placeholder="¿Qué te recuerda esta canción?"
            className="mt-2 w-full resize-y border border-white/15 bg-black/40 p-3 text-sm text-bone focus:border-neon focus:outline-none"
          />

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onFavorite(track.id)}
              className="border border-neon/60 px-4 py-2.5 mono text-neon hover:bg-neon/10"
            >
              {track.favorite ? '♥ EN FAVORITOS' : '♡ MARCAR FAVORITO'}
            </button>
            <button
              type="button"
              onClick={() => {
                onRemove(track.id)
                onClose()
                toast('Track eliminado del soundtrack')
              }}
              className="border border-white/20 px-4 py-2.5 mono text-muted hover:border-neon hover:text-neon"
            >
              QUITAR
            </button>
          </div>
        </div>

        <div className="ticket-stub flex min-h-[90px] flex-col items-center justify-between gap-3 p-3 md:min-h-0">
          <div className="grid h-12 w-12 place-items-center rounded-full border-2 border-bone/70 text-xl text-bone">✳</div>
          <div className="mono hidden text-center leading-loose text-bone/80 [writing-mode:vertical-rl] md:block">
            FACTIBLE · MI SOUNDTRACK · {track.id.slice(0, 6).toUpperCase()}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="× Cerrar ficha"
          className="absolute -right-3 -top-3 z-20 grid h-9 w-9 place-items-center border border-neon bg-ink text-lg text-neon hover:bg-neon hover:text-ink"
        >
          ×
        </button>
      </div>
    </div>
  )
}

