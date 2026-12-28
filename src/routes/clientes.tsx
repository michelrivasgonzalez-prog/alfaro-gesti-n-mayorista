import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/pending-module";
export const Route = createFileRoute("/clientes")({
  head: () => ({ meta: [
    { title: "Clientes · AlFaro Mayorista" },
    { name: "description", content: "Clientes, clasificación y cuentas por cobrar." },
    { property: "og:title", content: "Clientes · AlFaro Mayorista" },
    { property: "og:description", content: "Historial, saldos y abonos de clientes." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: () => <PendingModule title="Clientes y cuentas por cobrar" description="Fichas, ventas, saldos y abonos de clientes." />,
});
