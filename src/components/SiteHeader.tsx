interface Props {
  total: number
  favorites: number
  seen: number
  tracks: number
}

export function SiteHeader({ total, favorites, seen, tracks }: Props) {
  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-ink/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-4 px-5 md:px-10">
        <a href="#top" className="group flex items-center" title="Ir al inicio">
          <img
            src="/logos/factible_script.png"
            alt="FACTIBLE"
            className="h-9 w-auto object-contain transition-transform duration-300 group-hover:-translate-y-0.5 [filter:brightness(1.6)_saturate(1.1)]"
          />
        </a>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Navegación principal">
          <a href="#cartelera" className="mono text-muted transition-colors hover:text-neon">Cartelera</a>
          <a href="#plan" className="mono text-muted transition-colors hover:text-neon">Mi plan</a>
          <a href="#soundtrack" className="mono text-muted transition-colors hover:text-neon">Soundtrack</a>
          <a href="#stats" className="mono text-muted transition-colors hover:text-neon">Stats</a>
        </nav>

        <div className="flex items-center gap-4 mono text-muted">
          <span className="hidden sm:inline"><b className="text-bone">{total}</b> TÍTULOS</span>
          <span className="hidden sm:inline"><b className="text-bone">{seen}</b> VISTOS</span>
          <span className="hidden lg:inline"><b className="text-bone">{tracks}</b> TRACKS</span>
          <span className="text-neon">♥ {favorites}</span>
          <span className="hidden w-16 sm:block" title={`${seen} de ${total} vistos`}>
            <span className="block h-1 w-full bg-white/10">
              <span
                className="block h-full bg-neon transition-all duration-700"
                style={{ width: `${total ? (seen / total) * 100 : 0}%` }}
              />
            </span>
          </span>
        </div>
      </div>
    </header>
  )
}
