import { useSyncExternalStore } from "react";
import { AlertTriangle } from "lucide-react";
import { useDialog } from "./use-dialog";
import { getConfirm, settleConfirm, subscribeConfirm } from "./confirm-store";

export function ConfirmHost() {
  const current = useSyncExternalStore(subscribeConfirm, getConfirm, getConfirm);
  const panelRef = useDialog<HTMLDivElement>(Boolean(current), () => settleConfirm(false));

  if (!current) return null;
  const { options } = current;
  const danger = options.tone !== "default";

  return (
    <div
      className="fixed inset-0 z-[90] grid place-items-center bg-black/40 p-4 backdrop-blur-[1px]"
      onClick={() => settleConfirm(false)}
    >
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={options.description ? "confirm-description" : undefined}
        tabIndex={-1}
        className="w-full max-w-sm rounded-xl border border-line bg-card p-5 shadow-2xl outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          {danger && (
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-down/10 text-down">
              <AlertTriangle className="size-4" />
            </span>
          )}
          <div className="min-w-0">
            <h2 id="confirm-title" className="text-[15px] font-semibold text-ink">
              {options.title}
            </h2>
            {options.description && (
              <p id="confirm-description" className="mt-1 text-[13px] leading-relaxed text-muted">
                {options.description}
              </p>
            )}
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => settleConfirm(false)}>
            {options.cancelLabel ?? "Cancelar"}
          </button>
          <button
            type="button"
            className={danger ? "btn btn-danger" : "btn"}
            onClick={() => settleConfirm(true)}
          >
            {options.confirmLabel ?? "Confirmar"}
          </button>
        </div>
      </div>
    </div>
  );
}
