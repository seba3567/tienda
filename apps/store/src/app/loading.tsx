export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl animate-pulse px-4 py-10" aria-busy="true" aria-label="Cargando contenido">
      <div className="h-4 w-24 rounded bg-line" />
      <div className="mt-4 h-9 w-64 rounded-lg bg-line" />
      <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="aspect-[3/4] rounded-card bg-line" />
        ))}
      </div>
    </div>
  );
}
