import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  Boxes,
  CornerDownLeft,
  ExternalLink,
  LayoutDashboard,
  PackagePlus,
  PackageSearch,
  Radio,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Wallet,
} from "lucide-react";
import { api } from "../lib";
import { useDialog } from "./use-dialog";
import { toast } from "./toast-store";

interface Command {
  label: string;
  hint: string;
  group: string;
  icon: typeof Boxes;
  run: () => void | Promise<void>;
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const panelRef = useDialog<HTMLDivElement>(true, onClose);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const commands = useMemo<Command[]>(() => {
    const go = (path: string) => () => {
      navigate(path);
      onClose();
    };
    return [
      { label: "Resumen", hint: "Ventas, margen y actividad reciente", group: "Ir a", icon: LayoutDashboard, run: go("/") },
      { label: "Pedidos", hint: "Pagos, despachos y guías", group: "Ir a", icon: PackageSearch, run: go("/orders") },
      { label: "Productos", hint: "Catálogo, precios y visibilidad", group: "Ir a", icon: Boxes, run: go("/products") },
      { label: "Paquetes y combos", hint: "Ofertas agrupadas", group: "Ir a", icon: PackagePlus, run: go("/bundles") },
      { label: "Cartera Dropi", hint: "Saldo y conciliación", group: "Ir a", icon: Wallet, run: go("/wallet") },
      { label: "Recomendados", hint: "Ranking por margen real", group: "Ir a", icon: Sparkles, run: go("/recommendations") },
      { label: "Webhooks", hint: "Eventos recibidos desde Dropi", group: "Ir a", icon: Radio, run: go("/events") },
      { label: "Configuración", hint: "Tienda, campañas y alertas", group: "Ir a", icon: Settings, run: go("/settings") },
      {
        label: "Sincronizar catálogo",
        hint: "Traer productos actualizados desde Dropi",
        group: "Acciones",
        icon: RefreshCw,
        run: async () => {
          try {
            const result = await api.admin.syncCatalog();
            toast.success(`Sincronizados ${result.synced} productos desde Dropi.`);
            qc.invalidateQueries();
            onClose();
          } catch {
            // El error global de mutaciones no aplica aquí; se informa explícitamente.
            toast.error("No se pudo sincronizar el catálogo.");
          }
        },
      },
      {
        label: "Abrir tienda pública",
        hint: "Ver la tienda en una pestaña nueva",
        group: "Acciones",
        icon: ExternalLink,
        run: () => {
          window.open(import.meta.env.VITE_STORE_URL ?? "http://localhost:38420", "_blank", "noreferrer");
          onClose();
        },
      },
    ];
  }, [navigate, onClose, qc]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return commands;
    return commands.filter((command) =>
      `${command.label} ${command.hint} ${command.group}`.toLowerCase().includes(term),
    );
  }, [commands, query]);

  const activeCommand = filtered[active];

  return (
    <div
      className="fixed inset-0 z-[80] flex justify-center bg-black/40 p-4 pt-[12vh] backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Buscar en el panel"
        tabIndex={-1}
        className="h-fit w-full max-w-lg overflow-hidden rounded-xl border border-line bg-card shadow-2xl outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
          <Search className="size-4 shrink-0 text-muted" />
          <input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                onClose();
              } else if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive((index) => (filtered.length ? (index + 1) % filtered.length : 0));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((index) => (filtered.length ? (index <= 0 ? filtered.length - 1 : index - 1) : 0));
              } else if (event.key === "Enter" && activeCommand) {
                event.preventDefault();
                void activeCommand.run();
              }
            }}
            placeholder="Buscar páginas o acciones…"
            aria-label="Buscar páginas o acciones"
            aria-controls="command-list"
            aria-activedescendant={activeCommand ? `command-${active}` : undefined}
            className="w-full bg-transparent text-sm text-ink outline-none focus-visible:outline-none placeholder:text-muted"
          />
          <kbd className="rounded border border-line px-1.5 py-0.5 text-[10px] text-muted">Esc</kbd>
        </div>

        <div id="command-list" className="max-h-80 overflow-y-auto p-2" role="listbox">
          {filtered.length === 0 && <p className="px-3 py-8 text-center text-xs text-muted">Sin resultados.</p>}
          {filtered.map((command, index) => {
            const Icon = command.icon;
            const isActive = index === active;
            const showGroup = index === 0 || filtered[index - 1].group !== command.group;
            return (
              <div key={`${command.group}-${command.label}`}>
                {showGroup && (
                  <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted">
                    {command.group}
                  </p>
                )}
                <button
                  id={`command-${index}`}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => void command.run()}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left ${
                    isActive ? "bg-accent/10 text-accent" : "text-ink-2 hover:bg-soft"
                  }`}
                >
                  <Icon className="size-4 shrink-0" strokeWidth={1.4} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium">{command.label}</span>
                    <span className="block truncate text-[11px] text-muted">{command.hint}</span>
                  </span>
                  {isActive && <CornerDownLeft className="size-3.5 shrink-0 text-muted" />}
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-line px-4 py-2 text-[10px] text-muted">
          <span>↑ ↓ para navegar · Enter para abrir</span>
          <span>Ctrl / ⌘ + K</span>
        </div>
      </div>
    </div>
  );
}
