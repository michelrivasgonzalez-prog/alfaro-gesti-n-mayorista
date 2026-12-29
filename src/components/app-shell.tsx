import { Link, useRouterState } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  ChevronRight,
  ClipboardList,
  Coins,
  FileDown,
  LayoutDashboard,
  Menu,
  PackagePlus,
  Plus,
  Search,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  WalletCards,
  Warehouse,
  X,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { LoadingScreen } from "@/components/common";
import { useBusiness } from "@/lib/store";
import { cn } from "@/lib/utils";

type AppPath =
  | "/"
  | "/mas"
  | "/inventario"
  | "/entradas"
  | "/ventas"
  | "/pedidos"
  | "/proveedores"
  | "/clientes"
  | "/caja"
  | "/gastos"
  | "/reportes"
  | "/configuracion";

const groups: Array<{
  label: string;
  items: Array<{ title: string; url: AppPath; icon: typeof LayoutDashboard }>;
}> = [
  {
    label: "Operación",
    items: [
      { title: "Panel", url: "/", icon: LayoutDashboard },
      { title: "Ventas", url: "/ventas", icon: ShoppingCart },
      { title: "Entradas", url: "/entradas", icon: PackagePlus },
      { title: "Pedidos", url: "/pedidos", icon: ClipboardList },
    ],
  },
  {
    label: "Control",
    items: [
      { title: "Inventario", url: "/inventario", icon: Boxes },
      { title: "Tesorería", url: "/caja", icon: WalletCards },
      { title: "Gastos", url: "/gastos", icon: FileDown },
      { title: "Reportes", url: "/reportes", icon: BarChart3 },
    ],
  },
  {
    label: "Contactos",
    items: [
      { title: "Clientes", url: "/clientes", icon: Users },
      { title: "Proveedores", url: "/proveedores", icon: Truck },
    ],
  },
];

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-3 rounded-md px-2 py-1">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground">
        <Warehouse className="h-5 w-5" />
      </span>
      <span className="min-w-0 group-data-[collapsible=icon]:hidden">
        <span className="block truncate text-sm font-bold tracking-tight">AlFaro</span>
        <span className="block truncate text-xs text-sidebar-foreground/70">Mayorista</span>
      </span>
    </Link>
  );
}

