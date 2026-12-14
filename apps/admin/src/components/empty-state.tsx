import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`rounded-xl border border-dashed border-line-strong bg-soft/40 text-center ${compact ? "px-5 py-8" : "px-6 py-12"}`}>
      {Icon && (
        <span className="mx-auto mb-3 grid size-10 place-items-center rounded-full bg-card text-muted ring-1 ring-line">
          <Icon className="size-4" strokeWidth={1.5} />
        </span>
      )}
      <p className="text-[13px] font-semibold text-ink">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}
