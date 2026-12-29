import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type FormEvent } from "react";
import { Search, Plus, Truck } from "lucide-react";
import { useBusiness } from "@/lib/store";
import { getSupplierBalance } from "@/lib/business";
import { PageHeader, StatCard, EmptyState, TableShell } from "@/components/common";

export const Route = createFileRoute("/proveedores")({
  head: () => ({ meta: [
    { title: "Proveedores · AlFaro Mayorista" },
    { name: "description", content: "Fichas, entregas, deudas y pagos a proveedores." },
  ] }),
  component: SuppliersPage,
});

function money(value: number, currency: "CUP" | "USD") {
  return new Intl.NumberFormat("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value) + " " + currency;
}

function SuppliersPage() {
  const { state, actions } = useBusiness();
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [showForm, setShowForm] = useState(false);

  const suppliers = useMemo(() => state.suppliers
    .filter((supplier) => [supplier.name, supplier.phone, supplier.notes].join(" ").toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, "es")), [state.suppliers, query]);

  const totals = useMemo(() => state.suppliers.reduce((acc, supplier) => {
    const balance = getSupplierBalance(state, supplier.id);
    acc.CUP += balance.CUP;
    acc.USD += balance.USD;
    return acc;
  }, { CUP: 0, USD: 0 }), [state]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      actions.addSupplier({ name, phone, notes });
      setName("");
      setPhone("");
      setNotes("");
      setShowForm(false);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "No se pudo guardar el proveedor.");
    }
  }

  return (
    <main className="space-y-6">
      <PageHeader title="Proveedores" description="Directorio, entregas recibidas y obligaciones pendientes.">
        <button type="button" onClick={() => setShowForm((value) => !value)} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
          <Plus className="h-4 w-4" /> Nuevo proveedor
        </button>
      </PageHeader>

      <section className="grid gap-3 sm:grid-cols-3">
        <StatCard title="Proveedores registrados" value={String(state.suppliers.length)} icon={Truck} />
        <StatCard title="Por pagar en CUP" value={money(totals.CUP, "CUP")} description="Saldo de entradas confirmadas" icon={Truck} />
        <StatCard title="Por pagar en USD" value={money(totals.USD, "USD")} description="Saldo de entradas confirmadas" icon={Truck} />
      </section>

      {showForm && <form onSubmit={submit} className="space-y-4 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Registrar proveedor</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Nombre o razón social *
            <input required value={name} onChange={(event) => setName(event.target.value)} className="rounded-md border bg-background px-3 py-2" placeholder="Nombre del proveedor" />
          </label>
          <label className="grid gap-1 text-sm">Teléfono
            <input value={phone} onChange={(event) => setPhone(event.target.value)} className="rounded-md border bg-background px-3 py-2" placeholder="Contacto" />
          </label>
        </div>
        <label className="grid gap-1 text-sm">Notas
          <textarea value={notes} onChange={(event) => setNotes(event.target.value)} className="min-h-20 rounded-md border bg-background px-3 py-2" placeholder="Detalles, dirección u observaciones" />
        </label>
        <div className="flex gap-2">
          <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Guardar proveedor</button>
          <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>
        </div>
      </form>}

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} className="w-full rounded-lg border bg-background py-2 pl-9 pr-3 text-sm" placeholder="Buscar por nombre, teléfono o notas..." />
      </div>

      {suppliers.length === 0 ? <EmptyState title={query ? "Sin resultados" : "Todavía no hay proveedores"} description={query ? "Prueba con otro término de búsqueda." : "Registra el primer proveedor para comenzar a controlar sus entregas y saldos."} /> :
        <TableShell>
          <table className="w-full min-w-[620px] text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr><th className="px-4 py-3 font-medium">Proveedor</th><th className="px-4 py-3 font-medium">Teléfono</th><th className="px-4 py-3 font-medium">Deuda CUP</th><th className="px-4 py-3 font-medium">Deuda USD</th><th className="px-4 py-3 font-medium">Notas</th></tr>
            </thead>
            <tbody className="divide-y">
              {suppliers.map((supplier) => {
                const balance = getSupplierBalance(state, supplier.id);
                return <tr key={supplier.id}>
                  <td className="px-4 py-3 font-medium">{supplier.name}</td>
                  <td className="px-4 py-3">{supplier.phone || "—"}</td>
                  <td className="px-4 py-3 tabular-nums">{money(balance.CUP, "CUP")}</td>
                  <td className="px-4 py-3 tabular-nums">{money(balance.USD, "USD")}</td>
                  <td className="max-w-xs truncate px-4 py-3 text-muted-foreground">{supplier.notes || "—"}</td>
                </tr>;
              })}
            </tbody>
          </table>
        </TableShell>}
    </main>
  );
}
