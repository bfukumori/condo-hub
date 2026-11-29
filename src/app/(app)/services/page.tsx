import { Wrench } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Serviços",
};

export default function ServicesPage() {
  return (
    <section className="space-y-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
      <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-100 text-teal-700">
        <Wrench className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="text-lg font-bold text-slate-900">Guia de Serviços</h1>
      <p className="text-sm text-slate-600">
        Acesso liberado para moradores aprovados. O guia de serviços será
        implementado na próxima etapa.
      </p>
    </section>
  );
}
