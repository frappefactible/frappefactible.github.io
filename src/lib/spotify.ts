import { getTrackId } from '../data/tracks'
import type { TrackKind } from '../data/tracks'

interface OEmbedResponse {
  html: string
  title: string
  thumbnail_url: string | null
  provider_name: string
}

export interface SpotifyPreview {
  id: string
  url: string
  kind: TrackKind
  title: string
  artist: string
  coverUrl: string
  embedUrl: string
}

const VALID_HOSTS = ['open.spotify.com', 'www.open.spotify.com', 'spotify.link']
const memoryCache = new Map<string, SpotifyPreview>()

/** Acepta URLs de open.spotify.com y spotify.link, y extrae un embed seguro. */
export const parseSpotifyUrl = (raw: string): string | null => {
  try {
    const url = new URL(raw.trim())
    const protocol = url.protocol === 'https:' ? 'https:' : url.protocol === 'http:' ? 'http:' : null
    if (!protocol || !VALID_HOSTS.includes(url.hostname)) return null

    const segments = url.pathname.split('/').filter(Boolean)
    if (url.hostname === 'spotify.link') return url.toString()

    const kind = segments[0]
    if (!['track', 'album', 'artist'].includes(kind) || !segments[1]) return null
    return `https://open.spotify.com/${kind}/${encodeURIComponent(segments[1])}`
  } catch {
    return null
  }
}

const inferKind = (pathname: string): TrackKind => {
  if (pathname.includes('/album/')) return 'album'
  if (pathname.includes('/artist/')) return 'ep'
  return 'track'
}

const extractEmbedUrl = (html: string): string | null => {
  const match = html.match(/src="(https:\/\/open\.spotify\.com\/embed\/[^"]+)"/)
  return match ? match[1].replace(/&amp;/g, '&') : null
}

/** Consulta la oEmbed pública de Spotify: sin token, sin backend. */
export const fetchSpotifyPreview = async (rawUrl: string): Promise<SpotifyPreview> => {
  const canonical = parseSpotifyUrl(rawUrl)
  if (!canonical) throw new Error('Ese enlace no parece de Spotify.')

  const cached = memoryCache.get(canonical)
  if (cached) return cached

  const response = await fetch(
    `https://open.spotify.com/oembed?url=${encodeURIComponent(canonical)}`,
    { mode: 'cors' },
  )
  if (!response.ok) throw new Error('No pude leer ese enlace de Spotify.')

  const data = (await response.json()) as OEmbedResponse
  const embedUrl = extractEmbedUrl(data.html)
  if (!embedUrl) throw new Error('Spotify no devolvió un reproductor válido.')

  const parsed = new URL(canonical)
  const preview: SpotifyPreview = {
    id: getTrackId(canonical),
    url: canonical,
    kind: inferKind(parsed.pathname),
    title: (data.title || 'Sin título').trim(),
    artist: '',
    coverUrl: data.thumbnail_url ?? '',
    embedUrl,
  }
  memoryCache.set(canonical, preview)
  return preview
}

export const parseCoverFromSrcset = (srcset: string): string | null => {
  const parts = srcset.split(',').map((part) => part.trim().split(' ')[0])
  return parts.at(-1) ?? null
}
