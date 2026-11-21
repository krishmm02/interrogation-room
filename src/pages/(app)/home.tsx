/** /home predates the game; send anyone landing here to the case board. */
import { Navigate } from 'react-router-dom'

export default function HomePage() {
  return <Navigate to="/play" replace />
}
