import { Checkout } from "@/components/checkout";

export const metadata = {
  title: "Finalizar pedido",
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-extrabold tracking-tight">Finalizar pedido</h1>
      <Checkout />
    </div>
  );
}
