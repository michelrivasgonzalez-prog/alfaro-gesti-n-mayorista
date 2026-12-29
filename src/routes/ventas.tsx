import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type FormEvent } from "react";
import { Banknote, CircleDollarSign, Plus, ReceiptText, Search, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, PageHeader, StatCard, TableShell, getErrorMessage } from "@/components/common";
import { formatDate, formatMoney, formatNumber, todayISO } from "@/lib/format";
import { useBusiness } from "@/lib/store";
import type { Currency, SaleType } from "@/lib/types";

interface SaleSearch { nueva?: boolean }
interface DraftLine { key: string; productId: string; quantity: string; unitPrice: string }
const DENOMINATIONS = [20000, 10000, 5000, 2000, 1000, 500, 200, 100] as const;

export const Route = createFileRoute("/ventas")({
  validateSearch: (search): SaleSearch => search["nueva"] === true || search["nueva"] === "1" ? { nueva: true } : {},
  head: () => ({ meta: [
    { title: "Ventas · AlFaro Mayorista" },
    { name: "description", content: "Ventas mayoristas y al detalle, cobros y cuentas por cobrar." },
    { property: "og:title", content: "Ventas · AlFaro Mayorista" },
    { property: "og:description", content: "Registro de ventas, efectivo y saldos de clientes." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: SalesPage,
});

function makeLine(productId = "", unitPrice = 0): DraftLine {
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

function breakdownTotal(breakdown?: Record<string, number>): number {
  return Object.entries(breakdown ?? {}).reduce(
    (sum, [denomination, count]) => sum + Number(denomination) * count,
    0,
  );
}

function SalesPage() {
  const { state, actions, currentUser } = useBusiness();
  const search = Route.useSearch();
  const [showForm, setShowForm] = useState(search.nueva === true);
  const [saleType, setSaleType] = useState<SaleType>("mayorista");
  const [clientId, setClientId] = useState("none");
  const [clientName, setClientName] = useState("");
  const [currency, setCurrency] = useState<Currency>("CUP");
  const [date, setDate] = useState(todayISO());
  const [discount, setDiscount] = useState("0");
  const [boxId, setBoxId] = useState(state.cashBoxes.find((box) => box.isDefault && box.active)?.id ?? state.cashBoxes.find((box) => box.active)?.id ?? "");
  const [lines, setLines] = useState<DraftLine[]>([makeLine()]);
  const [cashCounts, setCashCounts] = useState<Record<string, string>>({});
  const [changeCounts, setChangeCounts] = useState<Record<string, string>>({});
  const [usdReceived, setUsdReceived] = useState("0");
  const [query, setQuery] = useState("");

  const activeProducts = useMemo(() => state.products.filter((product) => product.active).sort((a, b) => a.name.localeCompare(b.name, "es")), [state.products]);
  const activeClients = useMemo(() => [...state.clients].sort((a, b) => a.name.localeCompare(b.name, "es")), [state.clients]);
  const activeBoxes = state.cashBoxes.filter((box) => box.active);
  const reservedByProduct = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const order of state.orders) {
      if (order.status !== "confirmado" && order.status !== "parcial") continue;
      for (const line of order.lines) totals[line.productId] = (totals[line.productId] ?? 0) + Math.max(0, line.quantity - line.deliveredQuantity);
    }
    return totals;
  }, [state.orders]);

  const subtotal = lines.reduce((sum, line) => {
    const quantity = Number(line.quantity);
    const price = Number(line.unitPrice);
    return sum + (Number.isFinite(quantity) && Number.isFinite(price) ? quantity * price : 0);
  }, 0);
  const discountValue = Number(discount);
  const safeDiscount = Number.isFinite(discountValue) ? discountValue : 0;
  const total = Math.max(0, Math.round((subtotal - safeDiscount + Number.EPSILON) * 100) / 100);
  const received = currency === "CUP"
    ? DENOMINATIONS.reduce((sum, denomination) => sum + denomination * Math.max(0, Number(cashCounts[String(denomination)] || 0)), 0)
    : Math.max(0, Number(usdReceived) || 0);
  const paidAmount = Math.min(total, received);
  const changeDue = Math.max(0, received - total);
  const declaredChange = DENOMINATIONS.reduce((sum, denomination) => sum + denomination * Math.max(0, Number(changeCounts[String(denomination)] || 0)), 0);
  const sales = useMemo(() => [...state.sales].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [state.sales]);
  const filteredSales = sales.filter((sale) => [sale.id, sale.clientName, sale.createdBy].join(" ").toLowerCase().includes(query.toLowerCase()));

  function updateLine(key: string, patch: Partial<DraftLine>) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, ...patch } : line));
  }
  function selectProduct(key: string, productId: string) {
    const product = activeProducts.find((item) => item.id === productId);
    const price = product ? suggestedPrice(product, saleType, currency, state.currentRate) : 0;
    updateLine(key, { productId, unitPrice: String(price) });
  }
  function resetForm() {
    setSaleType("mayorista");
    setClientId("none");
    setClientName("");
    setCurrency("CUP");
    setDate(todayISO());
    setDiscount("0");
    setBoxId(activeBoxes.find((box) => box.isDefault)?.id ?? activeBoxes[0]?.id ?? "");
    setLines([makeLine(activeProducts[0]?.id ?? "", activeProducts[0]?.priceWholesaleCUP ?? 0)]);
    setCashCounts({});
    setChangeCounts({});
    setUsdReceived("0");
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      if (!lines.length || lines.some((line) => !line.productId)) throw new Error("Añade al menos un producto válido.");
      if (lines.some((line) => !Number.isFinite(Number(line.quantity)) || Number(line.quantity) <= 0 || !Number.isFinite(Number(line.unitPrice)) || Number(line.unitPrice) < 0)) throw new Error("Revisa las cantidades y precios de los productos.");
      if (!Number.isFinite(safeDiscount) || safeDiscount < 0 || safeDiscount > subtotal) throw new Error("El descuento debe estar entre cero y el subtotal.");
      if (!boxId) throw new Error("Selecciona la caja que recibe el cobro.");
      if (currency === "CUP" && changeDue > 0 && declaredChange !== changeDue) throw new Error("Desglosa el cambio exacto que vas a entregar. No se puede asumir que la caja tiene ese efectivo.");
      if (currency === "USD" && changeDue > 0) throw new Error("El cambio en USD debe resolverse antes de confirmar. No se ha configurado un contador de denominaciones USD.");
      const saleId = actions.createSale({
        date: new Date(date + "T12:00:00.000Z").toISOString(),
        type: saleType,
        clientId: clientId === "none" ? null : clientId,
        clientName: clientId === "none" ? clientName : "",
        currency,
        paidAmount,
        discount: safeDiscount,
        boxId,
        orderId: null,
        createdBy: currentUser,
        lines: lines.map((line) => ({ productId: line.productId, quantity: Number(line.quantity), unitPrice: Number(line.unitPrice) })),
        ...(currency === "CUP" ? {
          cashTender: billBreakdown(cashCounts),
          cashChange: billBreakdown(changeCounts),
        } : {}),
      });
      toast.success("Venta confirmada", { description: "Referencia: " + saleId.slice(-8) });
      setShowForm(false);
      resetForm();
    } catch (error) { toast.error(getErrorMessage(error)); }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Ventas" description="Registra ventas, controla el efectivo recibido y consulta los saldos pendientes.">
        <Button onClick={() => setShowForm((value) => !value)}><Plus className="h-4 w-4" /> Nueva venta</Button>
      </PageHeader>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Ventas registradas" value={String(state.sales.filter((sale) => sale.status === "confirmada").length)} icon={ReceiptText} />
        <StatCard title="Ventas hoy · CUP" value={formatMoney(state.sales.filter((sale) => sale.status === "confirmada" && sale.currency === "CUP" && sale.date.slice(0, 10) === todayISO()).reduce((sum, sale) => sum + sale.total, 0), "CUP")} icon={ShoppingCart} />
        <StatCard title="Cobrado hoy · CUP" value={formatMoney(state.sales.filter((sale) => sale.status === "confirmada" && sale.currency === "CUP" && sale.date.slice(0, 10) === todayISO()).reduce((sum, sale) => sum + sale.paidAmount, 0), "CUP")} icon={Banknote} />
        <StatCard title="Pendiente · CUP" value={formatMoney(state.sales.filter((sale) => sale.status === "confirmada" && sale.currency === "CUP").reduce((sum, sale) => sum + sale.balance, 0), "CUP")} icon={CircleDollarSign} tone="warning" />
      </section>

      {showForm && <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg"><ShoppingCart className="h-5 w-5" /> Registrar nueva venta</CardTitle>
          <p className="text-sm text-muted-foreground">Al confirmar, se descuentan existencias físicas y solo el importe cobrado entra en caja.</p>
        </CardHeader>
        <CardContent>
          {activeProducts.length === 0 ? <EmptyState title="No hay productos disponibles" description="Crea productos y registra existencias antes de vender." /> : (
            <form onSubmit={submit} className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-2"><Label>Tipo de venta</Label><Select value={saleType} onValueChange={(value) => {
                  const nextType = value as SaleType; setSaleType(nextType);
                  setLines((current) => current.map((line) => { const product = activeProducts.find((item) => item.id === line.productId); return product ? { ...line, unitPrice: String(suggestedPrice(product, nextType, currency, state.currentRate)) } : line; }));
                }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="mayorista">Mayorista</SelectItem><SelectItem value="detalle">Al detalle</SelectItem></SelectContent></Select></div>
                <div className="space-y-2"><Label>Cliente</Label><Select value={clientId} onValueChange={setClientId}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Cliente ocasional / predeterminado</SelectItem>{activeClients.map((client) => <SelectItem key={client.id} value={client.id}>{client.name} · {client.type}</SelectItem>)}</SelectContent></Select>{clientId === "none" ? <Input value={clientName} onChange={(event) => setClientName(event.target.value)} placeholder="Nombre del cliente (opcional)" /> : <p className="text-xs text-muted-foreground">{activeClients.find((client) => client.id === clientId)?.type === "mayorista" ? "Cliente mayorista registrado: puede comprar a crédito." : "Cliente minorista: pago completo obligatorio."}</p>}</div>
                <div className="space-y-2"><Label>Moneda</Label><Select value={currency} onValueChange={(value) => { const nextCurrency = value as Currency; setCurrency(nextCurrency); setCashCounts({}); setChangeCounts({}); setUsdReceived("0"); setLines((current) => current.map((line) => { const product = activeProducts.find((item) => item.id === line.productId); return product ? { ...line, unitPrice: String(suggestedPrice(product, saleType, nextCurrency, state.currentRate)) } : line; })); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="CUP">CUP</SelectItem><SelectItem value="USD">USD</SelectItem></SelectContent></Select>{currency === "USD" && <p className="text-xs text-muted-foreground">{state.currentRate > 0 ? "Precios sugeridos convertidos con la tasa actual de " + formatNumber(state.currentRate) + " CUP/USD." : "Configura la tasa USD→CUP antes de vender en USD."} Introduce el importe USD recibido; no se inventan denominaciones.</p>}</div>
                <div className="space-y-2"><Label>Fecha</Label><Input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2"><div><h3 className="font-semibold">Productos de la venta</h3><p className="text-xs text-muted-foreground">La disponibilidad descuenta las reservas activas de pedidos confirmados.</p></div><Button type="button" size="sm" variant="outline" onClick={() => setLines((current) => [...current, makeLine()])}><Plus className="h-4 w-4" /> Añadir</Button></div>
                {lines.map((line, index) => {
                  const product = activeProducts.find((item) => item.id === line.productId);
                  const reserved = product ? reservedByProduct[product.id] ?? 0 : 0;
                  const available = product ? Math.max(0, product.stockPresentations - reserved) : 0;
                  const quantity = Number(line.quantity); const price = Number(line.unitPrice);
                  return <div key={line.key} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,2fr)_minmax(90px,1fr)_minmax(110px,1fr)_minmax(110px,1fr)_auto] sm:items-end">
                    <div className="space-y-2"><Label>Producto {index + 1}</Label><Select value={line.productId} onValueChange={(value) => selectProduct(line.key, value)}><SelectTrigger><SelectValue placeholder="Seleccionar producto" /></SelectTrigger><SelectContent>{activeProducts.map((item) => <SelectItem key={item.id} value={item.id}>{item.name} · {item.presentation} · Disponible: {formatNumber(Math.max(0, item.stockPresentations - (reservedByProduct[item.id] ?? 0)))}</SelectItem>)}</SelectContent></Select>{product && <p className="text-xs text-muted-foreground">Físico: {formatNumber(product.stockPresentations)} · Reservado: {formatNumber(reserved)} · Disponible: {formatNumber(available)}</p>}</div>
                    <div className="space-y-2"><Label>Cantidad</Label><Input type="number" min={product?.allowFraction ? "0.001" : "1"} step={product?.allowFraction ? "0.001" : "1"} value={line.quantity} onChange={(event) => updateLine(line.key, { quantity: event.target.value })} required /></div>
                    <div className="space-y-2"><Label>Precio unitario</Label><Input type="number" min="0" step="0.01" value={line.unitPrice} onChange={(event) => updateLine(line.key, { unitPrice: event.target.value })} required /></div>
                    <div className="space-y-2"><Label>Importe</Label><p className="rounded-md bg-muted px-3 py-2 text-sm font-semibold tabular-nums">{formatMoney(Math.max(0, quantity * price || 0), currency)}</p></div>
                    <Button type="button" variant="ghost" size="icon" aria-label="Eliminar producto" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}><Trash2 className="h-4 w-4" /></Button>
                  </div>;
                })}
              </div>

              <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
                <div className="space-y-3">
                  <div className="space-y-2"><Label>Descuento ({currency})</Label><Input type="number" min="0" max={subtotal} step="0.01" value={discount} onChange={(event) => setDiscount(event.target.value)} /></div>
                  <div className="space-y-2"><Label>Caja que recibe el cobro</Label><Select value={boxId} onValueChange={setBoxId}><SelectTrigger><SelectValue placeholder="Seleccionar caja" /></SelectTrigger><SelectContent>{activeBoxes.map((box) => <SelectItem key={box.id} value={box.id}>{box.name}</SelectItem>)}</SelectContent></Select></div>
                  {currency === "CUP" ? <div className="rounded-lg border p-3 space-y-3">
                    <div><h3 className="font-semibold flex items-center gap-2"><Banknote className="h-4 w-4" /> Contador de efectivo CUP</h3><p className="text-xs text-muted-foreground">Introduce la cantidad de billetes recibidos. No se aceptan billetes de 50, 20 ni 10 CUP.</p></div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{DENOMINATIONS.map((denomination) => <div key={denomination} className="space-y-1"><Label className="text-xs">{formatNumber(denomination)} CUP</Label><Input aria-label={"Cantidad de billetes de " + denomination} type="number" min="0" step="1" value={cashCounts[String(denomination)] ?? ""} onChange={(event) => setCashCounts((current) => ({ ...current, [String(denomination)]: event.target.value }))} placeholder="0" /></div>)}</div>
                    <div className="flex justify-between text-sm"><span>Efectivo recibido</span><strong>{formatMoney(received, "CUP")}</strong></div>
                  </div> : <div className="space-y-2"><Label>Efectivo USD recibido</Label><Input type="number" min="0" step="0.01" value={usdReceived} onChange={(event) => setUsdReceived(event.target.value)} /></div>}
                  {changeDue > 0 && currency === "CUP" && <div className="rounded-lg border border-warning/50 p-3 space-y-3">
                    <div><h3 className="font-semibold">Desglose del cambio</h3><p className="text-xs text-muted-foreground">Indica exactamente el efectivo que entregarás; no se presume que haya cambio disponible.</p></div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{DENOMINATIONS.map((denomination) => <div key={denomination} className="space-y-1"><Label className="text-xs">{formatNumber(denomination)} CUP</Label><Input aria-label={"Billetes de cambio de " + denomination} type="number" min="0" step="1" value={changeCounts[String(denomination)] ?? ""} onChange={(event) => setChangeCounts((current) => ({ ...current, [String(denomination)]: event.target.value }))} placeholder="0" /></div>)}</div>
                    <div className="flex justify-between text-sm"><span>Cambio que debe entregarse</span><strong>{formatMoney(changeDue, "CUP")}</strong></div><div className="flex justify-between text-sm"><span>Cambio desglosado</span><strong>{formatMoney(declaredChange, "CUP")}</strong></div>
                  </div>}
                </div>
                <div className="h-fit space-y-3 rounded-lg bg-muted/50 p-4">
                  <div className="flex justify-between text-sm"><span>Subtotal</span><strong>{formatMoney(subtotal, currency)}</strong></div>
                  <div className="flex justify-between text-sm"><span>Descuento</span><strong>{formatMoney(safeDiscount, currency)}</strong></div>
                  <div className="flex justify-between border-t pt-3"><span className="font-semibold">Total</span><strong className="text-xl">{formatMoney(total, currency)}</strong></div>
                  <div className="flex justify-between text-sm"><span>Pagado</span><strong>{formatMoney(paidAmount, currency)}</strong></div>
                  <div className="flex justify-between text-sm"><span>Saldo pendiente</span><strong className={total - paidAmount > 0 ? "text-warning" : "text-success"}>{formatMoney(total - paidAmount, currency)}</strong></div>
                  <p className="text-xs text-muted-foreground">El crédito solo se admite para clientes mayoristas registrados. Los minoristas deben pagar el total.</p>
                  <Button className="w-full" type="submit" disabled={!boxId || !lines.length || (currency === "CUP" && changeDue > 0 && declaredChange !== changeDue) || (currency === "USD" && (changeDue > 0 || state.currentRate <= 0))}>Confirmar venta</Button>
                  <Button className="w-full" type="button" variant="outline" onClick={() => { setShowForm(false); resetForm(); }}>Cancelar</Button>
                </div>
              </div>
            </form>
          )}
        </CardContent>
      </Card>}

      <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} className="bg-card pl-9" placeholder="Buscar por referencia, cliente o responsable…" aria-label="Buscar ventas" /></div>
      {filteredSales.length === 0 ? <EmptyState title={query ? "No hay ventas coincidentes" : "Todavía no hay ventas"} description={query ? "Prueba con otra búsqueda." : "Las ventas confirmadas aparecerán aquí con sus importes, cobros y saldos."} action={!query ? <Button onClick={() => setShowForm(true)}><Plus className="h-4 w-4" /> Registrar primera venta</Button> : undefined} /> : (
        <TableShell><table className="w-full min-w-[900px] text-sm">
          <thead className="bg-muted/60 text-left text-xs text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Fecha / referencia</th><th className="px-4 py-3 font-medium">Cliente</th><th className="px-4 py-3 font-medium">Tipo</th><th className="px-4 py-3 text-right font-medium">Total</th><th className="px-4 py-3 text-right font-medium">Pagado</th><th className="px-4 py-3 text-right font-medium">Saldo</th><th className="px-4 py-3 font-medium">Desglose efectivo</th><th className="px-4 py-3 font-medium">Responsable</th><th className="px-4 py-3 font-medium">Estado</th></tr></thead>
          <tbody>{filteredSales.map((sale) => <tr key={sale.id} className="border-t"><td className="px-4 py-3"><p className="font-medium">{formatDate(sale.date)}</p><p className="text-xs text-muted-foreground">{sale.id.slice(-8)}</p></td><td className="px-4 py-3">{sale.clientName}</td><td className="px-4 py-3">{sale.type === "mayorista" ? "Mayorista" : "Al detalle"}</td><td className="px-4 py-3 text-right tabular-nums">{formatMoney(sale.total, sale.currency)}</td><td className="px-4 py-3 text-right tabular-nums">{formatMoney(sale.paidAmount, sale.currency)}</td><td className="px-4 py-3 text-right tabular-nums">{formatMoney(sale.balance, sale.currency)}</td><td className="px-4 py-3">{sale.currency === "CUP" && sale.cashTender ? <details className="min-w-36"><summary className="cursor-pointer text-primary">Ver billetes</summary><div className="mt-2 space-y-1 text-xs"><p className="font-medium">Recibido: {formatMoney(breakdownTotal(sale.cashTender), "CUP")}</p>{Object.entries(sale.cashTender).map(([denomination, count]) => <p key={"in-" + denomination}>{formatNumber(Number(denomination))} × {count}</p>)}<p className="mt-2 font-medium">Cambio: {formatMoney(breakdownTotal(sale.cashChange), "CUP")}</p>{Object.entries(sale.cashChange ?? {}).map(([denomination, count]) => <p key={"out-" + denomination}>{formatNumber(Number(denomination))} × {count}</p>)}</div></details> : "—"}</td><td className="px-4 py-3">{sale.createdBy}</td><td className="px-4 py-3"><Badge variant={sale.status === "confirmada" ? "default" : "secondary"}>{sale.status}</Badge></td></tr>)}</tbody>
        </table></TableShell>
      )}
    </div>
  );
}
