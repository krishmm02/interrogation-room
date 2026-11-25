/**
 * App chrome for the game routes. `(app)` is a Generouted route group: the
 * parentheses keep it out of the URL, so (app)/(protected)/play.tsx is /play.
 * Top-level pages (index, how-it-works) present their own layout.
 */

import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import Navigation from '../../components/Navigation'
import { APP_NAME } from '../../constants'

export default function AppLayout() {
  return (
    <>
      {/* The prerendered landing owns the document <title> and React drops it
          when <Seo> unmounts, so every route without <Seo> sets its own. */}
      <title>{APP_NAME}</title>
      <div className="flex h-screen flex-col bg-background overflow-hidden">
        <Navigation />
        <main className="flex-1 overflow-y-auto min-h-0">
          <Suspense fallback={<div className="flex items-center justify-center h-full text-muted-foreground">Loading...</div>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </>
  )
}
