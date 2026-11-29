import { ShoppingBag } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Classificados",
};

export default function ClassifiedsPage() {
  return (
    <section className="space-y-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
      <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-100 text-teal-700">
        <ShoppingBag className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="text-lg font-bold text-slate-900">
        Classificados Internos
      </h1>
      <p className="text-sm text-slate-600">
        Acesso liberado para moradores aprovados. O mural de venda e doação será
        implementado na próxima etapa.
      </p>
    </section>
  );
}
