import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Boxes,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PackagePlus,
  PackageSearch,
  Radio,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  Sun,
  Wallet as WalletIcon,
  X,
} from 'lucide-react'
import { api, getKey, setKey } from './lib'
import { CommandPalette } from './components/command-palette'
import NotFound from './pages/NotFound'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Products = lazy(() => import('./pages/Products'))
const Bundles = lazy(() => import('./pages/Bundles'))
const Orders = lazy(() => import('./pages/Orders'))
const Wallet = lazy(() => import('./pages/Wallet'))
const Recommendations = lazy(() => import('./pages/Recommendations'))
const Events = lazy(() => import('./pages/Events'))
const Settings = lazy(() => import('./pages/Settings'))

function RouteSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-soft" />
      <div className="panel h-28 animate-pulse bg-soft" />
      <div className="panel h-72 animate-pulse bg-soft" />
    </div>
  )
}

function BrandMark() {
  return (
    <span className="inline-flex select-none items-center gap-1.5">
      <svg viewBox="0 0 24 24" fill="none" className="size-5 shrink-0 text-accent" aria-hidden="true">
        <path
          d="M4.5 5.5 12 19l7.5-13.5"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="text-[15px] font-semibold tracking-[-0.04em] text-ink">
        Velkio<span className="text-accent">.</span>
      </span>
    </span>
  )
}

function Login({ onDone }: { onDone: () => void }) {
  const [key, setLocal] = useState('')
  const [error, setError] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setKey(key)
    try {
      await api.admin.session()
      onDone()
    } catch {
      setKey(null)
      setError('Clave inválida o backend sin respuesta. Verifica la clave y que la API esté en línea.')
    }
  }
  return (
    <div className="grid h-full place-items-center bg-page p-4">
      <form onSubmit={submit} className="panel w-full max-w-sm space-y-4 p-6">
        <div className="flex items-center justify-between">
          <BrandMark />
          <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] font-medium text-muted">Admin</span>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="admin-key" className="text-xs font-medium text-ink-2">
            Clave de administrador
          </label>
          <input
            id="admin-key"
            className="input w-full"
            type="password"
            placeholder="••••••••••••"
            value={key}
            onChange={(e) => setLocal(e.target.value)}
            autoFocus
            autoComplete="current-password"
            aria-invalid={Boolean(error)}
            aria-describedby="admin-key-help"
          />
          <p id="admin-key-help" className="text-[11px] leading-relaxed text-muted">
            Se valida contra las claves configuradas en <code>ADMIN_API_KEYS</code> y se guarda solo en este navegador.
          </p>
        </div>

        {error && (
          <p className="rounded-lg bg-down/10 px-3 py-2 text-xs text-down" role="alert">
            {error}
          </p>
        )}

        <button className="btn w-full" disabled={!key.trim()}>
          Entrar al panel
        </button>
      </form>
    </div>
  )
}

const navGroups = [
  {
    label: 'Operación',
    items: [
      { to: '/', label: 'Resumen', icon: LayoutDashboard },
      { to: '/orders', label: 'Pedidos', icon: PackageSearch },
      { to: '/products', label: 'Productos', icon: Boxes },
      { to: '/bundles', label: 'Paquetes', icon: PackagePlus },
    ],
  },
  {
    label: 'Finanzas',
    items: [
      { to: '/wallet', label: 'Cartera', icon: WalletIcon },
      { to: '/recommendations', label: 'Recomendados', icon: Sparkles },
    ],
  },
  {
    label: 'Sistema',
    items: [
      { to: '/events', label: 'Webhooks', icon: Radio },
      { to: '/settings', label: 'Configuración', icon: SettingsIcon },
    ],
  },
]

const nav = navGroups.flatMap((group) => group.items)

function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('velkio-theme')
    if (saved === 'dark' || saved === 'light') return saved
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('velkio-theme', theme)
  }, [theme])
  return { theme, toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) }
}

class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error(error)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="panel mx-auto mt-10 max-w-lg p-6 text-center">
          <span className="mx-auto mb-3 grid size-11 place-items-center rounded-full bg-down/10 text-down">
            <AlertTriangle className="size-5" />
          </span>
          <h1 className="text-[16px] font-semibold text-ink">No pudimos mostrar esta sección</h1>
          <p className="mt-1 text-[13px] text-muted">
            Ocurrió un error inesperado en el panel. Puedes reintentar sin recargar la página.
          </p>
          <button className="btn mx-auto mt-4" onClick={() => this.setState({ error: null })}>
            <RefreshCw className="size-3.5" /> Reintentar
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

