/**
 * Route group for the game. There are no accounts: spend is capped per
 * visitor IP on the server (src/game/server/quota.ts), so nothing is gated here.
 */

import { Outlet } from 'react-router-dom'

export default function GameLayout() {
  return <Outlet />
}
