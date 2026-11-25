/** Top nav: nav.ts-driven links, collapsing into a menu on small screens. */

import { useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { APP_NAME } from '../constants'
import { nav } from '../nav'
import { cn } from '../lib/utils'

export default function Navigation() {
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Close the mobile menu when navigating
  useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

  const visibleNav = nav.filter((item) => !item.devOnly || import.meta.env.DEV)

  const navLink = (item: (typeof nav)[number]) => {
    const active = location.pathname.startsWith(item.path)
    return (
      <Link
        key={item.path}
        to={item.path}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'px-3 py-1.5 text-sm',
          active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
        )}
      >
        {item.label}
      </Link>
    )
  }

  return (
    <nav data-testid="app-navigation" className="border-b border-border bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-12 max-w-7xl items-center gap-4 px-4">
        <Link to="/" className="font-display text-xl tracking-[0.12em] text-primary flicker">
          {APP_NAME}
        </Link>

        <div className="hidden items-center md:flex">{visibleNav.map(navLink)}</div>

        <div className="flex-1" />

        <button
          className="inline-flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-foreground md:hidden"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label="Toggle menu"
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? <X className="h-4 w-4" aria-hidden /> : <Menu className="h-4 w-4" aria-hidden />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="flex flex-col border-t border-border px-2 py-2 md:hidden">
          {visibleNav.map(navLink)}
        </div>
      )}
    </nav>
  )
}
