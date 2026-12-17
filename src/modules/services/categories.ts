import type { ServiceCategory } from "@/generated/prisma/client";

export const SERVICE_CATEGORY_LABELS: Record<ServiceCategory, string> = {
  ALIMENTACAO: "Alimentação",
  AULAS: "Aulas",
  ESTETICA: "Estética",
  LIMPEZA: "Limpeza",
  MANUTENCAO: "Manutenção",
  OUTROS: "Outros",
  PETS: "Pets",
  SAUDE: "Saúde",
  TECNOLOGIA: "Tecnologia",
};

export const SERVICE_CATEGORY_OPTIONS: Array<{
  value: ServiceCategory;
  label: string;
}> = (
  Object.entries(SERVICE_CATEGORY_LABELS) as Array<[ServiceCategory, string]>
)
  .map(([value, label]) => ({ value, label }))
  .sort((a, b) => {
    if (a.value === "OUTROS") return 1;
    if (b.value === "OUTROS") return -1;
    return a.label.localeCompare(b.label, "pt-BR");
  });