export default function App() {
  const qc = useQueryClient()
  const { theme, toggle } = useTheme()
  const [authed, setAuthed] = useState(Boolean(getKey()))
  const [mobileMenu, setMobileMenu] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const session = useQuery({ queryKey: ['session'], queryFn: api.admin.session, enabled: authed, retry: false })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((value) => !value)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  if (!authed || session.isError) {
    return <Login onDone={() => { setAuthed(true); qc.invalidateQueries() }} />
  }

  return (
    <div className="flex h-full flex-col bg-page md:flex-row">
      {/* Barra móvil */}
      <header className="flex items-center justify-between border-b border-line bg-side px-4 py-3 md:hidden">
        <BrandMark />
        <div className="flex items-center gap-2">
          <button className="btn btn-ghost !p-2" onClick={() => setCommandOpen(true)} aria-label="Buscar en el panel">
            <Search className="size-4" strokeWidth={1.4} />
          </button>
          <button className="btn btn-ghost !p-2" onClick={toggle} aria-label="Cambiar tema">
            {theme === 'dark' ? <Sun className="size-4" strokeWidth={1.4} /> : <Moon className="size-4" strokeWidth={1.4} />}
          </button>
          <button
            className="btn btn-ghost !p-2"
            onClick={() => setMobileMenu((v) => !v)}
            aria-label={mobileMenu ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileMenu}
          >
            {mobileMenu ? <X className="size-4" strokeWidth={1.4} /> : <Menu className="size-4" strokeWidth={1.4} />}
          </button>
        </div>
      </header>

      {/* Menú móvil en grilla */}
      {mobileMenu && (
        <div className="grid grid-cols-3 gap-2 border-b border-line bg-side p-3 md:hidden">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setMobileMenu(false)}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1.5 rounded-lg p-2.5 text-xs font-medium ${
                  isActive ? 'bg-accent/10 text-accent' : 'text-ink-2 hover:bg-soft'
                }`
              }
            >
              <Icon className="size-4" strokeWidth={1.35} />
              {label}
            </NavLink>
          ))}
        </div>
      )}

      {/* Sidebar escritorio */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-line bg-side px-3 py-4 md:flex">
        <div className="mb-5 flex items-center justify-between px-2">
          <BrandMark />
          <span
            title="Panel conectado en vivo a MariaDB"
            className="inline-flex items-center gap-1.5 rounded-full bg-card px-2 py-0.5 text-[11px] font-medium text-ink-2 ring-1 ring-line"
          >
            <span className="size-1.5 rounded-full bg-live live-dot" />
            En vivo
          </span>
        </div>

        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="mb-4 flex w-full items-center gap-2 rounded-lg border border-line bg-card px-2.5 py-2 text-xs text-muted transition hover:border-line-strong hover:text-ink"
        >
          <Search className="size-3.5" strokeWidth={1.5} />
          Buscar…
          <kbd className="ml-auto rounded border border-line px-1 py-0.5 text-[10px]">⌘K</kbd>
        </button>

        <nav className="space-y-4">
          {navGroups.map((group) => (
            <div key={group.label}>
              <p className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted/80">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition ${
                        isActive
                          ? 'bg-accent/[0.08] text-accent ring-1 ring-accent/20'
                          : 'text-ink-2 hover:bg-soft/80 hover:text-ink'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon className="size-4 shrink-0" strokeWidth={isActive ? 1.5 : 1.15} />
                        {label}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-auto space-y-1 border-t border-line pt-3">
          <button
            onClick={toggle}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-ink-2 hover:bg-soft/80 hover:text-ink cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="size-4" strokeWidth={1.2} /> : <Moon className="size-4" strokeWidth={1.2} />}
            {theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}
          </button>
          <button
            onClick={() => { setKey(null); setAuthed(false) }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-muted hover:bg-soft/80 hover:text-ink cursor-pointer"
          >
            <LogOut className="size-4" strokeWidth={1.2} />
            Salir
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto px-4 py-5 md:px-8 md:py-6">
        <AppErrorBoundary>
          <Suspense fallback={<RouteSkeleton />}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/products" element={<Products />} />
              <Route path="/bundles" element={<Bundles />} />
              <Route path="/orders" element={<Orders />} />
              <Route path="/wallet" element={<Wallet />} />
              <Route path="/recommendations" element={<Recommendations />} />
              <Route path="/events" element={<Events />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </AppErrorBoundary>
      </main>

      {commandOpen && <CommandPalette onClose={() => setCommandOpen(false)} />}
    </div>
  )
}
