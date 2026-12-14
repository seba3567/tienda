export function BrandLogo({
  name = "Velkio",
  light = false,
  size = "md",
}: {
  name?: string;
  light?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const mark = size === "lg" ? "size-7" : size === "sm" ? "size-5" : "size-6";
  const text = size === "lg" ? "text-2xl" : size === "sm" ? "text-base" : "text-xl";

  return (
    <span className="inline-flex select-none items-center gap-1.5">
      <svg viewBox="0 0 24 24" fill="none" className={`${mark} shrink-0 ${light ? "text-white" : "text-brand"}`} aria-hidden="true">
        <path
          d="M4.5 5.5 12 19l7.5-13.5"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className={`${text} font-semibold tracking-[-0.045em] ${light ? "text-white" : "text-ink"}`}>
        {name}
        <span className="text-accent">.</span>
      </span>
    </span>
  );
}
