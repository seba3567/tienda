import { Suspense } from "react";
import { Tracker } from "@/components/tracker";

export const metadata = {
  title: "Seguimiento de pedido",
  robots: { index: false, follow: false },
};

export default function TrackingPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-extrabold tracking-tight">Seguimiento de pedido</h1>
      <Suspense>
        <Tracker />
      </Suspense>
    </div>
  );
}
