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

const memoryCache = new Map<string, SpotifyPreview>()
const LINK_RE = /(https?:\/\/[^\s"'<>]+|open\.spotify\.com\/[^\s"'<>]+|spotify\.link\/[^\s"'<>]+)/i
const VALID_KINDS = ['track', 'album', 'artist', 'episode', 'show']

/**
 * Acepta enlaces de Spotify tal como los copia la app:
 * mayúsculas, prefijos de idioma (/intl-es/), /embed/, short links y
 * texto alrededor del enlace ("Escucha esto: https://…").
 */
export const parseSpotifyUrl = (raw: string): string | null => {
  if (!raw?.trim()) return null
  const candidate = raw.trim().match(LINK_RE)?.[1] ?? raw.trim()

  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`)
  } catch {
    return null
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  if (host === 'spotify.link') {
    return `https://spotify.link${url.pathname}${url.search}`
  }
  if (host !== 'open.spotify.com') return null

  let segments: string[]
  try {
    segments = url.pathname.split('/').filter(Boolean).map((part) => decodeURIComponent(part))
  } catch {
    return null
  }

  // Spotify localiza sus enlaces: /intl-es/track/..., /intl-ja/album/...
  while (segments[0] && /^intl(?:-[a-z0-9]+)?$/i.test(segments[0])) segments = segments.slice(1)

  const first = (segments[0] ?? '').toLowerCase()
  const isEmbed = first === 'embed'
  const kind = (isEmbed ? segments[1] ?? '' : first).toLowerCase()
  const id = segments[isEmbed ? 2 : 1]

  if (!VALID_KINDS.includes(kind) || !id) return null
  return `https://open.spotify.com/${kind}/${encodeURIComponent(id)}`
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
  const parsed = parseSpotifyUrl(rawUrl)
  if (!parsed) throw new Error('Ese enlace no parece de Spotify.')

  if (parsed.includes('spotify.link')) {
    throw new Error('Los enlaces cortos spotify.link no se pueden leer desde el navegador. Usa el enlace completo open.spotify.com.')
  }
  const canonical = parsed

  const cached = memoryCache.get(canonical)
  if (cached) return cached

  const canonicalUrl = new URL(canonical)
  if (canonicalUrl.hostname === 'open.spotify.com') {
    const id = canonicalUrl.pathname.split('/').filter(Boolean).pop() ?? ''
    if (!/^[A-Za-z0-9]{20,24}$/.test(id)) {
      throw new Error('Ese ID de Spotify no es válido. Copia el enlace completo desde la app.')
    }
  }

  let response: Response
  try {
    response = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(canonical)}`,
      { mode: 'cors' },
    )
  } catch {
    throw new Error('No pude conectar con Spotify. Revisa tu conexión e inténtalo de nuevo.')
  }
  if (!response.ok) throw new Error('No pude leer ese enlace de Spotify.')

  const data = (await response.json()) as OEmbedResponse
  const embedUrl = extractEmbedUrl(data.html)
  if (!embedUrl) throw new Error('Spotify no devolvió un reproductor válido.')

  const canonicalParsed = new URL(canonical)
  const preview: SpotifyPreview = {
    id: getTrackId(canonical),
    url: canonical,
    kind: inferKind(canonicalParsed.pathname),
    title: (data.title || 'Sin título').trim(),
    artist: '',
    coverUrl: data.thumbnail_url ?? '',
    embedUrl,
  }
  memoryCache.set(canonical, preview)
  return preview
}

