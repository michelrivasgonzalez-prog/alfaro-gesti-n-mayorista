import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeftRight, ArrowDownLeft, ArrowUpRight, ClipboardCheck, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader, SectionCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBusiness } from "@/lib/store";
import { getCashBalance } from "@/lib/business";
import type { Currency } from "@/lib/types";

export const Route = createFileRoute("/caja")({
  head: () => ({ meta: [{ title: "Tesorería · AlFaro Mayorista" }, { name: "description", content: "Control independiente de las dos cajas, movimientos y arqueos CUP/USD." }] }),
  component: TreasuryPage,
});

const currencies: Currency[] = ["CUP", "USD"];
function bundleSummary(notes: number) { const fullBundles = Math.floor(notes / 100); return { fullBundles, looseNotes: notes % 100, bands: Math.floor(fullBundles / 5), looseBundles: fullBundles % 5 }; }

function TreasuryPage() {
  const { state, actions, currentUser } = useBusiness();
  const [tab, setTab] = useState<"movimientos" | "traslados" | "arqueos">("movimientos");
  const [boxId, setBoxId] = useState("caja-2");
  const [currency, setCurrency] = useState<Currency>("CUP");
  const [direction, setDirection] = useState<"entrada" | "salida">("entrada");
  const [kind, setKind] = useState("ingreso");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [origin, setOrigin] = useState("Ventas de AlFaroCafé");
  const [fromBox, setFromBox] = useState("caja-2");
  const [toBox, setToBox] = useState("caja-1");
  const [physical, setPhysical] = useState("");
  const [notes, setNotes] = useState("");
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [date, setDate] = useState(new Date().toISOString().slice(0,16));
  const [reversalTarget, setReversalTarget] = useState<string | null>(null);
  const [reversalReason, setReversalReason] = useState("");
  const boxes = state.cashBoxes.filter((box) => box.active);
  const balance = (id: string, curr: Currency) => getCashBalance(state, curr, id);
  const movements = useMemo(() => [...state.cashMovements].sort((a,b) => b.date.localeCompare(a.date)), [state.cashMovements]);
  const cashCounts = useMemo(() => [...state.cashCounts].sort((a,b) => b.date.localeCompare(a.date)), [state.cashCounts]);
  const bills = currency === "CUP" ? [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10] : [100, 50, 20, 10, 5, 1];
  const totalCount = bills.reduce((sum, bill) => sum + bill * Number(counts[bill] || 0), 0);

  function saveMovement() {
    try {
      const value = Number(amount);
      actions.registerManualCashMovement({
        date: new Date(date).toISOString(), type: direction === "entrada" ? "ingreso" : kind === "retiro" ? "retiro" : "egreso",
        direction, currency, amount: value, boxId,
        description: direction === "entrada" ? `${origin}: ${description.trim()}` : description.trim(),
        createdBy: currentUser,
      });
      toast.success(direction === "entrada" ? "Entrada de efectivo registrada." : "Salida de efectivo registrada.");
      setAmount(""); setDescription("");
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo registrar el movimiento."); }
  }

  function saveTransfer() {
    try {
      actions.registerCashTransfer({ date: new Date(date).toISOString(), fromBoxId: fromBox, toBoxId: toBox, currency, amount: Number(amount), description, createdBy: currentUser });
      toast.success("Traslado registrado en ambas cajas.");
      setAmount(""); setDescription("");
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo registrar el traslado."); }
  }

  function saveReversal() {
    if (!reversalTarget) return;
    try {
      actions.reverseCashMovement(reversalTarget, reversalReason, currentUser);
      toast.success("Movimiento revertido y conservado en el historial.");
      setReversalTarget(null); setReversalReason("");
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo revertir el movimiento."); }
  }

  function saveCount() {
    try {
      if (bills.some((bill) => !Number.isInteger(Number(counts[bill] || 0)) || Number(counts[bill] || 0) < 0)) throw new Error("Las cantidades de billetes deben ser enteros no negativos.");
      const hasDenominationCount = bills.some((bill) => Number(counts[bill] || 0) > 0);
      if (!hasDenominationCount && physical.trim() === "") throw new Error("Introduce el efectivo físico o el conteo por denominaciones.");
      const value = hasDenominationCount ? totalCount : Number(physical);
      if (!Number.isFinite(value) || value < 0) throw new Error("El efectivo físico no es válido.");
      actions.recordCashCount({ boxId, date: new Date(date).toISOString(), currency, physicalAmount: value, billCounts: Object.fromEntries(Object.entries(counts).filter(([, count]) => Number(count) > 0).map(([bill, count]) => [bill, Number(count)])), notes, createdBy: currentUser });
      toast.success("Arqueo guardado. La diferencia queda registrada para revisión.");
      setPhysical(""); setNotes(""); setCounts({});
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo guardar el arqueo."); }
  }

  return <div className="space-y-6">
    <PageHeader title="Tesorería" description="Control del efectivo familiar y comercial. Las cajas y monedas se mantienen independientes." />
    <div className="grid gap-3 sm:grid-cols-2">
      {boxes.map((box) => <SectionCard key={box.id} title={box.name} description={box.id === "caja-1" ? "Reserva organizada · efectivo guardado" : "Movimiento diario · cobros y pagos"}>
        <div className="grid grid-cols-2 gap-3">
          {currencies.map((curr) => <div key={curr} className="rounded-lg bg-muted/50 p-3"><p className="text-xs text-muted-foreground">{curr}</p><p className="text-lg font-bold tabular-nums">{balance(box.id,curr).toLocaleString("es-ES",{maximumFractionDigits:2})}</p></div>)}
        </div>
      </SectionCard>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant={tab==="movimientos"?"default":"outline"} onClick={()=>setTab("movimientos")}><Wallet className="mr-2 h-4 w-4"/>Movimientos</Button>
      <Button variant={tab==="traslados"?"default":"outline"} onClick={()=>setTab("traslados")}><ArrowLeftRight className="mr-2 h-4 w-4"/>Traslados</Button>
      <Button variant={tab==="arqueos"?"default":"outline"} onClick={()=>setTab("arqueos")}><ClipboardCheck className="mr-2 h-4 w-4"/>Arqueos</Button>
    </div>
    {tab==="movimientos" && <SectionCard title="Registrar movimiento" description="Entradas externas y salidas de efectivo; no hace falta crear una venta mayorista.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div><Label>Caja</Label><select className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" value={boxId} onChange={e=>setBoxId(e.target.value)}>{boxes.map(box=><option key={box.id} value={box.id}>{box.name}</option>)}</select></div>
        <div><Label>Moneda</Label><select className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" value={currency} onChange={e=>setCurrency(e.target.value as Currency)}><option value="CUP">CUP</option><option value="USD">USD</option></select></div>
        <div><Label>Tipo</Label><select className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" value={direction} onChange={e=>setDirection(e.target.value as "entrada"|"salida")}><option value="entrada">Entrada de efectivo</option><option value="salida">Salida de efectivo</option></select></div>
        {direction==="entrada" && <div><Label>Procedencia</Label><select className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" value={origin} onChange={e=>setOrigin(e.target.value)}>{["Ventas de AlFaroCafé","Ventas mayoristas","Aporte familiar","Otros ingresos"].map(x=><option key={x}>{x}</option>)}</select></div>}
        {direction==="salida" && <div><Label>Clasificación</Label><select className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" value={kind} onChange={e=>setKind(e.target.value)}><option value="egreso">Pago / gasto</option><option value="retiro">Retiro personal</option></select></div>}
        <div><Label>Importe</Label><Input className="mt-1" type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00"/></div>
        <div><Label>Fecha y hora</Label><Input className="mt-1" type="datetime-local" value={date} onChange={e=>setDate(e.target.value)}/></div>
        <div className="sm:col-span-2"><Label>Descripción / concepto</Label><Input className="mt-1" value={description} onChange={e=>setDescription(e.target.value)} placeholder="Detalle del movimiento"/></div>
      </div>
      <Button className="mt-4" onClick={saveMovement}>{direction==="entrada"?<ArrowDownLeft className="mr-2 h-4 w-4"/>:<ArrowUpRight className="mr-2 h-4 w-4"/>}Registrar {direction==="entrada"?"entrada":"salida"}</Button>
    </SectionCard>}
    {tab==="traslados" && <SectionCard title="Trasladar efectivo entre cajas" description="Se registra una salida en la caja origen y una entrada en la caja destino. No cuenta como ingreso nuevo.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div><Label>Desde</Label><select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={fromBox} onChange={e=>setFromBox(e.target.value)}>{boxes.map(box=><option key={box.id} value={box.id}>{box.name}</option>)}</select></div>
        <div><Label>Hacia</Label><select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={toBox} onChange={e=>setToBox(e.target.value)}>{boxes.map(box=><option key={box.id} value={box.id}>{box.name}</option>)}</select></div>
        <div><Label>Moneda</Label><select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={currency} onChange={e=>setCurrency(e.target.value as Currency)}><option value="CUP">CUP</option><option value="USD">USD</option></select></div>
        <div><Label>Importe</Label><Input className="mt-1" type="number" min="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></div>
        <div><Label>Fecha y hora</Label><Input className="mt-1" type="datetime-local" value={date} onChange={e=>setDate(e.target.value)}/></div>
        <div><Label>Motivo</Label><Input className="mt-1" value={description} onChange={e=>setDescription(e.target.value)} placeholder="Traslado al cierre de jornada"/></div>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">Disponible en origen: {balance(fromBox,currency).toLocaleString("es-ES")} {currency}</p>
      <Button className="mt-4" onClick={saveTransfer}><ArrowLeftRight className="mr-2 h-4 w-4"/>Confirmar traslado</Button>
    </SectionCard>}
    {tab==="arqueos" && <SectionCard title="Arqueo de efectivo" description="Cuenta billetes por denominación o introduce directamente el efectivo físico. Las diferencias no se ajustan automáticamente.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div><Label>Caja</Label><select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={boxId} onChange={e=>setBoxId(e.target.value)}>{boxes.map(box=><option key={box.id} value={box.id}>{box.name}</option>)}</select></div>
        <div><Label>Moneda</Label><select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={currency} onChange={e=>setCurrency(e.target.value as Currency)}><option value="CUP">CUP</option><option value="USD">USD</option></select></div>
        <div><Label>Conteo físico manual</Label><Input className="mt-1" type="number" min="0" value={physical} onChange={e=>setPhysical(e.target.value)} placeholder="Opcional si cuentas billetes"/></div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {bills.map(bill=>{const n=Number(counts[bill]||0);const bundle=bundleSummary(n);return <div key={bill} className="rounded-lg border p-3"><Label>{bill.toLocaleString("es-ES")} {currency}</Label><Input className="mt-1" type="number" min="0" step="1" value={counts[bill]??""} onChange={e=>setCounts(prev=>({...prev,[bill]:e.target.value}))} placeholder="Cantidad de billetes"/><p className="mt-2 text-xs text-muted-foreground">{bundle.fullBundles} fajos completos · {bundle.looseNotes} sueltos</p><p className="text-xs text-muted-foreground">{bundle.bands} ligas de 5 fajos · {bundle.looseBundles} fajos sin ligar</p><p className="mt-1 text-sm font-medium">{(n*bill).toLocaleString("es-ES")} {currency}</p></div>})}
      </div>
      <div className="mt-4 rounded-lg bg-muted p-3 text-sm">Total contado: <strong>{totalCount.toLocaleString("es-ES")} {currency}</strong> · Saldo esperado: <strong>{balance(boxId,currency).toLocaleString("es-ES")} {currency}</strong></div>
      <div className="mt-3"><Label>Observaciones / incidencias</Label><Input className="mt-1" value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Explica cualquier diferencia"/></div>
      <Button className="mt-4" onClick={saveCount}><ClipboardCheck className="mr-2 h-4 w-4"/>Guardar arqueo</Button>
    </SectionCard>}
    <SectionCard title="Últimos movimientos" description="Entradas, salidas y traslados por caja, con moneda y responsable.">
      <div className="space-y-2">{movements.slice(0,30).map(movement=>{const box=boxes.find(item=>item.id===movement.boxId);return <div key={movement.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"><div className="min-w-0"><p className="font-medium">{movement.description}</p><p className="text-xs text-muted-foreground">{box?.name??"Caja"} · {new Date(movement.date).toLocaleString("es-ES")} · {movement.createdBy}</p></div><div className="text-right"><p className={movement.direction==="entrada"?"font-semibold text-emerald-700":"font-semibold text-destructive"}>{movement.direction==="entrada"?"+":"−"}{movement.amount.toLocaleString("es-ES")} {movement.currency}</p><p className="text-xs text-muted-foreground">{movement.type==="traslado"?"Traslado interno":movement.type}{movement.reversedBy?" · Revertido":""}</p>{!movement.reversedBy&&(movement.originType==="manual"||movement.originType==="traslado")&&<Button size="sm" variant="outline" className="mt-2" onClick={()=>{setReversalTarget(movement.id);setReversalReason("");}}>Revertir</Button>}</div></div>})}{movements.length===0&&<p className="py-6 text-center text-sm text-muted-foreground">Todavía no hay movimientos.</p>}</div>
    </SectionCard>
    {reversalTarget && <SectionCard title="Confirmar reversión" description="Se creará un movimiento compensatorio y el registro original permanecerá en el historial.">
      <p className="text-sm">La reversión no elimina ni modifica el movimiento original. En un traslado se revierten las dos caras.</p>
      <Label>Motivo obligatorio</Label>
      <Input className="mt-1" value={reversalReason} onChange={event=>setReversalReason(event.target.value)} placeholder="Explica por qué se revierte"/>
      <div className="mt-3 flex gap-2"><Button onClick={saveReversal} disabled={!reversalReason.trim()}>Confirmar reversión</Button><Button variant="outline" onClick={()=>{setReversalTarget(null);setReversalReason("");}}>Cancelar</Button></div>
    </SectionCard>}
    <SectionCard title="Historial de arqueos" description="Saldo esperado, efectivo contado, diferencia y desglose de billetes.">
      <div className="space-y-3">
        {cashCounts.slice(0,30).map((count) => {
          const box = boxes.find((item) => item.id === count.boxId);
          return <div key={count.id} className="rounded-lg border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="font-semibold">{box?.name ?? "Caja"} · {count.currency}</p><p className="text-xs text-muted-foreground">{new Date(count.date).toLocaleString("es-ES")} · {count.createdBy}</p></div>
              <p className={count.difference === 0 ? "font-semibold text-emerald-700" : "font-semibold text-amber-700"}>{count.difference > 0 ? "+" : ""}{count.difference.toLocaleString("es-ES")} {count.currency}</p>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-sm"><p>Esperado: <strong>{count.expectedAmount.toLocaleString("es-ES")}</strong></p><p>Contado: <strong>{count.physicalAmount.toLocaleString("es-ES")}</strong></p></div>
            {count.billCounts && <div className="mt-2 flex flex-wrap gap-2">{Object.entries(count.billCounts).filter(([, n]) => n > 0).map(([denomination, n]) => <span key={denomination} className="rounded bg-muted px-2 py-1 text-xs">{denomination} × {n}</span>)}</div>}
            {count.notes && <p className="mt-2 text-xs text-muted-foreground">Observaciones: {count.notes}</p>}
          </div>;
        })}
        {cashCounts.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Todavía no hay arqueos registrados.</p>}
      </div>
    </SectionCard>
  </div>;
}
