import { useEffect, useMemo, useRef, useState } from 'react'
import {
  animate,
  createDraggable,
  createLayout,
  createScope,
  onScroll,
  spring,
  splitText,
  stagger,
} from 'animejs'
import { toast } from 'sonner'
import { TRACK_KINDS, kindLabel } from '../data/tracks'
import type { Track, TrackKind } from '../data/tracks'
import { fetchSpotifyPreview, parseSpotifyUrl } from '../lib/spotify'
import { TrackTicket } from './TrackTicket'

interface Props {
  tracks: Track[]
  onAdd: (track: Track) => void
  onRemove: (id: string) => void
  onNote: (id: string, note: string) => void
  onFavorite: (id: string) => void
  onKind: (id: string, kind: TrackKind) => void
  initialSelection?: string[]
  reduced: boolean
}

type GridSize = 3 | 4 | 5
type CaptureFormat = 'square' | 'story'
type CollageStyle = 'cartel' | 'vinilo'

const SIZES: GridSize[] = [3, 4, 5]

const loadCover = (url: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    if (!url) return resolve(null)
    const image = new Image()
    image.crossOrigin = 'anonymous'
    const timer = window.setTimeout(() => resolve(null), 10000)
    image.onload = () => {
      window.clearTimeout(timer)
      resolve(image)
    }
    image.onerror = () => {
      window.clearTimeout(timer)
      resolve(null)
    }
    image.src = url
  })

const loadCovers = async (
  urls: string[],
  onMissing?: (count: number) => void,
): Promise<Array<HTMLImageElement | null>> => {
  const result: Array<HTMLImageElement | null> = []
  let missing = 0
  for (const url of urls) {
    let image: HTMLImageElement | null = null
    try {
      const response = await fetch(url, { mode: 'cors' })
      if (response.ok) {
        const blobUrl = URL.createObjectURL(await response.blob())
        image = await loadCover(blobUrl)
        URL.revokeObjectURL(blobUrl)
      }
    } catch {
      // Se prueba la URL directa.
    }
    const cover =
      image ?? (await loadCover(`${url}${url.includes('?') ? '&' : '?'}__c=${Date.now()}`))
    if (!cover) missing++
    result.push(cover)
  }
  if (missing && onMissing) onMissing(missing)
  return result
}

