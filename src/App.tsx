import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Flip } from './lib/gsap'
import { searchCatalog } from './lib/search'
import { DEMO_FAVORITES, DEMO_OVERRIDES, DEMO_PLANNER, DEMO_TRACKS } from './lib/demoData'
import { catalog, getDisplayTitle, getYear } from './data/catalog'
import type { ItemOverride, MediaItem, MediaStatus, PlannerEntry, SortMode } from './data/catalog'
import type { Track, TrackKind } from './data/tracks'
import { usePersistentState } from './hooks/usePersistentState'
import { useReducedMotion } from './hooks/useReducedMotion'
import { useLenis } from './hooks/useLenis'
import { Preloader } from './components/Preloader'
import { SiteHeader } from './components/SiteHeader'
import { Hero } from './components/Hero'
import { FilterDock } from './components/FilterDock'
import type { FormatFilter, StatusFilter, ViewMode } from './components/FilterDock'
import { MediaGrid } from './components/MediaGrid'
import { MediaListView } from './components/MediaListView'
import { MediaTimeline } from './components/MediaTimeline'
import { TicketModal } from './components/TicketModal'
import { StatsSection } from './components/StatsSection'
import { Planner } from './components/Planner'
import { Stickers } from './components/Stickers'
import { Soundtrack } from './components/Soundtrack'
import { DataBackup } from './components/DataBackup'
import type { BackupData } from './components/DataBackup'

type Overrides = Record<number, ItemOverride>
type LocalData = Omit<BackupData, 'version' | 'exportedAt'>
const URL_FORMATS: FormatFilter[] = ['Todos', 'Películas', 'Series', 'Animes']
const URL_STATUSES: StatusFilter[] = ['Todos', 'Por ver', 'Visto']
const URL_SORTS: SortMode[] = ['archivo', 'anio', 'titulo', 'estado', 'favoritos']

/** Lee filtros y ficha abierta desde la URL para poder compartirlos. */
const readUrl = () => {
  const result: {
    tipo?: FormatFilter
    estado?: StatusFilter
    buscar?: string
    favoritos?: boolean
    orden?: SortMode
    vista?: ViewMode
    ficha?: number
    soundtrack?: string[]
  } = {}
  if (typeof window === 'undefined') return result
  const params = new URLSearchParams(window.location.search)
  const tipo = params.get('tipo')
  const tipoMatch = URL_FORMATS.find((value) => value.toLowerCase() === tipo?.toLowerCase())
  if (tipoMatch) result.tipo = tipoMatch
  const estado = params.get('estado')?.toLowerCase().replace(/-/g, ' ') ?? ''
  const estadoMatch = URL_STATUSES.find((value) => value.toLowerCase() === estado)
  if (estadoMatch) result.estado = estadoMatch
  const buscar = params.get('buscar')
  if (buscar) result.buscar = buscar
  if (params.get('favoritos') === '1') result.favoritos = true
  const orden = params.get('orden')
  if (orden && URL_SORTS.includes(orden as SortMode)) result.orden = orden as SortMode
  const vista = params.get('vista')
  if (vista === 'grid' || vista === 'list' || vista === 'timeline') result.vista = vista
  const ficha = window.location.hash.match(/^#ficha-(\d+)$/)
  if (ficha) result.ficha = Number(ficha[1])
  const soundtrack = params.get('soundtrack')
  if (soundtrack) result.soundtrack = soundtrack.split(',').filter(Boolean).slice(0, 25)
  return result
}

const ANIME_TYPES = ['Anime', 'Película Anime', 'OVA', 'Manga']
const revivePlanner = (raw: unknown): PlannerEntry[] =>
  Array.isArray(raw)
    ? raw
        .map((entry): PlannerEntry | null => {
          if (typeof entry === 'number') return { id: entry, note: '' }
          if (entry && typeof entry === 'object' && typeof (entry as PlannerEntry).id === 'number') {
            const value = entry as PlannerEntry
            return { id: value.id, note: String(value.note ?? '') }
          }
          return null
        })
        .filter((entry): entry is PlannerEntry => Boolean(entry))
    : []

const sortItems = (list: MediaItem[], mode: SortMode, favorites: number[]): MediaItem[] => {
  const sorted = [...list]
  switch (mode) {
    case 'anio':
      return sorted.sort((a, b) => Number(getYear(b)) - Number(getYear(a)) || a.id - b.id)
    case 'titulo':
      return sorted.sort((a, b) =>
        getDisplayTitle(a).localeCompare(getDisplayTitle(b), 'es', { sensitivity: 'base' }),
      )
    case 'estado':
      return sorted.sort(
        (a, b) => (a.status === 'Visto' ? 1 : 0) - (b.status === 'Visto' ? 1 : 0) || a.id - b.id,
      )
    case 'favoritos':
      return sorted.sort(
        (a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)) || a.id - b.id,
      )
    default:
      return sorted.sort((a, b) => a.id - b.id)
  }
}

