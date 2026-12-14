import { humanizeStatus, statusColor } from "../lib";

export function StatusBadge({ status, className = "" }: { status?: string | null; className?: string }) {
  if (!status) return <span className="text-muted">—</span>;
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${statusColor(status)} ${className}`}
      title={status}
    >
      {humanizeStatus(status)}
    </span>
  );
}
