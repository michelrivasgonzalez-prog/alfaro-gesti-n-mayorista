import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState, type FormEvent } from "react";
import { Plus, PackagePlus, Search, Trash2, ReceiptText, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, PageHeader, StatCard, TableShell, getErrorMessage } from "@/components/common";
import { formatDate, formatMoney, formatNumber, todayISO } from "@/lib/format";
import { useBusiness } from "@/lib/store";
import type { Currency } from "@/lib/types";

interface EntrySearch { nueva?: boolean }
interface DraftLine { key: string; productId: string; quantity: string; unitCost: string }

export const Route = createFileRoute("/entradas")({
  validateSearch: (search): EntrySearch =>
    search["nueva"] === true || search["nueva"] === "1" ? { nueva: true } : {},
  head: () => ({ meta: [
    { title: "Entradas · AlFaro Mayorista" },
    { name: "description", content: "Recepción de productos, actualización de inventario y saldos con proveedores." },
    { property: "og:title", content: "Entradas · AlFaro Mayorista" },
    { property: "og:description", content: "Registro de mercancía recibida." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: EntriesPage,
});

function newLine(productId = ""): DraftLine {
  return { key: crypto.randomUUID(), productId, quantity: "1", unitCost: "0" };
}

function EntriesPage() {
  const { state, actions, currentUser } = useBusiness();
  const search = Route.useSearch();
  const [showForm, setShowForm] = useState(search.nueva === true);
  const [supplierId, setSupplierId] = useState("");
  const [date, setDate] = useState(todayISO());
  const [currency, setCurrency] = useState<Currency>("CUP");
  const [paidAmount, setPaidAmount] = useState("0");
  const [boxId, setBoxId] = useState(state.cashBoxes.find((box) => box.isDefault && box.active)?.id ?? state.cashBoxes.find((box) => box.active)?.id ?? "");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([newLine(state.products.find((product) => product.active)?.id ?? "")]);
  const [query, setQuery] = useState("");
  const [paymentEntryId, setPaymentEntryId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("0");
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [paymentBoxId, setPaymentBoxId] = useState(state.cashBoxes.find((box) => box.isDefault && box.active)?.id ?? state.cashBoxes.find((box) => box.active)?.id ?? "");
  const [paymentNotes, setPaymentNotes] = useState("");

  const activeProducts = useMemo(
    () => state.products.filter((product) => product.active).sort((a, b) => a.name.localeCompare(b.name, "es")),
    [state.products],
  );
  const activeSuppliers = useMemo(
    () => [...state.suppliers].sort((a, b) => a.name.localeCompare(b.name, "es")),
    [state.suppliers],
  );
  const activeBoxes = state.cashBoxes.filter((box) => box.active);
  const total = lines.reduce((sum, line) => {
    const quantity = Number(line.quantity);
    const cost = Number(line.unitCost);
    return sum + (Number.isFinite(quantity) && Number.isFinite(cost) ? quantity * cost : 0);
  }, 0);
  const paid = Number(paidAmount);
  const balance = Math.max(0, total - (Number.isFinite(paid) ? paid : 0));
  const pending = useMemo(() => state.entries
    .filter((entry) => entry.status === "confirmada")
    .reduce((sum, entry) => {
      sum[entry.currency] += entry.balance;
      return sum;
    }, { CUP: 0, USD: 0 }), [state.entries]);

  const entries = useMemo(() => state.entries
    .filter((entry) => {
      const supplier = state.suppliers.find((item) => item.id === entry.supplierId);
      const productNames = entry.lines.map((line) => state.products.find((item) => item.id === line.productId)?.name ?? "").join(" ");
      return [supplier?.name ?? "", entry.id, productNames, entry.notes].join(" ").toLowerCase().includes(query.toLowerCase());
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [state.entries, state.suppliers, state.products, query],
  );

  const paymentEntry = state.entries.find((entry) => entry.id === paymentEntryId) ?? null;

  function openPayment(entryId: string, amount: number) {
    setPaymentEntryId(entryId);
    setPaymentAmount(String(amount));
    setPaymentDate(todayISO());
    setPaymentBoxId(state.cashBoxes.find((box) => box.isDefault && box.active)?.id ?? state.cashBoxes.find((box) => box.active)?.id ?? "");
    setPaymentNotes("");
  }

  function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentEntry) return;
    try {
      actions.registerSupplierPayment({
        supplierId: paymentEntry.supplierId,
        entryId: paymentEntry.id,
        amount: Number(paymentAmount),
        boxId: paymentBoxId,
        date: new Date(paymentDate + "T12:00:00.000Z").toISOString(),
        notes: paymentNotes,
        createdBy: currentUser,
      });
      toast.success("Pago registrado y descontado de la deuda del proveedor.");
      setPaymentEntryId(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  function updateLine(key: string, patch: Partial<DraftLine>) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, ...patch } : line));
  }

  function resetForm() {
    setSupplierId("");
    setDate(todayISO());
    setCurrency("CUP");
    setPaidAmount("0");
    setBoxId(state.cashBoxes.find((box) => box.isDefault && box.active)?.id ?? state.cashBoxes.find((box) => box.active)?.id ?? "");
    setNotes("");
    setLines([newLine(activeProducts[0]?.id ?? "")]);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const entryId = actions.createEntry({
        supplierId,
        date: new Date(date + "T12:00:00.000Z").toISOString(),
        currency,
        paidAmount: Number(paidAmount),
        boxId,
        notes,
        createdBy: currentUser,
        lines: lines.map((line) => ({
          productId: line.productId,
          quantity: Number(line.quantity),
          unitCost: Number(line.unitCost),
        })),
      });
      toast.success("Entrada confirmada. Inventario y saldo del proveedor actualizados.", {
        description: "Referencia: " + entryId.slice(-8),
      });
      resetForm();
      setShowForm(false);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Entradas de mercancía"
        description="Registra lo recibido, actualiza existencias y controla lo abonado y lo pendiente con cada proveedor."
      >
        <Button onClick={() => setShowForm((value) => !value)}>
          <Plus className="h-4 w-4" /> Nueva entrada
        </Button>
      </PageHeader>

      <section className="grid gap-3 sm:grid-cols-3">
        <StatCard title="Entradas registradas" value={String(state.entries.length)} icon={ReceiptText} />
        <StatCard title="Por pagar en CUP" value={formatMoney(pending.CUP, "CUP")} description="Saldo de entradas confirmadas" icon={Wallet} tone={pending.CUP > 0 ? "warning" : "default"} />
        <StatCard title="Por pagar en USD" value={formatMoney(pending.USD, "USD")} description="Saldo separado en dólares" icon={Wallet} tone={pending.USD > 0 ? "warning" : "default"} />
      </section>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg"><PackagePlus className="h-5 w-5" /> Registrar recepción de mercancía</CardTitle>
            <p className="text-sm text-muted-foreground">Al confirmar, las cantidades se suman al inventario y el saldo queda asociado al proveedor.</p>
          </CardHeader>
          <CardContent>
            {activeProducts.length === 0 || activeSuppliers.length === 0 ? (
              <div className="rounded-lg border border-dashed p-5 text-sm">
                <p className="font-medium">Antes de registrar una entrada necesitas:</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                  {activeSuppliers.length === 0 && <li>Registrar al menos un proveedor.</li>}
                  {activeProducts.length === 0 && <li>Crear al menos un producto activo en el inventario.</li>}
                </ul>
                <div className="mt-4 flex flex-wrap gap-2">
                  {activeSuppliers.length === 0 && <Button asChild variant="outline"><Link to="/proveedores">Ir a proveedores</Link></Button>}
                  {activeProducts.length === 0 && <Button asChild><Link to="/inventario">Ir al inventario</Link></Button>}
                </div>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-2">
                    <Label>Proveedor *</Label>
                    <Select value={supplierId} onValueChange={setSupplierId}>
                      <SelectTrigger><SelectValue placeholder="Seleccionar proveedor" /></SelectTrigger>
                      <SelectContent>{activeSuppliers.map((supplier) => <SelectItem key={supplier.id} value={supplier.id}>{supplier.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="entry-date">Fecha *</Label>
                    <Input id="entry-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <Label>Moneda de la operación *</Label>
                    <Select value={currency} onValueChange={(value) => setCurrency(value as Currency)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="CUP">CUP</SelectItem><SelectItem value="USD">USD</SelectItem></SelectContent>
                    </Select>
                    {currency === "USD" && <p className="text-xs text-muted-foreground">{state.currentRate > 0 ? "Tasa aplicada: " + formatNumber(state.currentRate) + " CUP/USD" : "Configura primero la tasa USD→CUP en Configuración."}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Caja para el abono</Label>
                    <Select value={boxId} onValueChange={setBoxId}>
                      <SelectTrigger><SelectValue placeholder="Seleccionar caja" /></SelectTrigger>
                      <SelectContent>{activeBoxes.map((box) => <SelectItem key={box.id} value={box.id}>{box.name}{box.isDefault ? " (predeterminada)" : ""}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div><h3 className="font-semibold">Productos recibidos</h3><p className="text-xs text-muted-foreground">La cantidad se expresa en la presentación comercial del producto.</p></div>
                    <Button type="button" size="sm" variant="outline" onClick={() => setLines((current) => [...current, newLine(activeProducts[0]?.id ?? "")])}><Plus className="h-4 w-4" /> Añadir línea</Button>
                  </div>
                  <div className="space-y-3">
                    {lines.map((line, index) => {
                      const product = activeProducts.find((item) => item.id === line.productId);
                      const quantity = Number(line.quantity);
                      const cost = Number(line.unitCost);
                      const lineTotal = Number.isFinite(quantity) && Number.isFinite(cost) ? quantity * cost : 0;
                      return (
                        <div key={line.key} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,2fr)_minmax(100px,1fr)_minmax(130px,1fr)_minmax(120px,1fr)_auto] sm:items-end">
                          <div className="space-y-2">
                            <Label>Producto {index + 1}</Label>
                            <Select value={line.productId} onValueChange={(value) => updateLine(line.key, { productId: value })}>
                              <SelectTrigger><SelectValue placeholder="Seleccionar producto" /></SelectTrigger>
                              <SelectContent>{activeProducts.map((item) => <SelectItem key={item.id} value={item.id}>{item.name} · {item.presentation}</SelectItem>)}</SelectContent>
                            </Select>
                            {product && <p className="text-xs text-muted-foreground">Stock actual: {formatNumber(product.stockPresentations)} {product.presentation}(s)</p>}
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={"entry-qty-" + line.key}>Cantidad</Label>
                            <Input id={"entry-qty-" + line.key} type="number" min={product?.allowFraction ? "0.001" : "1"} step={product?.allowFraction ? "0.001" : "1"} value={line.quantity} onChange={(event) => updateLine(line.key, { quantity: event.target.value })} required />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={"entry-cost-" + line.key}>Costo por presentación</Label>
                            <Input id={"entry-cost-" + line.key} type="number" min="0" step="0.01" value={line.unitCost} onChange={(event) => updateLine(line.key, { unitCost: event.target.value })} required />
                          </div>
                          <div className="space-y-2">
                            <Label>Importe de línea</Label>
                            <p className="rounded-md bg-muted px-3 py-2 text-sm font-semibold tabular-nums">{formatMoney(lineTotal, currency)}</p>
                          </div>
                          <Button type="button" variant="ghost" size="icon" aria-label="Eliminar línea" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
                  <div className="space-y-2"><Label htmlFor="entry-notes">Observaciones</Label><Input id="entry-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Factura, transporte, condiciones de entrega…" /></div>
                  <div className="space-y-3 rounded-lg bg-muted/50 p-4">
                    <div className="flex justify-between text-sm"><span>Total recibido</span><strong className="tabular-nums">{formatMoney(total, currency)}</strong></div>
                    <div className="space-y-2"><Label htmlFor="entry-paid">Abono al recibir (opcional)</Label><Input id="entry-paid" type="number" min="0" max={total} step="0.01" value={paidAmount} onChange={(event) => setPaidAmount(event.target.value)} /></div>
                    <div className="flex justify-between text-sm"><span>Saldo pendiente</span><strong className="tabular-nums">{formatMoney(balance, currency)}</strong></div>
                    <Button className="w-full" type="submit" disabled={!supplierId || !boxId || !date || !lines.length || (currency === "USD" && state.currentRate <= 0)}>Confirmar entrada</Button>
                    <Button className="w-full" type="button" variant="outline" onClick={() => { setShowForm(false); resetForm(); }}>Cancelar</Button>
                    <p className="text-xs text-muted-foreground">Las entradas confirmadas no se eliminan; las correcciones deben registrarse mediante reversión auditada.</p>
                  </div>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} className="bg-card pl-9" placeholder="Buscar por proveedor, producto, referencia u observación…" aria-label="Buscar entradas" />
      </div>

      {entries.length === 0 ? (
        <EmptyState title={query ? "No hay entradas coincidentes" : "Todavía no hay entradas"} description={query ? "Prueba con otro nombre o referencia." : "Cuando registres mercancía recibida, aparecerá aquí su importe, abonos y saldo pendiente."} action={!query ? <Button onClick={() => setShowForm(true)}><Plus className="h-4 w-4" /> Registrar primera entrada</Button> : undefined} />
      ) : (
        <TableShell>
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr><th className="px-4 py-3 font-medium">Fecha / referencia</th><th className="px-4 py-3 font-medium">Proveedor</th><th className="px-4 py-3 font-medium">Mercancía</th><th className="px-4 py-3 text-right font-medium">Total</th><th className="px-4 py-3 text-right font-medium">Abonado</th><th className="px-4 py-3 text-right font-medium">Pendiente</th><th className="px-4 py-3 font-medium">Estado</th><th className="px-4 py-3 font-medium">Acción</th></tr>
            </thead>
            <tbody className="divide-y">
              {entries.map((entry) => {
                const supplier = state.suppliers.find((item) => item.id === entry.supplierId);
                return (
                  <tr key={entry.id} className="align-top">
                    <td className="px-4 py-3"><p className="font-medium">{formatDate(entry.date)}</p><p className="font-mono text-xs text-muted-foreground">…{entry.id.slice(-8)}</p></td>
                    <td className="px-4 py-3 font-medium">{supplier?.name ?? "Proveedor no disponible"}</td>
                    <td className="px-4 py-3">
                      {entry.lines.map((line, index) => {
                        const product = state.products.find((item) => item.id === line.productId);
                        return <p key={line.productId + "-" + index}>{product?.name ?? "Producto"} · {formatNumber(line.quantity)} {product?.presentation ?? "presentación"}(s)</p>;
                      })}
                      {entry.notes && <p className="mt-1 max-w-xs truncate text-xs text-muted-foreground">{entry.notes}</p>}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatMoney(entry.total, entry.currency)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatMoney(entry.paidAmount, entry.currency)}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold">{formatMoney(entry.balance, entry.currency)}</td>
                    <td className="px-4 py-3"><Badge variant={entry.status === "confirmada" ? "default" : "secondary"}>{entry.status === "confirmada" ? "Confirmada" : "Anulada"}</Badge></td>
                    <td className="px-4 py-3">{entry.status === "confirmada" && entry.balance > 0 ? <Button size="sm" variant="outline" onClick={() => openPayment(entry.id, entry.balance)}>Registrar pago</Button> : <span className="text-xs text-muted-foreground">—</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableShell>
      )}

      <Dialog open={Boolean(paymentEntry)} onOpenChange={(open) => { if (!open) setPaymentEntryId(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar pago al proveedor</DialogTitle>
            <DialogDescription>
              {paymentEntry ? "Saldo pendiente de esta entrada: " + formatMoney(paymentEntry.balance, paymentEntry.currency) : "Registra un abono a la deuda."}
            </DialogDescription>
          </DialogHeader>
          {paymentEntry && (
            <form onSubmit={submitPayment} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="supplier-payment-amount">Importe del pago ({paymentEntry.currency})</Label>
                <Input id="supplier-payment-amount" type="number" min="0.01" max={paymentEntry.balance} step="0.01" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="supplier-payment-date">Fecha</Label>
                <Input id="supplier-payment-date" type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label>Caja de salida</Label>
                <Select value={paymentBoxId} onValueChange={setPaymentBoxId}>
                  <SelectTrigger><SelectValue placeholder="Seleccionar caja" /></SelectTrigger>
                  <SelectContent>{activeBoxes.map((box) => <SelectItem key={box.id} value={box.id}>{box.name}{box.isDefault ? " (predeterminada)" : ""}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="supplier-payment-notes">Observaciones</Label>
                <Input id="supplier-payment-notes" value={paymentNotes} onChange={(event) => setPaymentNotes(event.target.value)} placeholder="Transferencia, efectivo, referencia…" />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setPaymentEntryId(null)}>Cancelar</Button>
                <Button type="submit" disabled={!paymentBoxId || !paymentDate}>Confirmar pago</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