export default function App() {
  const reduced = useReducedMotion()
  useLenis(!reduced)

  const initialUrl = useMemo(readUrl, [])
  const [booting, setBooting] = useState(true)
  const [format, setFormat] = useState<FormatFilter>(initialUrl.tipo ?? 'Todos')
  const [status, setStatus] = useState<StatusFilter>(initialUrl.estado ?? 'Todos')
  const [query, setQuery] = useState(initialUrl.buscar ?? '')
  const [favoritesOnly, setFavoritesOnly] = useState(initialUrl.favoritos ?? false)
  const [selectedId, setSelectedId] = useState<number | null>(initialUrl.ficha ?? null)
  const [tagFilter, setTagFilter] = useState<string | null>(null)
  const [view, setView] = useState<ViewMode>(initialUrl.vista ?? 'grid')
  const [showTop, setShowTop] = useState(false)
  const [projection, setProjection] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [online, setOnline] = useState(() => navigator.onLine)
  const firstVisit = useMemo(() => {
    try {
      const raw = window.localStorage.getItem('factible:first-visit:v1')
      if (raw) return Number(raw)
      const now = Date.now()
      window.localStorage.setItem('factible:first-visit:v1', String(now))
      return now
    } catch {
      return Date.now()
    }
  }, [])

  const [favorites, setFavorites] = usePersistentState<number[]>('factible:favorites:v1', [])
  const [planner, setPlanner] = usePersistentState<PlannerEntry[]>(
    'factible:planner:v1',
    [],
    revivePlanner,
  )
  const [overrides, setOverrides] = usePersistentState<Overrides>('factible:overrides:v1', {})
  const [sort, setSort] = usePersistentState<SortMode>('factible:sort:v1', initialUrl.orden ?? 'archivo')
  const [history, setHistory] = usePersistentState<number[]>('factible:roulette-history:v1', [])
  const [tracks, setTracks] = usePersistentState<Track[]>('factible:tracks:v1', [])

  useEffect(() => {
    if (initialUrl.orden) setSort(initialUrl.orden)
  }, [initialUrl.orden, setSort])

  // "Seguir donde lo dejé": restaura filtros y posición solo si la URL no los define.
  const sessionRestored = useRef(false)
  useEffect(() => {
    if (sessionRestored.current) return
    sessionRestored.current = true
    try {
      const saved = JSON.parse(window.sessionStorage.getItem('factible:session:v1') || 'null') as {
        format?: FormatFilter
        status?: StatusFilter
        query?: string
        sort?: SortMode
        view?: ViewMode
        scrollY?: number
      } | null
      if (!saved) return
      if (!initialUrl.tipo && saved.format) setFormat(saved.format)
      if (!initialUrl.estado && saved.status) setStatus(saved.status)
      if (!initialUrl.buscar && saved.query !== undefined) setQuery(saved.query)
      if (!initialUrl.orden && saved.sort) setSort(saved.sort)
      if (!initialUrl.vista && saved.view) setView(saved.view)
      if (typeof saved.scrollY === 'number' && saved.scrollY > 0 && !initialUrl.ficha) {
        window.scrollTo({ top: saved.scrollY, behavior: 'auto' })
      }
    } catch {
      // Sesión no disponible: se empieza limpio.
    }
  }, [initialUrl])

  useEffect(() => {
    const save = () => {
      try {
        window.sessionStorage.setItem(
          'factible:session:v1',
          JSON.stringify({ format, status, query, sort, view, scrollY: Math.round(window.scrollY) }),
        )
      } catch {
        // Almacenamiento bloqueado: no es crítico.
      }
    }
    save()
    window.addEventListener('scroll', save, { passive: true })
    window.addEventListener('pagehide', save)
    return () => {
      save()
      window.removeEventListener('scroll', save)
      window.removeEventListener('pagehide', save)
    }
  }, [format, status, query, sort, view])

  const searchRef = useRef<HTMLInputElement>(null)
  const spinRef = useRef<(() => void) | null>(null)
  const flipState = useRef<ReturnType<typeof Flip.getState> | null>(null)

  const items = useMemo(
    () => catalog.map((item) => ({ ...item, ...overrides[item.id] })),
    [overrides],
  )

  const newIds = useMemo(
    () => new Set(catalog.filter((item) => item.id >= 98).map((item) => item.id)),
    [],
  )
  const showNewBadge = firstVisit > 0 && Date.now() - firstVisit > 86_400_000

  const captureFlip = useCallback(() => {
    if (!reduced) flipState.current = Flip.getState('.media-card')
  }, [reduced])

  const sortedCatalog = useMemo(
    () => sortItems(items, sort, favorites),
    [items, sort, favorites],
  )

  const visibleItems = useMemo(() => {
    const matchedIds = query.trim()
      ? new Set(searchCatalog(sortedCatalog, query).map((hit) => hit.item.id))
      : null
    return sortedCatalog.filter((item) => {
      if (format === 'Películas' && item.type !== 'Película') return false
      if (format === 'Series' && item.type !== 'Serie') return false
      if (format === 'Animes' && !ANIME_TYPES.includes(item.type)) return false
      if (status !== 'Todos' && item.status !== status) return false
      if (favoritesOnly && !favorites.includes(item.id)) return false
      if (tagFilter && !(item.tags ?? []).includes(tagFilter)) return false
      if (matchedIds && !matchedIds.has(item.id)) return false
      return true
    })
  }, [sortedCatalog, format, status, favoritesOnly, favorites, query, tagFilter])

  const visibleIds = useMemo(
    () => new Set(visibleItems.map((item) => item.id)),
    [visibleItems],
  )

  const selected = selectedId === null ? null : items.find((item) => item.id === selectedId) ?? null
  const selectedIndex = selectedId === null ? -1 : visibleItems.findIndex((item) => item.id === selectedId)
  const seenCount = items.filter((item) => item.status === 'Visto').length

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 700)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (selectedId !== null) return
      const target = event.target as HTMLElement | null
      const typing =
        !!target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      if (typing) return
      if (event.key === '/') {
        event.preventDefault()
        searchRef.current?.focus()
      } else if (event.key.toLowerCase() === 'f') {
        event.preventDefault()
        setFavoritesOnly((active) => !active)
        toast(favoritesOnly ? 'Filtro de favoritos desactivado' : 'Mostrando solo favoritos')
      } else if (event.key.toLowerCase() === 'g') {
        event.preventDefault()
        setView((current) => (current === 'grid' ? 'list' : 'grid'))
      } else if (['1', '2', '3', '4'].includes(event.key)) {
        event.preventDefault()
        setFormat(URL_FORMATS[Number(event.key) - 1])
      } else if (event.key === '?') {
        event.preventDefault()
        setShortcutsOpen((open) => !open)
      } else if (event.key.toLowerCase() === 'p') {
        event.preventDefault()
        setProjection((active) => !active)
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault()
        spinRef.current?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedId, favoritesOnly])

  useEffect(() => {
    document.documentElement.classList.toggle('projection-mode', projection)
    return () => document.documentElement.classList.remove('projection-mode')
  }, [projection])

  // La URL refleja siempre los filtros y la ficha abierta: se puede compartir.
  useEffect(() => {
    const params = new URLSearchParams()
    if (format !== 'Todos') params.set('tipo', format)
    if (status !== 'Todos') params.set('estado', status)
    if (query.trim()) params.set('buscar', query.trim())
    if (favoritesOnly) params.set('favoritos', '1')
    if (sort !== 'archivo') params.set('orden', sort)
    if (view !== 'grid') params.set('vista', view)
    const search = params.toString()
    const hash = selectedId ? `#ficha-${selectedId}` : ''
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${search ? `?${search}` : ''}${hash}`,
    )
  }, [format, status, query, favoritesOnly, sort, view, selectedId])

  useEffect(() => {
    const onPop = () => {
      const url = readUrl()
      setFormat(url.tipo ?? 'Todos')
      setStatus(url.estado ?? 'Todos')
      setQuery(url.buscar ?? '')
      setFavoritesOnly(url.favoritos ?? false)
      setSelectedId(url.ficha ?? null)
      if (url.orden) setSort(url.orden)
      if (url.vista) setView(url.vista)
      try {
        const saved = JSON.parse(window.sessionStorage.getItem('factible:session:v1') || 'null') as {
          view?: ViewMode
        } | null
        if (saved?.view) setView(saved.view)
      } catch {
        // Sin preferencias guardadas.
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [setSort])

  const toggleFavorite = useCallback(
    (id: number) => {
      captureFlip()
      const wasFavorite = favorites.includes(id)
      setFavorites((previous) =>
        previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id],
      )
      const title = items.find((item) => item.id === id)
      toast(wasFavorite ? 'Quitado de favoritos' : 'Añadido a favoritos', {
        description: title ? getDisplayTitle(title) : undefined,
      })
    },
    [captureFlip, favorites, items, setFavorites],
  )

  const toggleSeen = useCallback(
    (id: number) => {
      captureFlip()
      const item = items.find((value) => value.id === id)
      const next = item?.status === 'Visto' ? 'Por ver' : 'Visto'
      setOverrides((previous) => ({ ...previous, [id]: { ...previous[id], status: next } }))
      toast(next === 'Visto' ? 'Marcado como visto' : 'Vuelto a pendiente', {
        description: item ? getDisplayTitle(item) : undefined,
      })
    },
    [captureFlip, items, setOverrides],
  )

  const changeStatus = useCallback(
    (id: number, next: MediaStatus) => {
      captureFlip()
      setOverrides((previous) => ({ ...previous, [id]: { ...previous[id], status: next } }))
      toast(next === 'Visto' ? 'Película vista' : 'Vuelta a pendiente')
    },
    [captureFlip, setOverrides],
  )

  const changeNote = useCallback(
    (id: number, note: string) => {
      setOverrides((previous) => ({ ...previous, [id]: { ...previous[id], note } }))
      toast('Reseña guardada')
    },
    [setOverrides],
  )

  const allTags = useMemo(
    () => [...new Set(items.flatMap((item) => item.tags ?? []))].sort((a, b) => a.localeCompare(b, 'es')),
    [items],
  )

  const toggleTag = useCallback(
    (id: number, tag: string) => {
      setOverrides((previous) => {
        const current = previous[id] ?? {}
        const tags = current.tags ?? []
        const next = tags.includes(tag) ? tags.filter((value) => value !== tag) : [...tags, tag]
        const updated: ItemOverride = { ...current, tags: next }
        if (!next.length) updated.tags = undefined
        return { ...previous, [id]: updated }
      })
      toast(allTags.includes(tag) ? 'Etiqueta actualizada' : 'Etiqueta creada')
    },
    [setOverrides, allTags],
  )

  const rateItem = useCallback(
    (id: number, rating: number) => {
      setOverrides((previous) => {
        const current = { ...(previous[id] ?? {}) }
        if (rating <= 0) delete current.rating
        else current.rating = rating
        return { ...previous, [id]: current }
      })
      toast(rating > 0 ? `Nota guardada: ${rating}/5 ★` : 'Nota eliminada')
    },
    [setOverrides],
  )

  const addToPlanner = useCallback(
    (id: number) => {
      setPlanner((previous) =>
        previous.some((entry) => entry.id === id) ? previous : [...previous, { id, note: '' }],
      )
      toast('Añadido a tu plan')
    },
    [setPlanner],
  )

  const removeFromPlanner = useCallback(
    (id: number) => {
      setPlanner((previous) => previous.filter((entry) => entry.id !== id))
    },
    [setPlanner],
  )

  const togglePlanner = useCallback(
    (id: number) => {
      setPlanner((previous) =>
        previous.some((entry) => entry.id === id)
          ? previous.filter((entry) => entry.id !== id)
          : [...previous, { id, note: '' }],
      )
    },
    [setPlanner],
  )

  const changePlannerNote = useCallback(
    (id: number, note: string) => {
      setPlanner((previous) =>
        previous.map((entry) => (entry.id === id ? { ...entry, note } : entry)),
      )
    },
    [setPlanner],
  )

  const movePlanner = useCallback(
    (from: number, to: number) => {
      setPlanner((previous) => {
        const next = [...previous]
        const [moved] = next.splice(from, 1)
        next.splice(to, 0, moved)
        return next
      })
    },
    [setPlanner],
  )

  const changeTrackKind = useCallback(
    (id: string, kind: TrackKind) =>
      setTracks((previous) =>
        previous.map((track) => (track.id === id ? { ...track, kind } : track)),
      ),
    [setTracks],
  )

  const addTrack = useCallback(
    (track: Track) => setTracks((previous) => [...previous, track]),
    [setTracks],
  )

  const removeTrack = useCallback(
    (id: string) => setTracks((previous) => previous.filter((track) => track.id !== id)),
    [setTracks],
  )

  const changeTrackNote = useCallback(
    (id: string, note: string) =>
      setTracks((previous) =>
        previous.map((track) => (track.id === id ? { ...track, note } : track)),
      ),
    [setTracks],
  )

  const favoriteTrack = useCallback(
    (id: string) =>
      setTracks((previous) =>
        previous.map((track) =>
          track.id === id ? { ...track, favorite: !track.favorite } : track,
        ),
      ),
    [setTracks],
  )

  const onRouletteWin = useCallback(
    (id: number) => {
      setHistory((previous) => [...previous.filter((value) => value !== id), id].slice(-5))
    },
    [setHistory],
  )

  const resetFilters = () => {
    captureFlip()
    setFormat('Todos')
    setStatus('Todos')
    setQuery('')
    setFavoritesOnly(false)
    setTagFilter(null)
  }

  const backupData: LocalData = {
    favorites,
    planner,
    overrides,
    sort,
    view,
    projection,
    history,
    tracks,
  }

  const importBackup = (data: LocalData) => {
    captureFlip()
    setFavorites(data.favorites)
    setPlanner(data.planner)
    setOverrides(data.overrides)
    setSort(data.sort)
    setHistory(data.history)
    const importedTracks = (data as unknown as { tracks?: unknown }).tracks
    if (Array.isArray(importedTracks)) setTracks(importedTracks as Track[])
    toast('Datos restaurados', { description: 'Tu respaldo se aplicó correctamente.' })
  }

  const loadDemo = () => {
    captureFlip()
    setFavorites(DEMO_FAVORITES)
    setPlanner(DEMO_PLANNER)
    setOverrides(DEMO_OVERRIDES as Overrides)
    setTracks(DEMO_TRACKS)
    toast('Datos de ejemplo cargados', { description: 'Puedes quitarlos con REINICIAR.' })
  }

  const resetAll = () => {
    captureFlip()
    setFavorites([])
    setPlanner([])
    setOverrides({})
    setSort('archivo')
    setHistory([])
    setTracks([])
    toast('Datos reiniciados')
  }

  const hasFilters =
    format !== 'Todos' || status !== 'Todos' || query !== '' || favoritesOnly || tagFilter !== null

  return (
    <div className="min-h-screen bg-ink text-bone">
      {booting && <Preloader reduced={reduced} onDone={() => setBooting(false)} />}

      <SiteHeader
        total={items.length}
        favorites={favorites.length}
        seen={seenCount}
        tracks={tracks.length}
      />

      <main>
        <Hero
          items={items}
          format={format}
          status={status}
          query={query}
          favoritesOnly={favoritesOnly}
          favorites={favorites}
          history={history}
          onWin={onRouletteWin}
          spinRef={spinRef}
          onOpen={(item) => setSelectedId(item.id)}
          reduced={reduced}
        />

        <section id="cartelera" className="px-5 pb-20 pt-16 md:px-10 md:pb-28">
          <div className="mx-auto max-w-[1600px]">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="mono text-neon">LA FILA DE ESPERA</div>
                <h2 className="display mt-2 text-5xl md:text-7xl">TODOS LOS TÍTULOS</h2>
              </div>
              <p className="mono text-muted">
                ORDEN: {sort.toUpperCase()} / 001 — {String(items.length).padStart(3, '0')}
              </p>
            </div>

            <FilterDock
              format={format}
              onFormat={setFormat}
              status={status}
              onStatus={setStatus}
              query={query}
              onQuery={setQuery}
              favoritesOnly={favoritesOnly}
              onFavoritesOnly={setFavoritesOnly}
              sort={sort}
              onSort={setSort}
              searchRef={searchRef}
              tags={allTags}
              tagFilter={tagFilter}
              onTagFilter={setTagFilter}
              view={view}
              onView={setView}
              count={visibleItems.length}
              total={items.length}
              onBeforeChange={captureFlip}
            />

            {visibleItems.length === 0 ? (
              <div className="border border-dashed border-white/20 py-24 text-center">
                <div className="display text-4xl text-bone">SALA VACÍA</div>
                <p className="mt-3 text-sm text-muted">
                  Ningún título cumple esa combinación. Prueba con otros filtros.
                </p>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mono mt-6 border border-neon px-5 py-3 text-neon hover:bg-neon hover:text-ink"
                  >
                    LIMPIAR FILTROS
                  </button>
                )}
              </div>
            ) : view === 'grid' ? (
              <MediaGrid
                items={sortedCatalog}
                visibleIds={visibleIds}
                flipState={flipState}
                favorites={favorites}
                onOpen={(item) => setSelectedId(item.id)}
                onToggleFavorite={toggleFavorite}
                onToggleSeen={toggleSeen}
                newIds={showNewBadge ? newIds : undefined}
                reduced={reduced}
              />
            ) : view === 'list' ? (
              <MediaListView
                items={sortedCatalog}
                visibleIds={visibleIds}
                favorites={favorites}
                onOpen={(item) => setSelectedId(item.id)}
                onToggleFavorite={toggleFavorite}
              />
            ) : (
              <MediaTimeline
                items={sortedCatalog}
                visibleIds={visibleIds}
                onOpen={(item) => setSelectedId(item.id)}
                reduced={reduced}
              />
            )}
          </div>
        </section>

        <Planner
          items={items}
          planner={planner}
          onAdd={addToPlanner}
          onRemove={removeFromPlanner}
          onNote={changePlannerNote}
          onMove={movePlanner}
          favorites={favorites}
          onToggleFavorite={toggleFavorite}
          onOpen={(item) => setSelectedId(item.id)}
        />

        <Soundtrack
          tracks={tracks}
          onAdd={addTrack}
          onRemove={removeTrack}
          onNote={changeTrackNote}
          onFavorite={favoriteTrack}
          onKind={changeTrackKind}
          initialSelection={initialUrl.soundtrack}
          reduced={reduced}
        />

        <StatsSection items={items} favorites={favorites.length} reduced={reduced} />

        <footer className="border-t border-white/10 px-5 py-10 md:px-10">
          <div className="mx-auto max-w-[1600px]">
            <div className="flex flex-wrap items-center justify-between gap-4 mono text-muted">
              <span>FACTIBLE · CREA TU CARTELERA</span>
              <span>HECHO SIN BASE DE DATOS · SOLO ARCHIVOS Y UN POCO DE CINE</span>
              <div className="flex gap-4">
                {!online && (
                  <span className="border border-neon/50 px-2 py-1 text-neon">SIN CONEXIÓN</span>
                )}
                <button
                  type="button"
                  onClick={loadDemo}
                  className="text-neon hover:underline"
                >
                  CARGAR EJEMPLO
                </button>
                <button
                  type="button"
                  onClick={() => setShortcutsOpen(true)}
                  className="text-neon hover:underline"
                >
                  ATAJOS ?
                </button>
                <button
                  type="button"
                  onClick={() => setProjection((active) => !active)}
                  aria-pressed={projection}
                  className={projection ? 'text-bone underline' : 'text-neon hover:underline'}
                >
                  {projection ? 'SALIR PROYECCIÓN' : 'MODO PROYECCIÓN P'}
                </button>
                <a href="#top" className="text-neon hover:underline">VOLVER ARRIBA ↑</a>
              </div>
            </div>
            <DataBackup data={backupData} onImport={importBackup} onReset={resetAll} />
          </div>
        </footer>
      </main>

      {showTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })}
          className="fixed bottom-5 left-5 z-40 border border-neon bg-ink px-3 py-3 mono text-neon transition-colors hover:bg-neon hover:text-ink"
        >
          ↑ ARRIBA
        </button>
      )}

      {!projection && <Stickers reduced={reduced} />}

      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-[95] grid place-items-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="ticket w-full max-w-md p-6"
            role="dialog"
            aria-modal="true"
            aria-label="Atajos de teclado"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mono text-neon">ATAJOS DE TECLADO</div>
            <h3 className="display mt-2 text-3xl">MANEJA LA CARTELERA</h3>
            <dl className="mt-5 space-y-2 mono text-sm">
              {[
                ['/', 'Buscar en el archivo'],
                ['F', 'Solo favoritos'],
                ['G', 'Grid / lista'],
                ['1–4', 'Todos / Películas / Series / Animes'],
                ['R', 'Girar la ruleta'],
                ['← →', 'Navegar la ficha abierta'],
                ['P', 'Modo proyección'],
                ['?', 'Mostrar u ocultar esta ayuda'],
                ['ESC', 'Cerrar ficha'],
              ].map(([key, label]) => (
                <div key={key} className="flex items-center justify-between gap-4 border-b border-white/10 pb-2">
                  <dt className="border border-neon px-2 py-1 text-neon">{key}</dt>
                  <dd className="text-right text-bone">{label}</dd>
                </div>
              ))}
            </dl>
            <button
              type="button"
              onClick={() => setShortcutsOpen(false)}
              className="mono mt-6 w-full border border-neon px-4 py-3 text-neon hover:bg-neon hover:text-ink"
            >
              ENTENDIDO
            </button>
          </div>
        </div>
      )}

      {selected && (
        <TicketModal
          item={selected}
          favorite={favorites.includes(selected.id)}
          inPlanner={planner.some((entry) => entry.id === selected.id)}
          total={items.length}
          reduced={reduced}
          canPrev={selectedIndex > 0}
          canNext={selectedIndex >= 0 && selectedIndex < visibleItems.length - 1}
          rating={selected.rating}
          onRate={rateItem}
          onPrev={() => openVisibleAt(selectedIndex - 1)}
          onNext={() => openVisibleAt(selectedIndex + 1)}
          onTogglePlanner={togglePlanner}
          onClose={() => setSelectedId(null)}
          onToggleFavorite={toggleFavorite}
          onNoteChange={changeNote}
          onStatusChange={changeStatus}
          allTags={allTags}
          onToggleTag={toggleTag}
        />
      )}
    </div>
  )

  function openVisibleAt(index: number) {
    const item = visibleItems[index]
    if (item) setSelectedId(item.id)
  }
}
