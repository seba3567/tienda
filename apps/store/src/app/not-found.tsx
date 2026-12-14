import Link from "next/link";
import { Compass, Home, PackageSearch } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20">
      <EmptyState
        icon={Compass}
        title="No encontramos esta página"
        description="Puede que el enlace esté mal escrito o que el producto ya no esté disponible."
        action={
          <>
            <Link href="/" className="btn btn-primary">
              <Home className="size-4" /> Ir al inicio
            </Link>
            <Link href="/products" className="btn btn-ghost">
              <PackageSearch className="size-4" /> Ver catálogo
            </Link>
          </>
        }
      />
    </div>
  );
}
