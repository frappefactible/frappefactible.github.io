import type { PlannerEntry } from '../data/catalog'
import type { Track } from '../data/tracks'

/** Datos de muestra para que un visitante nuevo vea la web "viva" al compartirla. */
export const DEMO_FAVORITES = [13, 16, 19, 70, 92, 94]

export const DEMO_PLANNER: PlannerEntry[] = [
  { id: 95, note: 'la sugerencia del mes' },
  { id: 98, note: 'pendiente de la semana' },
  { id: 100, note: 'para un domingo lluvioso' },
]

export const DEMO_OVERRIDES: Record<number, { status?: 'Visto'; note?: string; rating?: number }> = {
  9: { status: 'Visto', rating: 5, note: 'El ballet de la venganza. Impecable.' },
  12: { status: 'Visto', rating: 4, note: 'Lluvia, neón y un dúo inolvidable.' },
  70: { status: 'Visto', rating: 5, note: 'La píldora roja sigue siendo今日.' },
  95: { rating: 4 },
}

export const DEMO_TRACKS: Track[] = [
  {
    id: '7qiZfU4dY1lWllzX7mPBI3',
    url: 'https://open.spotify.com/track/7qiZfU4dY1lWllzX7mPBI3',
    kind: 'track',
    title: 'Shape of You',
    artist: 'Ed Sheeran',
    coverUrl: 'https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e02ba5db46f4b838ef6027e6f96',
    embedUrl: 'https://open.spotify.com/embed/track/7qiZfU4dY1lWllzX7mPBI3',
    note: 'para empezar la noche',
    favorite: true,
    addedAt: Date.now() - 86_400_000,
  },
  {
    id: '0VjIjW4GlUZAMYd2vXMi3b',
    url: 'https://open.spotify.com/track/0VjIjW4GlUZAMYd2vXMi3b',
    kind: 'track',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    coverUrl: 'https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e028863bc11d2aa12b54f5aeb36',
    embedUrl: 'https://open.spotify.com/embed/track/0VjIjW4GlUZAMYd2vXMi3b',
    note: 'neón puro',
    favorite: false,
    addedAt: Date.now() - 172_800_000,
  },
  {
    id: '1mea3bSkSGXuIRvnydlB5b',
    url: 'https://open.spotify.com/track/1mea3bSkSGXuIRvnydlB5b',
    kind: 'track',
    title: 'Viva La Vida',
    artist: 'Coldplay',
    coverUrl: 'https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02e21cc1db05580b6f2d2a3b6e',
    embedUrl: 'https://open.spotify.com/embed/track/1mea3bSkSGXuIRvnydlB5b',
    note: '',
    favorite: false,
    addedAt: Date.now() - 259_200_000,
  },
]
