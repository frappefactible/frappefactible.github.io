import { useMemo, useRef } from 'react'
import { gsap, useGSAP } from '../lib/gsap'
import { getDisplayTitle, getYear } from '../data/catalog'
import type { MediaItem } from '../data/catalog'

interface Props {
  items: MediaItem[]
  visibleIds: Set<number>
  onOpen: (item: MediaItem) => void
  reduced: boolean
}

interface YearGroup {
  year: string
  items: MediaItem[]
}

export function MediaTimeline({ items, visibleIds, onOpen, reduced }: Props) {
  const root = useRef<HTMLDivElement>(null)

  const groups = useMemo(() => {
    const visible = items.filter((item) => visibleIds.has(item.id))
    const map = new Map<string, MediaItem[]>()
    visible.forEach((item) => {
      const year = getYear(item)
      map.set(year, [...(map.get(year) ?? []), item])
    })
    return [...map.entries()]
      .filter(([year]) => /^\d{4}$/.test(year))
      .sort((a, b) => Number(b[0]) - Number(a[0]))
      .map(([year, group]): YearGroup => ({ year, items: group }))
  }, [items, visibleIds])

  useGSAP(
    () => {
      if (reduced) return
      gsap.from('.timeline-stop', {
        opacity: 0,
        x: 60,
        duration: 0.7,
        stagger: 0.08,
        ease: 'expo.out',
        scrollTrigger: {
          trigger: root.current,
          start: 'top 85%',
          once: true,
        },
      })
      gsap.utils.toArray<HTMLElement>('.timeline-rail').forEach((rail) => {
        gsap.from(rail, {
          scaleX: 0,
          transformOrigin: 'left center',
          duration: 1.1,
          ease: 'power2.inOut',
          scrollTrigger: { trigger: rail, start: 'top 90%', once: true },
        })
      })
    },
    { scope: root, dependencies: [groups.length, reduced] },
  )

  return (
    <div ref={root} className="relative overflow-x-hidden border border-white/10 bg-ink py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 px-6">
        <div>
          <div className="mono text-neon">LÍNEA DE TIEMPO</div>
          <div className="display mt-2 text-3xl md:text-5xl">AÑOS DE OBSESIÓN</div>
        </div>
        <div className="mono text-muted">
          {groups.length} AÑOS · {groups.reduce((sum, group) => sum + group.items.length, 0)} TÍTULOS
        </div>
      </div>

      <div className="space-y-14">
        {groups.map((group) => (
          <section key={group.year} className="timeline-stop relative px-6">
            <div className="timeline-rail absolute left-6 right-6 top-6 h-px bg-neon/40" />
            <div className="relative flex items-center gap-4">
              <span className="z-10 grid h-12 w-12 shrink-0 place-items-center border border-neon bg-ink font-display text-lg text-neon">
                {group.year.slice(2)}
              </span>
              <span className="mono text-muted">{group.items.length} TÍTULOS</span>
            </div>

            <div className="mt-5 flex gap-4 overflow-x-auto pb-4">
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpen(item)}
                  title={`Abrir ficha de ${getDisplayTitle(item)}`}
                  className="group w-36 shrink-0 text-left"
                >
                  <div className="relative aspect-[2/3] overflow-hidden border border-white/15 transition-transform duration-300 group-hover:-translate-y-1">
                    <img src={item.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-transparent" />
                  </div>
                  <div className="display mt-2 line-clamp-2 text-sm leading-tight text-bone">
                    {getDisplayTitle(item)}
                  </div>
                  <div className="mono mt-1 text-muted">{item.type}</div>
                </button>
              ))}
            </div>
          </section>
        ))}

        {groups.length === 0 && (
          <p className="mono py-16 text-center text-muted">SIN RESULTADOS EN ESTA SELECCIÓN</p>
        )}
      </div>
    </div>
  )
}
