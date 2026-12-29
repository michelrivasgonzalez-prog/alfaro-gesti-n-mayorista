import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type FormEvent } from "react";
import { Check, ClipboardList, PackageCheck, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, OrderStatusBadge, PageHeader, StatCard, TableShell, getErrorMessage } from "@/components/common";
import { formatDate, formatMoney, formatNumber, todayISO } from "@/lib/format";
import { useBusiness } from "@/lib/store";
import type { Currency, SaleType } from "@/lib/types";

interface OrderSearch { nuevo?: boolean }
interface DraftLine { key: string; productId: string; quantity: string; unitPrice: string }
const DENOMINATIONS = [20000, 10000, 5000, 2000, 1000, 500, 200, 100] as const;

export const Route = createFileRoute("/pedidos")({
  validateSearch: (search): OrderSearch => search["nuevo"] === true || search["nuevo"] === "1" ? { nuevo: true } : {},
  head: () => ({ meta: [
    { title: "Pedidos · AlFaro Mayorista" },
    { name: "description", content: "Pedidos, reservas de inventario y entregas parciales." },
    { property: "og:title", content: "Pedidos · AlFaro Mayorista" },
    { property: "og:description", content: "Gestión de pedidos y entregas sin doble descuento de inventario." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: OrdersPage,
});

function newLine(productId = "", unitPrice = 0): DraftLine {
  return { key: crypto.randomUUID(), productId, quantity: "1", unitPrice: String(unitPrice) };
}
function suggestedPrice(product: { priceWholesaleCUP: number; priceRetailCUP: number | null }, type: SaleType, currency: Currency, rate: number): number {
  const cupPrice = type === "mayorista" ? product.priceWholesaleCUP : product.priceRetailCUP ?? product.priceWholesaleCUP;
  return currency === "CUP" ? cupPrice : rate > 0 ? Math.round((cupPrice / rate + Number.EPSILON) * 100) / 100 : 0;
}
function billBreakdown(counts: Record<string, string>): Record<string, number> {
  return DENOMINATIONS.reduce<Record<string, number>>((result, denomination) => {
    const count = Number(counts[String(denomination)] || 0);
    if (count > 0) result[String(denomination)] = count;
    return result;
  }, {});
}

function OrdersPage() {
  const { state, actions, currentUser } = useBusiness();
  const search = Route.useSearch();
  const [showForm, setShowForm] = useState(search.nuevo === true);
  const [clientId, setClientId] = useState("none");
  const [clientName, setClientName] = useState("");
  const [saleType, setSaleType] = useState<SaleType>("mayorista");
  const [currency, setCurrency] = useState<Currency>("CUP");
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([newLine()]);
  const [query, setQuery] = useState("");

  const [deliverId, setDeliverId] = useState<string | null>(null);
  const [deliverQuantities, setDeliverQuantities] = useState<Record<string, string>>({});
  const [deliverDiscount, setDeliverDiscount] = useState("0");
  const [deliverBoxId, setDeliverBoxId] = useState(state.cashBoxes.find((box) => box.isDefault && box.active)?.id ?? state.cashBoxes.find((box) => box.active)?.id ?? "");
  const [deliverDate, setDeliverDate] = useState(todayISO());
  const [cashCounts, setCashCounts] = useState<Record<string, string>>({});
  const [changeCounts, setChangeCounts] = useState<Record<string, string>>({});
  const [usdReceived, setUsdReceived] = useState("0");

  const products = useMemo(() => state.products.filter((product) => product.active).sort((a, b) => a.name.localeCompare(b.name, "es")), [state.products]);
  const clients = useMemo(() => [...state.clients].sort((a, b) => a.name.localeCompare(b.name, "es")), [state.clients]);
  const activeBoxes = state.cashBoxes.filter((box) => box.active);
  const order = state.orders.find((item) => item.id === deliverId) ?? null;
  const deliverLines = order?.lines.map((line) => {
    const product = products.find((item) => item.id === line.productId) ?? state.products.find((item) => item.id === line.productId);
    return { ...line, product, remaining: Math.max(0, line.quantity - line.deliveredQuantity) };
  }) ?? [];

  const orderSubtotal = lines.reduce((sum, line) => sum + (Number(line.quantity) > 0 && Number(line.unitPrice) >= 0 ? Number(line.quantity) * Number(line.unitPrice) : 0), 0);
  const deliverySubtotal = deliverLines.reduce((sum, line) => sum + (Number(deliverQuantities[line.productId] || 0) * line.unitPrice), 0);
  const discount = Math.max(0, Number(deliverDiscount) || 0);
  const deliveryTotal = Math.max(0, Math.round((deliverySubtotal - discount + Number.EPSILON) * 100) / 100);
  const received = order?.currency === "USD"
    ? Math.max(0, Number(usdReceived) || 0)
    : DENOMINATIONS.reduce((sum, denomination) => sum + denomination * Math.max(0, Number(cashCounts[String(denomination)] || 0)), 0);
  const paidAmount = Math.min(deliveryTotal, received);
  const changeDue = Math.max(0, received - deliveryTotal);
  const declaredChange = DENOMINATIONS.reduce((sum, denomination) => sum + denomination * Math.max(0, Number(changeCounts[String(denomination)] || 0)), 0);
  const orders = useMemo(() => [...state.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [state.orders]);
  const filteredOrders = orders.filter((item) => [item.id, item.clientName, item.notes].join(" ").toLowerCase().includes(query.toLowerCase()));

  function updateLine(key: string, patch: Partial<DraftLine>) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, ...patch } : line));
  }
  function resetForm() {
    setClientId("none"); setClientName(""); setSaleType("mayorista"); setCurrency("CUP");
    setDate(todayISO()); setNotes(""); setLines([newLine(products[0]?.id ?? "", products[0]?.priceWholesaleCUP ?? 0)]);
  }
  function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      if (!lines.length || lines.some((line) => !line.productId || !Number.isFinite(Number(line.quantity)) || Number(line.quantity) <= 0 || !Number.isFinite(Number(line.unitPrice)) || Number(line.unitPrice) < 0)) throw new Error("Revisa los productos, cantidades y precios del pedido.");
      if (new Set(lines.map((line) => line.productId)).size !== lines.length) throw new Error("No repitas el mismo producto en varias líneas.");
      if (orderSubtotal <= 0) throw new Error("El pedido debe tener un importe mayor que cero.");
      if (currency === "USD" && state.currentRate <= 0) throw new Error("Configura la tasa USD→CUP antes de crear pedidos en USD.");
      const id = actions.createOrder({
        date: new Date(date + "T12:00:00.000Z").toISOString(),
        clientId: clientId === "none" ? null : clientId,
        clientName: clientId === "none" ? clientName : "",
        saleType, currency, notes, createdBy: currentUser,
        lines: lines.map((line) => ({ productId: line.productId, quantity: Number(line.quantity), unitPrice: Number(line.unitPrice) })),
      });
      toast.success("Pedido creado como pendiente", { description: "Referencia: " + id.slice(-8) + ". Todavía no reserva inventario." });
      setShowForm(false); resetForm();
    } catch (error) { toast.error(getErrorMessage(error)); }
  }
  function confirmOrder(orderId: string) {
    try {
      actions.updateOrderStatus(orderId, "confirmado");
      toast.success("Pedido confirmado: inventario reservado.");
    } catch (error) { toast.error(getErrorMessage(error)); }
  }
  function cancelOrder(orderId: string) {
    try {
      actions.updateOrderStatus(orderId, "cancelado");
      toast.success("Pedido cancelado. Las unidades pendientes quedaron liberadas.");
    } catch (error) { toast.error(getErrorMessage(error)); }
  }
  function openDelivery(orderId: string) {
    const selected = state.orders.find((item) => item.id === orderId);
    if (!selected) return;
    setDeliverId(orderId);
    setDeliverQuantities(Object.fromEntries(selected.lines.map((line) => [line.productId, String(Math.max(0, line.quantity - line.deliveredQuantity))])));
    setDeliverDiscount("0");
    setDeliverBoxId(activeBoxes.find((box) => box.isDefault)?.id ?? activeBoxes[0]?.id ?? "");
    setDeliverDate(todayISO());
    setCashCounts({}); setChangeCounts({}); setUsdReceived("0");
  }
  function submitDelivery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!order) return;
    try {
      const quantities = Object.fromEntries(deliverLines.map((line) => [line.productId, Number(deliverQuantities[line.productId] || 0)]).filter((entry) => Number(entry[1]) > 0));
      if (!Object.keys(quantities).length) throw new Error("Indica al menos una cantidad para entregar.");
      if (!deliverBoxId) throw new Error("Selecciona la caja que recibe el cobro.");
      if (discount < 0 || discount > deliverySubtotal) throw new Error("El descuento no puede superar el importe de los productos entregados.");
      if (order.currency === "CUP" && changeDue > 0 && declaredChange !== changeDue) throw new Error("Desglosa el cambio exacto que vas a entregar.");
      if (order.currency === "USD" && changeDue > 0) throw new Error("El cambio en USD debe resolverse antes de confirmar; no hay denominaciones USD configuradas.");
      actions.deliverOrder({
        orderId: order.id,
        quantities,
        paidAmount,
        discount,
        boxId: deliverBoxId,
        date: new Date(deliverDate + "T12:00:00.000Z").toISOString(),
        createdBy: currentUser,
        ...(order.currency === "CUP" ? { cashTender: billBreakdown(cashCounts), cashChange: billBreakdown(changeCounts) } : {}),
      });
      toast.success("Entrega registrada como venta", { description: "El inventario físico se descontó una sola vez y la reserva se actualizó." });
      setDeliverId(null);
    } catch (error) { toast.error(getErrorMessage(error)); }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Pedidos" description="Crea pedidos, reserva existencias al confirmarlos y registra entregas totales o parciales.">
        <Button onClick={() => setShowForm(true)}><Plus className="h-4 w-4" /> Nuevo pedido</Button>
      </PageHeader>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Pendientes" value={String(state.orders.filter((item) => item.status === "pendiente").length)} icon={ClipboardList} />
        <StatCard title="Reservados" value={String(state.orders.filter((item) => item.status === "confirmado").length)} icon={PackageCheck} />
        <StatCard title="Entregas parciales" value={String(state.orders.filter((item) => item.status === "parcial").length)} icon={PackageCheck} tone="warning" />
        <StatCard title="Entregados" value={String(state.orders.filter((item) => item.status === "entregado").length)} icon={Check} tone="success" />
      </section>

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader><DialogTitle>Crear pedido</DialogTitle><DialogDescription>El pedido nace pendiente y no reserva inventario ni mueve caja. La reserva se realiza al confirmarlo.</DialogDescription></DialogHeader>
          <form onSubmit={submitOrder} className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2"><Label>Cliente</Label><Select value={clientId} onValueChange={setClientId}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Cliente ocasional / sin ficha</SelectItem>{clients.map((client) => <SelectItem key={client.id} value={client.id}>{client.name} · {client.type}</SelectItem>)}</SelectContent></Select>{clientId === "none" && <Input value={clientName} onChange={(event) => setClientName(event.target.value)} placeholder="Nombre del cliente (opcional)" />}</div>
              <div className="space-y-2"><Label>Tipo de venta</Label><Select value={saleType} onValueChange={(value) => { const nextType = value as SaleType; setSaleType(nextType); setLines((current) => current.map((line) => { const product = products.find((item) => item.id === line.productId); return product ? { ...line, unitPrice: String(suggestedPrice(product, nextType, currency, state.currentRate)) } : line; })); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="mayorista">Mayorista</SelectItem><SelectItem value="detalle">Al detalle</SelectItem></SelectContent></Select></div>
              <div className="space-y-2"><Label>Moneda</Label><Select value={currency} onValueChange={(value) => { const nextCurrency = value as Currency; setCurrency(nextCurrency); setLines((current) => current.map((line) => { const product = products.find((item) => item.id === line.productId); return product ? { ...line, unitPrice: String(suggestedPrice(product, saleType, nextCurrency, state.currentRate)) } : line; })); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="CUP">CUP</SelectItem><SelectItem value="USD">USD</SelectItem></SelectContent></Select>{currency === "USD" && <p className="text-xs text-muted-foreground">{state.currentRate > 0 ? "Precios sugeridos convertidos con la tasa actual de " + formatNumber(state.currentRate) + " CUP/USD." : "Configura la tasa USD→CUP antes de crear pedidos."}</p>}</div>
              <div className="space-y-2"><Label>Fecha</Label><Input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></div>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between"><div><h3 className="font-semibold">Productos solicitados</h3><p className="text-xs text-muted-foreground">La existencia se valida al confirmar el pedido.</p></div><Button type="button" size="sm" variant="outline" onClick={() => setLines((current) => [...current, newLine()])}><Plus className="h-4 w-4" /> Añadir línea</Button></div>
              {lines.map((line, index) => {
                const product = products.find((item) => item.id === line.productId);
                return <div key={line.key} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,2fr)_1fr_1fr_auto] sm:items-end">
                  <div className="space-y-2"><Label>Producto {index + 1}</Label><Select value={line.productId} onValueChange={(value) => { const selected = products.find((item) => item.id === value); updateLine(line.key, { productId: value, unitPrice: String(selected ? suggestedPrice(selected, saleType, currency, state.currentRate) : 0) }); }}><SelectTrigger><SelectValue placeholder="Seleccionar producto" /></SelectTrigger><SelectContent>{products.map((item) => <SelectItem key={item.id} value={item.id}>{item.name} · {item.presentation}</SelectItem>)}</SelectContent></Select>{product && <p className="text-xs text-muted-foreground">Existencia física: {formatNumber(product.stockPresentations)} {product.presentation}(s)</p>}</div>
                  <div className="space-y-2"><Label>Cantidad</Label><Input type="number" min={product?.allowFraction ? "0.001" : "1"} step={product?.allowFraction ? "0.001" : "1"} value={line.quantity} onChange={(event) => updateLine(line.key, { quantity: event.target.value })} /></div>
                  <div className="space-y-2"><Label>Precio unitario</Label><Input type="number" min="0" step="0.01" value={line.unitPrice} onChange={(event) => updateLine(line.key, { unitPrice: event.target.value })} /></div>
                  <Button type="button" size="icon" variant="ghost" aria-label="Eliminar línea" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}><Trash2 className="h-4 w-4" /></Button>
                </div>;
              })}
            </div>
            <div className="space-y-2"><Label>Observaciones</Label><Textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} /></div>
            <div className="flex justify-between border-t pt-3"><span className="font-medium">Importe estimado</span><strong>{formatMoney(orderSubtotal, currency)}</strong></div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => { setShowForm(false); resetForm(); }}>Cancelar</Button><Button type="submit">Guardar pedido pendiente</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(order)} onOpenChange={(open) => { if (!open) setDeliverId(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader><DialogTitle>Registrar entrega</DialogTitle><DialogDescription>{order?.clientName} · Selecciona las cantidades que se entregan ahora. Lo no entregado permanece reservado.</DialogDescription></DialogHeader>
          {order && <form onSubmit={submitDelivery} className="space-y-5">
            <div className="space-y-3">
              {deliverLines.map((line) => <div key={line.productId} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,2fr)_1fr_1fr] sm:items-end">
                <div><p className="font-medium">{line.product?.name ?? "Producto"}</p><p className="text-xs text-muted-foreground">Solicitado: {formatNumber(line.quantity)} · Entregado: {formatNumber(line.deliveredQuantity)} · Pendiente: {formatNumber(line.remaining)}</p></div>
                <div className="space-y-2"><Label>Cantidad a entregar</Label><Input type="number" min="0" max={line.remaining} step={line.product?.allowFraction ? "0.001" : "1"} value={deliverQuantities[line.productId] ?? "0"} onChange={(event) => setDeliverQuantities((current) => ({ ...current, [line.productId]: event.target.value }))} /></div>
                <div className="text-sm text-muted-foreground">Precio: {formatMoney(line.unitPrice, order.currency)}</div>
              </div>)}
            </div>
            <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label>Descuento de esta entrega</Label><Input type="number" min="0" max={deliverySubtotal} step="0.01" value={deliverDiscount} onChange={(event) => setDeliverDiscount(event.target.value)} /></div><div className="space-y-2"><Label>Fecha</Label><Input type="date" value={deliverDate} onChange={(event) => setDeliverDate(event.target.value)} required /></div><div className="space-y-2"><Label>Caja receptora</Label><Select value={deliverBoxId} onValueChange={setDeliverBoxId}><SelectTrigger><SelectValue placeholder="Seleccionar caja" /></SelectTrigger><SelectContent>{activeBoxes.map((box) => <SelectItem key={box.id} value={box.id}>{box.name}</SelectItem>)}</SelectContent></Select></div></div>
            {order.currency === "CUP" ? <div className="rounded-lg border p-3 space-y-3"><div><h3 className="font-semibold">Contador de efectivo CUP</h3><p className="text-xs text-muted-foreground">Denominaciones aceptadas: 20.000, 10.000, 5.000, 2.000, 1.000, 500, 200 y 100.</p></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{DENOMINATIONS.map((denomination) => <div key={denomination} className="space-y-1"><Label className="text-xs">{formatNumber(denomination)} CUP</Label><Input type="number" min="0" step="1" value={cashCounts[String(denomination)] ?? ""} onChange={(event) => setCashCounts((current) => ({ ...current, [String(denomination)]: event.target.value }))} /></div>)}</div><p className="text-sm">Recibido: <strong>{formatMoney(received, "CUP")}</strong></p></div> : <div className="space-y-2"><Label>USD recibido</Label><Input type="number" min="0" step="0.01" value={usdReceived} onChange={(event) => setUsdReceived(event.target.value)} /></div>}
            {changeDue > 0 && order.currency === "CUP" && <div className="rounded-lg border border-warning/50 p-3 space-y-3"><div><h3 className="font-semibold">Desglose del cambio</h3><p className="text-xs text-muted-foreground">Indica exactamente los billetes que entregarás.</p></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{DENOMINATIONS.map((denomination) => <div key={denomination} className="space-y-1"><Label className="text-xs">{formatNumber(denomination)} CUP</Label><Input type="number" min="0" step="1" value={changeCounts[String(denomination)] ?? ""} onChange={(event) => setChangeCounts((current) => ({ ...current, [String(denomination)]: event.target.value }))} /></div>)}</div><p className="text-sm">Cambio: <strong>{formatMoney(changeDue, "CUP")}</strong> · Desglosado: <strong>{formatMoney(declaredChange, "CUP")}</strong></p></div>}
            <div className="rounded-lg bg-muted/50 p-4 space-y-2"><div className="flex justify-between"><span>Total de la entrega</span><strong>{formatMoney(deliveryTotal, order.currency)}</strong></div><div className="flex justify-between text-sm"><span>Pagado</span><strong>{formatMoney(paidAmount, order.currency)}</strong></div><div className="flex justify-between text-sm"><span>Saldo pendiente</span><strong>{formatMoney(deliveryTotal - paidAmount, order.currency)}</strong></div><p className="text-xs text-muted-foreground">El crédito solo se admite para clientes mayoristas registrados.</p></div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setDeliverId(null)}>Cancelar</Button><Button type="submit" disabled={!deliverBoxId || (order.currency === "CUP" && changeDue > 0 && declaredChange !== changeDue) || (order.currency === "USD" && changeDue > 0)}>Confirmar entrega</Button></DialogFooter>
          </form>}
        </DialogContent>
      </Dialog>

      <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} className="bg-card pl-9" placeholder="Buscar pedido o cliente…" aria-label="Buscar pedidos" /></div>
      {filteredOrders.length === 0 ? <EmptyState title={query ? "No hay pedidos coincidentes" : "Todavía no hay pedidos"} description={query ? "Prueba con otra búsqueda." : "Los pedidos pendientes, confirmados y entregados aparecerán aquí."} action={!query ? <Button onClick={() => setShowForm(true)}><Plus className="h-4 w-4" /> Crear primer pedido</Button> : undefined} /> : (
        <TableShell><table className="w-full min-w-[950px] text-sm">
          <thead className="bg-muted/60 text-left text-xs text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Fecha / referencia</th><th className="px-4 py-3 font-medium">Cliente</th><th className="px-4 py-3 font-medium">Productos</th><th className="px-4 py-3 text-right font-medium">Total</th><th className="px-4 py-3 font-medium">Estado</th><th className="px-4 py-3 font-medium">Acciones</th></tr></thead>
          <tbody>{filteredOrders.map((item) => {
            const total = item.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
            const canDeliver = item.status === "confirmado" || item.status === "parcial";
            return <tr key={item.id} className="border-t">
              <td className="px-4 py-3"><p className="font-medium">{formatDate(item.date)}</p><p className="text-xs text-muted-foreground">{item.id.slice(-8)}</p></td>
              <td className="px-4 py-3">{item.clientName}</td>
              <td className="px-4 py-3">{item.lines.length} línea(s)<p className="text-xs text-muted-foreground">{formatNumber(item.lines.reduce((sum, line) => sum + line.quantity - line.deliveredQuantity, 0))} pendiente(s)</p></td>
              <td className="px-4 py-3 text-right tabular-nums">{formatMoney(total, item.currency)}</td>
              <td className="px-4 py-3"><OrderStatusBadge status={item.status} /></td>
              <td className="px-4 py-3"><div className="flex flex-wrap gap-2">
                {item.status === "pendiente" && <Button size="sm" onClick={() => confirmOrder(item.id)}><Check className="h-4 w-4" /> Confirmar</Button>}
                {canDeliver && <Button size="sm" variant="outline" onClick={() => openDelivery(item.id)}><PackageCheck className="h-4 w-4" /> Entregar</Button>}
                {(item.status === "pendiente" || item.status === "confirmado" || item.status === "parcial") && <Button size="sm" variant="ghost" onClick={() => cancelOrder(item.id)}><X className="h-4 w-4" /> Cancelar</Button>}
              </div></td>
            </tr>;
          })}</tbody>
        </table></TableShell>
      )}
    </div>
  );
}
