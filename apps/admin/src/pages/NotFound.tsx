import { Link } from 'react-router-dom'
import { Home, SearchX } from 'lucide-react'
import { EmptyState } from '../components/empty-state'

export default function NotFound() {
  return (
    <div className="mx-auto mt-10 max-w-xl">
      <EmptyState
        icon={SearchX}
        title="No encontramos esta página"
        description="La ruta no existe o cambió de nombre. Vuelve al resumen para continuar."
        action={
          <Link to="/" className="btn">
            <Home className="size-3.5" /> Volver al resumen
          </Link>
        }
      />
    </div>
  )
}
