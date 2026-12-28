import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/pending-module";
export const Route = createFileRoute("/proveedores")({
  head: () => ({ meta: [
    { title: "Proveedores · AlFaro Mayorista" },
    { name: "description", content: "Fichas, entregas, deudas y pagos a proveedores." },
    { property: "og:title", content: "Proveedores · AlFaro Mayorista" },
    { property: "og:description", content: "Cuentas por pagar y pagos a proveedores." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: () => <PendingModule title="Proveedores" description="Fichas, entregas, deuda por entrega y abonos." />,
});
