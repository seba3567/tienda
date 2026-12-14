const items = [
  "Pago online seguro",
  "Envío a todo Chile",
  "Despacho automático",
  "Deporte",
  "Autos",
  "Menaje",
  "Tecnología",
  "Chilexpress, Starken y Correos de Chile",
];

export function Marquee() {
  const row = [...items, ...items];
  return (
    <div className="overflow-hidden border-y border-line bg-brand py-3 text-white" aria-hidden="true">
      <div className="marquee flex w-max gap-10 whitespace-nowrap text-sm font-semibold uppercase tracking-widest">
        {row.map((t, i) => (
          <span key={i} className="flex items-center gap-10">
            {t} <span className="text-white/50">✦</span>
          </span>
        ))}
      </div>
    </div>
  );
}
