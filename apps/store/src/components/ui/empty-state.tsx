import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
  className = "",
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`rounded-panel border border-dashed border-line bg-card/60 text-center ${
        compact ? "px-5 py-8" : "px-6 py-14"
      } ${className}`}
    >
      {Icon && (
        <span className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand">
          <Icon className="size-5" />
        </span>
      )}
      <p className="text-base font-semibold text-ink">{title}</p>
      {description && <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}
