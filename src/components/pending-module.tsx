import { PageHeader, EmptyState } from "@/components/common";

export function PendingModule({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <PageHeader title={title} description={description} />
      <EmptyState
        title="Módulo pendiente de completar"
        description="La navegación y la base de datos local ya están preparadas; este flujo todavía no está operativo."
      />
    </div>
  );
}
