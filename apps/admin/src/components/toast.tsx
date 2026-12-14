import { useSyncExternalStore } from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import {
  dismissToast,
  getServerToasts,
  getToasts,
  subscribeToasts,
  type ToastTone,
} from "./toast-store";

const icons = {
  success: CheckCircle2,
  error: AlertTriangle,
  info: Info,
};

const tones = {
  success: "border-money/30 bg-card text-ink",
  error: "border-down/30 bg-card text-ink",
  info: "border-accent/30 bg-card text-ink",
};

const iconTones: Record<ToastTone, string> = {
  success: "text-money",
  error: "text-down",
  info: "text-accent",
};

export function Toaster() {
  const list = useSyncExternalStore(subscribeToasts, getToasts, getServerToasts);
  if (list.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-full max-w-sm flex-col gap-2"
      aria-live="polite"
      aria-atomic="false"
    >
      {list.map((item) => {
        const Icon = icons[item.tone];
        return (
          <div
            key={item.id}
            role={item.tone === "error" ? "alert" : "status"}
            className={`toast-in pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[13px] shadow-float ${tones[item.tone]}`}
          >
            <Icon className={`mt-0.5 size-4 shrink-0 ${iconTones[item.tone]}`} strokeWidth={1.6} />
            <p className="flex-1 leading-snug">{item.message}</p>
            <button
              type="button"
              aria-label="Cerrar notificación"
              onClick={() => dismissToast(item.id)}
              className="rounded-md p-0.5 text-muted hover:bg-soft hover:text-ink"
            >
              <X className="size-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