export function Soundtrack({
  tracks,
  onAdd,
  onRemove,
  onNote,
  onFavorite,
  onKind,
  initialSelection,
  reduced,
}: Props) {
  const root = useRef<HTMLElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const collageRef = useRef<HTMLDivElement>(null)
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [filter, setFilter] = useState<'Todos' | TrackKind>('Todos')
  const [size, setSize] = useState<GridSize>(3)
  const [style, setStyle] = useState<CollageStyle>('cartel')
  const [busy, setBusy] = useState(false)
  const [openTrack, setOpenTrack] = useState<string | null>(null)
  const [captureFormat, setCaptureFormat] = useState<CaptureFormat>('square')
  const [selectionOverrides, setSelectionOverrides] = useState<string[] | null>(
    initialSelection ?? null,
  )

  const selectedTrack = tracks.find((track) => track.id === openTrack) ?? null

  const filtered = useMemo(
    () => (filter === 'Todos' ? tracks : tracks.filter((track) => track.kind === filter)),
    [tracks, filter],
  )

  const counts = useMemo(
    () =>
      Object.fromEntries(
        TRACK_KINDS.map((kind) => [kind, tracks.filter((track) => track.kind === kind).length]),
      ) as Record<TrackKind, number>,
    [tracks],
  )

  const topArtist = useMemo(() => {
    const counts = new Map<string, number>()
    tracks.forEach((track) => {
      const name = track.artist.trim()
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
    })
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  }, [tracks])

  const collageSelection = useMemo(() => {
    if (selectionOverrides?.length) {
      const ordered = selectionOverrides
        .map((id) => tracks.find((track) => track.id === id))
        .filter((track): track is Track => Boolean(track))
      return ordered.slice(0, size * size)
    }
    return [...tracks]
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.addedAt - a.addedAt)
      .slice(0, size * size)
  }, [tracks, size, selectionOverrides])

  useEffect(() => {
    if (reduced || !root.current) return
    const scope = createScope({ root: root.current })
    scope.add(() => {
      if (title.current) {
        const split = splitText(title.current, { accessible: true })
        split.addEffect(() =>
          animate(split.chars, {
            opacity: [0, 1],
            y: [24, 0],
            ease: spring({ bounce: 0.3, duration: 620 }),
            delay: stagger(18),
          }),
        )
        animate('.soundtrack-in', {
          opacity: [0, 1],
          y: [18, 0],
          ease: 'out(3)',
          delay: stagger(60, { start: 180 }),
        })
      }
      animate('.soundtrack-card', {
        opacity: [0, 1],
        scale: [0.94, 1],
        ease: 'out(3)',
        autoplay: onScroll({
          target: '.soundtrack-list',
          enter: 'bottom top',
          sync: true,
        }),
      })
    })
    return () => scope.revert()
  }, [reduced])

  useEffect(() => {
    if (reduced || !collageRef.current) return
    const rootEl = collageRef.current
    const layout = createLayout(rootEl, {
      children: '.collage-cell',
      duration: 420,
      ease: 'inOut(2.5)',
      properties: ['boxShadow'],
      enterFrom: { opacity: 0 },
      leaveTo: { opacity: 0 },
    })
    const scope = createScope({ root: rootEl })
    scope.add(() => {
      const cells = Array.from(rootEl.querySelectorAll<HTMLElement>('.collage-cell'))
      cells.forEach((cell) => {
        createDraggable(cell, {
          container: rootEl,
          snap: 1,
          releaseStiffness: 38,
          releaseEase: 'out(3)',
          onGrab: () => animate(cell, { scale: 1.05, ease: spring({ bounce: 0.4, duration: 320 }) }),
          onRelease: () => animate(cell, { scale: 1, ease: spring({ bounce: 0.6, duration: 480 }) }),
        })
      })
    })
    return () => {
      scope.revert()
      layout.revert?.()
    }
  }, [size, style, collageSelection.length, reduced])

  const addTrack = async () => {
    if (!url.trim()) return
    setLoading(true)
    try {
      const preview = await fetchSpotifyPreview(url)
      if (tracks.some((track) => track.id === preview.id)) {
        toast('Ese título ya está en tu soundtrack')
        return
      }
      onAdd({
        ...preview,
        note: '',
        favorite: false,
        addedAt: Date.now(),
      })
      setUrl('')
      toast('Track añadido al soundtrack', { description: preview.title })
    } catch (error) {
      toast(error instanceof Error ? error.message : 'No pude añadir ese track', {
        description: 'Revisa que sea un enlace público de Spotify.',
      })
    } finally {
      setLoading(false)
    }
  }

  const exportCollage = async () => {
    if (!collageSelection.length) return
    setBusy(true)
    try {
      await document.fonts.ready
      const canvas = document.createElement('canvas')
      const cells = size * size
      const width = 1080
      const height = captureFormat === 'story' ? 1920 : 1080
      const gridSide = captureFormat === 'story' ? width - 120 : width
      const offsetX = (width - gridSide) / 2
      const offsetY = captureFormat === 'story' ? 150 : 0
      const pad = size === 5 ? 22 : 34
      const gap = size === 5 ? 10 : 16
      const cell = (gridSide - pad * 2 - gap * (size - 1)) / size
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      ctx.fillStyle = '#08080a'
      ctx.fillRect(0, 0, width, height)
      const glow = ctx.createRadialGradient(width / 2, height / 2, 40, width / 2, height / 2, height)
      glow.addColorStop(0, 'rgba(255,43,43,0.16)')
      glow.addColorStop(1, 'rgba(255,43,43,0)')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, width, height)

      if (captureFormat === 'story') {
        ctx.fillStyle = '#f4eee7'
        ctx.font = '400 62px Anton, Impact, sans-serif'
        ctx.fillText('MI SOUNDTRACK', 48, 96)
        ctx.fillStyle = '#ff2b2b'
        ctx.font = '500 18px "DM Mono", monospace'
        ctx.fillText('FACTIBLE · CARTELERA', 48, 124)
      }

      let missingCovers = 0
      const covers = await loadCovers(
        collageSelection.map((track) => track.coverUrl),
        (count) => {
          missingCovers = count
        },
      )
      Array.from({ length: cells }).forEach((_, index) => {
        const x = offsetX + pad + (index % size) * (cell + gap)
        const y = offsetY + pad + Math.floor(index / size) * (cell + gap)
        const track = collageSelection[index]
        const image = covers[index]

        ctx.save()
        if (style === 'vinilo') {
          ctx.beginPath()
          ctx.arc(x + cell / 2, y + cell / 2, cell / 2 - 2, 0, Math.PI * 2)
          ctx.clip()
        }
        if (image && track) {
          ctx.drawImage(image, x, y, cell, cell)
        } else {
          ctx.fillStyle = '#17171d'
          ctx.fillRect(x, y, cell, cell)
          ctx.fillStyle = 'rgba(255,43,43,0.35)'
          ctx.font = `400 ${Math.round(cell / 4)}px Anton, sans-serif`
          ctx.textAlign = 'center'
          ctx.fillText('+', x + cell / 2, y + cell / 2 + cell / 12)
          ctx.textAlign = 'left'
        }
        ctx.restore()

        ctx.strokeStyle = track ? 'rgba(255,43,43,0.55)' : 'rgba(244,238,231,0.12)'
        ctx.lineWidth = 2
        if (style === 'vinilo') {
          ctx.beginPath()
          ctx.arc(x + cell / 2, y + cell / 2, cell / 2 - 2, 0, Math.PI * 2)
          ctx.stroke()
        } else {
          ctx.strokeRect(x, y, cell, cell)
        }

        if (track) {
          ctx.fillStyle = 'rgba(8,8,10,0.85)'
          ctx.fillRect(x, y + cell - 22, cell, 22)
          ctx.fillStyle = '#f4eee7'
          ctx.font = '500 9px "DM Mono", monospace'
          const name = track.title.toUpperCase().slice(0, Math.floor(cell / 6))
          ctx.fillText(name, x + 5, y + cell - 7)
        }
      })

      ctx.fillStyle = '#ff2b2b'
      ctx.font = '500 13px "DM Mono", monospace'
      ctx.fillText('FACTIBLE · MI SOUNDTRACK', offsetX + pad, height - 22)
      ctx.textAlign = 'right'
      ctx.fillText('frappefactible.github.io', width - offsetX - pad, height - 22)
      ctx.textAlign = 'left'

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = `factible-soundtrack-${size}x${size}-${captureFormat}.png`
      link.click()
      URL.revokeObjectURL(link.href)
      toast('Collage descargado', {
        description: missingCovers
          ? `${missingCovers} carátula(s) no disponible(s): se dejaron en blanco.`
          : `${cells} portadas · ${style === 'vinilo' ? 'vinilo' : 'cartel'}`,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section ref={root} id="soundtrack" className="border-t border-white/10 px-5 py-20 md:px-10 md:py-28">
      <div className="mx-auto max-w-[1600px]">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="mono text-neon">MÚSICA PARA ESTA CARTELERA</div>
            <h2 ref={title} className="display mt-2 text-5xl md:text-7xl">
              MI SOUNDTRACK
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-muted soundtrack-in">
            Tracks, álbumes, EP y singles que suenan mientras elijo qué ver. Pega un link de
            Spotify y arma tu collage.
          </p>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_1fr]">
          <div className="min-w-0 border border-white/10 bg-ink p-5 soundtrack-in">
            <div className="mono text-muted">AÑADIR DESDE SPOTIFY</div>
            <div className="mt-3 flex gap-2">
              <input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !loading) addTrack()
                }}
                type="url"
                placeholder="https://open.spotify.com/track/…"
                aria-label="Enlace de Spotify"
                className="min-w-0 flex-1 border border-white/15 bg-white/5 px-3 py-3 mono text-bone placeholder:text-muted/70 focus:border-neon focus:outline-none"
              />
              <button
                type="button"
                onClick={addTrack}
                disabled={loading || !parseSpotifyUrl(url)}
                className="bg-neon px-4 py-3 mono text-ink transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {loading ? '…' : '+ AÑADIR'}
              </button>
            </div>
            <p className="mono mt-3 text-muted">
              Pega el link tal cual (mayúsculas, /intl-…/ o spotify.link también funcionan) ·
              sin iniciar sesión · guardado en tu navegador.
            </p>

            <div className="mt-5 flex flex-wrap gap-1.5">
              {(['Todos', ...TRACK_KINDS] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setFilter(kind)}
                  aria-pressed={filter === kind}
                  className={`border px-3 py-2 mono ${
                    filter === kind
                      ? 'border-neon bg-neon/15 text-neon'
                      : 'border-white/15 text-muted hover:text-bone'
                  }`}
                >
                  {kind === 'Todos' ? `TODOS (${tracks.length})` : `${kindLabel[kind]} (${counts[kind]})`}
                </button>
              ))}
            </div>

            {tracks.length > 0 && (
              <div className="mt-5 grid gap-px border border-white/10 bg-white/10 sm:grid-cols-3">
                {[
                  ['TÍTULOS', tracks.length.toString()],
                  ['FAVORITOS', tracks.filter((track) => track.favorite).length.toString()],
                  [
                    'ARTISTA TOP',
                    topArtist ?? '—',
                  ],
                ].map(([label, value]) => (
                  <div key={label} className="bg-ink p-3">
                    <div className="mono text-muted">{label}</div>
                    <div className="display mt-1 truncate text-xl leading-none text-bone">{value}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="soundtrack-list mt-4 max-h-[520px] space-y-2 overflow-y-auto pr-1">
              {filtered.length === 0 ? (
                <div className="border border-dashed border-white/15 py-12 text-center">
                  <div className="display text-2xl text-muted">SIN MÚSICA</div>
                  <p className="mono mt-2 text-muted">Pega un link de Spotify para empezar.</p>
                </div>
              ) : (
                filtered.map((track) => (
                  <div
                    key={track.id}
                    className="soundtrack-card flex items-center gap-3 border-l-2 border-neon bg-white/[0.03] p-2"
                  >
                    <img src={track.coverUrl} alt="" className="h-14 w-14 shrink-0 object-cover" loading="lazy" />
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setOpenTrack(track.id)}
                        className="block w-full truncate text-left text-sm text-bone hover:text-neon"
                        title={`Abrir ficha de ${track.title}`}
                      >
                        {track.title}
                      </button>
                      <div className="mono mt-1 truncate text-muted">
                        {track.artist || kindLabel[track.kind]}
                      </div>
                      <input
                        value={track.note}
                        onChange={(event) => onNote(track.id, event.target.value)}
                        placeholder="nota…"
                        aria-label={`Nota para ${track.title}`}
                        className="mt-1 w-full border-b border-white/10 bg-transparent pb-0.5 mono text-xs text-bone placeholder:text-muted/60 focus:border-neon focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onFavorite(track.id)}
                      aria-label={track.favorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
                      aria-pressed={track.favorite}
                      className={`text-lg ${track.favorite ? 'text-neon' : 'text-white/30 hover:text-neon'}`}
                    >
                      ♥
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(track.id)}
                      aria-label={`Quitar ${track.title}`}
                      className="grid h-8 w-8 place-items-center border border-white/15 text-muted hover:border-neon hover:text-neon"
                    >
                      ×
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="min-w-0 border border-white/10 bg-ink p-5 soundtrack-in">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="mono text-muted">COLLAGE EDITORIAL</div>
                <div className="mono mt-1 text-neon">{collageSelection.length} PORTADAS</div>
              </div>
              <div className="flex gap-1.5">
                {SIZES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setSize(value)}
                    aria-pressed={size === value}
                    className={`border px-3 py-2 mono ${
                      size === value ? 'border-neon bg-neon/15 text-neon' : 'border-white/15 text-muted'
                    }`}
                  >
                    {value}×{value}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {(['cartel', 'vinilo'] as CollageStyle[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setStyle(option)}
                  aria-pressed={style === option}
                  className={`border px-3 py-2 mono ${
                    style === option ? 'border-neon bg-neon/15 text-neon' : 'border-white/15 text-muted'
                  }`}
                >
                  {option === 'cartel' ? '▦ CARTEL' : '◯ VINILO'}
                </button>
              ))}
              <span className="mx-1 hidden w-px bg-white/15 sm:block" />
              {(['square', 'story'] as CaptureFormat[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setCaptureFormat(option)}
                  aria-pressed={captureFormat === option}
                  className={`border px-3 py-2 mono ${
                    captureFormat === option
                      ? 'border-bone/60 bg-bone/10 text-bone'
                      : 'border-white/15 text-muted'
                  }`}
                >
                  {option === 'square' ? '1:1' : '9:16'}
                </button>
              ))}
            </div>

            <div
              ref={collageRef}
              className="mt-4 aspect-square w-full gap-1.5 bg-ash p-2"
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: size * size }).map((_, index) => {
                const track = collageSelection[index]
                return (
                  <div
                    key={track?.id ?? `empty-${index}`}
                    className="collage-cell relative min-h-0 overflow-hidden border border-neon/40"
                  >
                    {track ? (
                      <>
                        <img src={track.coverUrl} alt="" className="h-full w-full object-cover" draggable={false} />
                        <span className="absolute inset-x-0 bottom-0 truncate bg-ink/80 px-1 mono text-[8px] text-bone">
                          {track.title}
                        </span>
                      </>
                    ) : (
                      <span className="grid h-full place-items-center mono text-[9px] text-muted/40">+</span>
                    )}
                  </div>
                )
              })}
            </div>

            <button
              type="button"
              onClick={exportCollage}
              disabled={!collageSelection.length || busy}
              className="neon-glow mt-4 w-full bg-neon px-4 py-3 mono text-ink transition-transform hover:-translate-y-0.5 disabled:opacity-40"
            >
              {busy ? 'GENERANDO…' : '↓ DESCARGAR COLLAGE'}
            </button>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const params = new URLSearchParams(window.location.search)
                  params.set('soundtrack', collageSelection.map((track) => track.id).join(','))
                  window.history.replaceState(null, '', `${window.location.pathname}?${params}`)
                  navigator.clipboard
                    ?.writeText(window.location.href)
                    .then(() => toast('Enlace del collage copiado'))
                    .catch(() => toast('Enlace listo en la barra de direcciones'))
                }}
                className="border border-white/25 px-4 py-2.5 mono text-muted transition-colors hover:border-neon hover:text-neon"
              >
                ⧉ COPIAR ENLACE DEL COLLAGE
              </button>
              {selectionOverrides && (
                <button
                  type="button"
                  onClick={() => setSelectionOverrides(null)}
                  className="mono text-muted underline decoration-neon underline-offset-4 hover:text-neon"
                >
                  USAR MIS FAVORITOS
                </button>
              )}
            </div>
            <p className="mono mt-3 text-muted">
              Arrastra las portadas para reordenar · el collage usa tus favoritos primero.
            </p>
          </div>
        </div>
      </div>

      {selectedTrack && (
        <TrackTicket
          track={selectedTrack}
          reduced={reduced}
          onClose={() => setOpenTrack(null)}
          onNote={onNote}
          onKind={onKind}
          onFavorite={onFavorite}
          onRemove={onRemove}
        />
      )}
    </section>
  )
}
