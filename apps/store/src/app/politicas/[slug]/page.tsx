import { notFound } from "next/navigation";
import Link from "next/link";

const PAGES: Record<string, { title: string; sections: { h: string; p: string }[] }> = {
  envios: {
    title: "Política de Envíos",
    sections: [
      { h: "Cobertura", p: "Despachamos a todas las comunas de Chile mediante Chilexpress, Starken y Correos de Chile." },
      { h: "Plazos de despacho", p: "Una vez confirmado el pago, tu orden se procesa automáticamente en un plazo de 24 horas hábiles. La entrega tarda entre 24 y 72 horas hábiles en Región Metropolitana y 2 a 5 días hábiles en regiones." },
      { h: "Seguimiento", p: "Al despacharse tu paquete recibirás tu código de seguimiento para consultar el estado en vivo en nuestra página de Seguimiento." },
    ],
  },
  garantia: {
    title: "Garantía y Devoluciones",
    sections: [
      { h: "Garantía legal en Chile", p: "Todos los productos nuevos cuentan con garantía legal de 6 meses ante fallas de fabricación conforme a la Ley del Consumidor (N° 19.496)." },
      { h: "Cómo solicitar un cambio o reembolso", p: "Escríbenos por WhatsApp indicando tu código de pedido y una foto o video breve del inconveniente. Coordinamos el cambio o reembolso en menos de 48 horas hábiles." },
      { h: "Derecho a retracto", p: "Puedes solicitar el retracto dentro de los 10 días posteriores a la recepción siempre que el producto esté sin uso y con su empaque original." },
    ],
  },
  privacidad: {
    title: "Política de Privacidad",
    sections: [
      { h: "Datos recopilados", p: "Recopilamos únicamente los datos necesarios para procesar tu compra y coordinar el envío (nombre, teléfono, correo, dirección y comuna)." },
      { h: "Pagos seguros", p: "Los pagos online se procesan directamente en los servidores cifrados de Mercado Pago. Nunca almacenamos números de tarjetas ni claves bancarias." },
      { h: "Uso de datos", p: "Tus datos se comparten exclusivamente con la transportadora encargada de entregar tu pedido y jamás se venden a terceros." },
    ],
  },
};

export default async function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = PAGES[slug];
  if (!doc) notFound();

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Link href="/" className="text-sm font-semibold text-brand hover:underline">← Volver a la tienda</Link>
      <h1 className="mt-4 text-3xl font-extrabold tracking-tight">{doc.title}</h1>
      <div className="mt-8 space-y-6 rounded-3xl border border-line bg-card p-8">
        {doc.sections.map((s) => (
          <section key={s.h} className="space-y-2">
            <h2 className="text-lg font-bold">{s.h}</h2>
            <p className="text-sm leading-relaxed text-muted">{s.p}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
