import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="site-container flex h-20 items-center justify-between gap-6">
        <Link className="brand-link" href="/" aria-label="Image Background Remover home">
          <span className="brand-mark" aria-hidden="true">
            <span />
          </span>
          <span>Image Background Remover</span>
        </Link>
        <nav aria-label="Primary navigation">
          <ul className="flex items-center gap-5 text-sm font-semibold text-[var(--ink-soft)] sm:gap-7">
            <li>
              <Link className="nav-link" href="/#how-it-works">
                How it works
              </Link>
            </li>
            <li>
              <Link className="nav-link" href="/privacy">
                Privacy
              </Link>
            </li>
            <li>
              <Link className="nav-link" href="/terms">
                Terms
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--line)] bg-white/55 py-8">
      <div className="site-container flex flex-col gap-5 text-sm text-[var(--ink-soft)] sm:flex-row sm:items-center sm:justify-between">
        <p>© 2026 Image Background Remover. Product name is provisional.</p>
        <nav aria-label="Footer navigation">
          <ul className="flex flex-wrap gap-x-6 gap-y-2 font-semibold">
            <li>
              <Link className="nav-link" href="/privacy">
                Privacy
              </Link>
            </li>
            <li>
              <Link className="nav-link" href="/terms">
                Terms
              </Link>
            </li>
            <li>
              <Link className="nav-link" href="/privacy#contact">
                Contact
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}

