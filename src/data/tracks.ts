/** Tipos del apartado SOUNDTRACK (música guardada en el navegador). */

export type TrackKind = 'track' | 'album' | 'ep' | 'single'

export interface Track {
  id: string
  /** URL pública de Spotify (open.spotify.com o spotify.link). */
  url: string
  kind: TrackKind
  title: string
  artist: string
  coverUrl: string
  /** URL del iframe devuelta por oEmbed. */
  embedUrl: string
  note: string
  favorite: boolean
  addedAt: number
}

export const TRACK_KINDS: TrackKind[] = ['track', 'album', 'ep', 'single']

export const kindLabel: Record<TrackKind, string> = {
  track: 'TRACK',
  album: 'ÁLBUM',
  ep: 'EP',
  single: 'SINGLE',
}

export const getTrackId = (url: string): string =>
  url.split('?')[0].split('/').filter(Boolean).pop() ?? ''
