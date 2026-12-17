import type { MediaItem } from '../data/catalog'

/** Normaliza acentos, caracteres japoneses/cirílicos transliterables y signos. */
export const fold = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[（\)（）\[\]·・!！?？'’"—\-_,.:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Alias): nombres comunes que no aparecen literalmente en el título. */
const ALIASES: Array<[RegExp, string]> = [
  [/jojo|jojo's|bizarre adventure|bizarre/, 'steel ball run'],
  [/death note|desu noto|dn/, 'death note'],
  [/chainsaw|chainsmoker|neko|gato/, 'chainsmoker cat'],
  [/akame|akame ga kill|assassinate/, 'akame ga kill'],
  [/edgerunner|cyberpunk/, 'cyberpunk edgerunners'],
  [/atk|attack on titan|shingeki/, 'attack on titan'],
  [/bond|007/, 'bond'],
  [/pulpfiction/, 'pulp fiction'],
  [/whiplash/, 'whiplash'],
  [/spirited|totoro|ghibli/, 'totoro'],
]

/** Distancia de Levenshtein acotada para tolerar errores de tecleo. */
export const distance = (a: string, b: string): number => {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    }
    previous = current
  }
  return previous[b.length]
}

/** Términos de búsqueda de un título: original, visible y alias aplicables. */
export const searchTerms = (item: MediaItem): string[] => {
  const base = [
    item.title,
    item.title.replace(/^\[.*?\]\s*/, '').replace(/\s*\(\d{4}\)\s*$/, ''),
  ].map(fold)
  const alias = ALIASES.filter(([pattern]) => base.some((term) => pattern.test(term))).map(
    ([, value]) => fold(value),
  )
  return [...new Set([...base, ...alias])]
}

export interface SearchHit {
  item: MediaItem
  score: number
}

/** Busca por substring, prefijo por palabra o similitud; ordena por relevancia. */
export const searchCatalog = (items: MediaItem[], rawQuery: string): SearchHit[] => {
  const query = fold(rawQuery)
  if (!query) return []

  const hits: SearchHit[] = []
  for (const item of items) {
    let score = -1
    for (const term of searchTerms(item)) {
      if (term === query) score = Math.max(score, 0)
      else if (term.includes(query)) score = Math.max(score, term.indexOf(query) === 0 ? 1 : 2)
      else if (
        term.split(' ').some((word) => word.startsWith(query)) ||
        query.split(' ').some((word) => word.length > 2 && term.includes(word))
      ) {
        score = Math.max(score, 3)
      } else {
        // Solo comparar longitudes parecidas para evitar ruido.
        const tolerance = query.length >= 6 ? 2 : query.length >= 4 ? 1 : 0
        if (Math.abs(term.length - query.length) <= 2 + tolerance) {
          const d = distance(query, term.slice(0, query.length + tolerance))
          if (d <= tolerance) score = Math.max(score, 4 + d)
        }
      }
    }
    if (score >= 0) hits.push({ item, score })
  }
  return hits.sort((a, b) => a.score - b.score || a.item.id - b.item.id)
}