function AppSidebar() {
  const pathname = useRouterState({ select: (router) => router.location.pathname });
  const { setOpenMobile } = useSidebar();
  return (
    <Sidebar collapsible="icon" className="border-sidebar-border">
      <SidebarHeader className="border-b border-sidebar-border px-3 py-4">
        <Brand />
      </SidebarHeader>
      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="text-sidebar-foreground/60">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const active = item.url === "/" ? pathname === "/" : pathname.startsWith(item.url);
                  return (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.title}
                        className="data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-primary"
                      >
                        <Link to={item.url} onClick={() => setOpenMobile(false)}>
                          <item.icon />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-foreground/60">Sistema</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={pathname === "/configuracion"}
                  tooltip="Configuración"
                  className="data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-primary"
                >
                  <Link to="/configuracion" onClick={() => setOpenMobile(false)}>
                    <Settings />
                    <span>Configuración</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border p-3">
        <div className="flex items-center gap-2 text-xs text-sidebar-foreground/70 group-data-[collapsible=icon]:hidden">
          <Coins className="h-4 w-4" />
          <span>CUP y USD por separado</span>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

interface SearchResult {
  title: string;
  subtitle: string;
  to: AppPath;
}

function GlobalSearch() {
  const { state } = useBusiness();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return [] as SearchResult[];
    const productResults = state.products
      .filter((product) => `${product.name} ${product.category}`.toLowerCase().includes(normalized))
      .slice(0, 5)
      .map((product) => ({
        title: product.name,
        subtitle: `Producto · ${product.stockPresentations} ${product.presentation}(s)`,
        to: "/inventario" as const,
      }));
    const clientResults = state.clients
      .filter((client) => client.name.toLowerCase().includes(normalized))
      .slice(0, 3)
      .map((client) => ({
        title: client.name,
        subtitle: `Cliente · ${client.type}`,
        to: "/clientes" as const,
      }));
    const supplierResults = state.suppliers
      .filter((supplier) => supplier.name.toLowerCase().includes(normalized))
      .slice(0, 3)
      .map((supplier) => ({
        title: supplier.name,
        subtitle: "Proveedor",
        to: "/proveedores" as const,
      }));
    const orderResults = state.orders
      .filter((order) => `${order.clientName} ${order.id}`.toLowerCase().includes(normalized))
      .slice(0, 3)
      .map((order) => ({
        title: order.clientName,
        subtitle: `Pedido · ${order.status}`,
        to: "/pedidos" as const,
      }));
    return [...productResults, ...clientResults, ...supplierResults, ...orderResults].slice(0, 8);
  }, [query, state]);

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="h-9 min-w-0 justify-start gap-2 bg-card text-muted-foreground sm:w-64"
        onClick={() => setOpen(true)}
      >
        <Search className="h-4 w-4 shrink-0" />
        <span className="hidden sm:inline">Buscar productos, clientes…</span>
        <span className="sm:hidden">Buscar</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-4 translate-y-0 gap-0 overflow-hidden p-0 sm:top-[10%] sm:max-w-xl">
          <DialogHeader className="border-b p-4 pr-12">
            <DialogTitle className="flex items-center gap-2 text-base">
              <Search className="h-4 w-4" /> Buscador global
            </DialogTitle>
            <DialogDescription className="sr-only">
              Busca productos, clientes, proveedores y pedidos.
            </DialogDescription>
            <Input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Escribe para buscar…"
              className="mt-2"
            />
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto p-2">
            {!query ? (
              <p className="p-6 text-center text-sm text-muted-foreground">
                Busca por nombre, categoría o número de pedido.
              </p>
            ) : results.length ? (
              results.map((result, index) => (
                <Link
                  key={`${result.to}-${result.title}-${index}`}
                  to={result.to}
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between rounded-md px-3 py-3 hover:bg-accent"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{result.title}</span>
                    <span className="block text-xs text-muted-foreground">{result.subtitle}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </Link>
              ))
            ) : (
              <p className="p-6 text-center text-sm text-muted-foreground">Sin resultados.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function DemoNotice() {
  const { state, actions } = useBusiness();
  if (state.mode !== "demo") return null;
  return (
    <div className="border-b bg-warning px-4 py-2 text-warning-foreground">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-2 text-xs sm:flex-row sm:items-center sm:justify-between">
        <p>
          <strong>Datos de demostración.</strong> Son ficticios y están separados de tus datos reales.
        </p>
        <Button
          size="xs"
          variant="outline"
          className="w-fit border-warning-foreground/30 bg-transparent text-warning-foreground hover:bg-warning-foreground/10"
          onClick={() => {
            if (window.confirm("Se eliminarán los datos demo de este dispositivo. ¿Empezar vacío?")) {
              actions.startReal();
              toast.success("Listo: ahora trabajas con datos reales y un estado vacío.");
            }
          }}
        >
          Empezar con datos reales
        </Button>
      </div>
    </div>
  );
}

function QuickActions() {
  return (
    <div className="hidden items-center gap-2 lg:flex">
      <Button asChild size="sm" variant="outline" className="bg-card">
        <Link to="/entradas" search={{ nueva: true }}>
          <PackagePlus /> Nueva entrada
        </Link>
      </Button>
      <Button asChild size="sm" className="bg-primary">
        <Link to="/ventas" search={{ nueva: true }}>
          <Plus /> Nueva venta
        </Link>
      </Button>
      <Button asChild size="sm" variant="secondary">
        <Link to="/pedidos" search={{ nuevo: true }}>
          <ClipboardList /> Nuevo pedido
        </Link>
      </Button>
    </div>
  );
}

function MobileNavigation() {
  const pathname = useRouterState({ select: (router) => router.location.pathname });
  const items: Array<{ title: string; url: AppPath; icon: typeof LayoutDashboard }> = [
    { title: "Panel", url: "/", icon: LayoutDashboard },
    { title: "Vender", url: "/ventas", icon: ShoppingCart },
    { title: "Entradas", url: "/entradas", icon: PackagePlus },
    { title: "Inventario", url: "/inventario", icon: Boxes },
    { title: "Tesorería", url: "/caja", icon: WalletCards },
    { title: "Más", url: "/mas", icon: Menu },
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="grid grid-cols-6">
        {items.map((item) => {
          const active = item.url === "/" ? pathname === "/" : pathname.startsWith(item.url);
          return (
            <Link
              key={item.url}
              to={item.url}
              className={cn(
                "flex flex-col items-center gap-1 py-2 text-[11px] text-muted-foreground",
                active && "text-primary",
              )}
            >
              <item.icon className="h-5 w-5" />
              <span>{item.title}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { hydrated } = useBusiness();
  if (!hydrated) return <LoadingScreen />;
  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
            <div className="flex h-16 items-center gap-2 px-3 sm:px-4">
              <SidebarTrigger className="shrink-0" />
              <div className="min-w-0 flex-1">
                <GlobalSearch />
              </div>
              <QuickActions />
            </div>
          </header>
          <DemoNotice />
          <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 pb-24 sm:p-6 sm:pb-24 md:pb-8">
            {children}
          </main>
        </div>
      </div>
      <MobileNavigation />
      <Toaster richColors position="top-center" />
    </SidebarProvider>
  );
}
