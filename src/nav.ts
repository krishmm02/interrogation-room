/**
 * Navigation Config — one entry per nav item. Routes come from src/pages/.
 */

export interface NavItem {
  path: string
  label: string
  devOnly?: boolean
}

export const nav: NavItem[] = [
  { path: '/play', label: 'Case Board' },
  { path: '/how-it-works', label: 'How it works' },
]
