import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BarChart3, ClipboardList, Settings, Truck, Users, Wallet } from "lucide-react";
import { PageHeader } from "@/components/common";
import { Card, CardContent } from "@/components/ui/card";

export const Route = createFileRoute("/mas")({
  head: () => ({ meta: [{ title: "Más opciones · AlFaro Mayorista" }] }),
  component: MorePage,
});

const options = [
  { title: "Pedidos", description: "Consultar y gestionar pedidos de clientes.", to: "/pedidos", icon: ClipboardList },
  { title: "Clientes", description: "Directorio y condiciones de clientes.", to: "/clientes", icon: Users },
  { title: "Proveedores", description: "Directorio y saldos de proveedores.", to: "/proveedores", icon: Truck },
  { title: "Gastos", description: "Registrar y revisar gastos del negocio.", to: "/gastos", icon: Wallet },
  { title: "Reportes", description: "Consultar resultados y movimientos.", to: "/reportes", icon: BarChart3 },
  { title: "Configuración", description: "Preferencias y ajustes del negocio.", to: "/configuracion", icon: Settings },
] as const;

function MorePage() {
  return (
    <div>
      <PageHeader title="Más opciones" description="Accesos a las demás herramientas de AlFaro Mayorista." />
      <div className="grid gap-3 sm:grid-cols-2">
        {options.map((item) => (
          <Link key={item.to} to={item.to} className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Card className="h-full transition-colors hover:bg-accent/40">
              <CardContent className="flex items-center gap-3 p-4">
                <span className="rounded-lg bg-secondary p-3 text-secondary-foreground"><item.icon className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{item.title}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{item.description}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
