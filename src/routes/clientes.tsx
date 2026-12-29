import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type FormEvent } from "react";
import { Plus, Search, UserRound, Wallet, CreditCard, Phone, FileText } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, PageHeader, StatCard, TableShell, getErrorMessage } from "@/components/common";
import { formatDate, formatMoney, todayISO } from "@/lib/format";
import { getClientBalance } from "@/lib/business";
import { useBusiness } from "@/lib/store";
import type { ClientType, Currency } from "@/lib/types";

export const Route = createFileRoute("/clientes")({
  head: () => ({ meta: [
    { title: "Clientes · AlFaro Mayorista" },
    { name: "description", content: "Directorio de clientes, historial de compras y cuentas por cobrar." },
    { property: "og:title", content: "Clientes · AlFaro Mayorista" },
    { property: "og:description", content: "Fichas, saldos y abonos de clientes." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: ClientsPage,
});

function ClientsPage() {
  const { state, actions, currentUser } = useBusiness();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<ClientType>("mayorista");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [query, setQuery] = useState("");
  const [paymentClientId, setPaymentClientId] = useState<string | null>(null);
  const [paymentSaleId, setPaymentSaleId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentBoxId, setPaymentBoxId] = useState(state.cashBoxes.find((box) => box.isDefault && box.active)?.id ?? state.cashBoxes.find((box) => box.active)?.id ?? "");
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [paymentNotes, setPaymentNotes] = useState("");

  const clients = useMemo(() => [...state.clients].sort((a, b) => a.name.localeCompare(b.name, "es")), [state.clients]);
  const activeBoxes = state.cashBoxes.filter((box) => box.active);
  const filtered = clients.filter((client) => [client.name, client.phone, client.notes, client.type].join(" ").toLowerCase().includes(query.toLowerCase()));
  const balances = useMemo(() => clients.map((client) => ({ client, balance: getClientBalance(state, client.id) })), [clients, state]);
  const totals = balances.reduce((sum, item) => ({
    CUP: sum.CUP + item.balance.CUP,
    USD: sum.USD + item.balance.USD,
  }), { CUP: 0, USD: 0 });
  const paymentClient = clients.find((client) => client.id === paymentClientId) ?? null;
  const outstandingSales = state.sales.filter((sale) => sale.status === "confirmada" && sale.clientId === paymentClientId && sale.balance > 0);

  function resetForm() {
    setName("");
    setType("mayorista");
    setPhone("");
    setNotes("");
  }

  function submitClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      actions.addClient({ name, type, phone, notes });
      toast.success("Cliente registrado");
      setShowForm(false);
      resetForm();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  function openPayment(clientId: string) {
    const clientSales = state.sales.filter((sale) => sale.status === "confirmada" && sale.clientId === clientId && sale.balance > 0);
    if (!clientSales.length) {
      toast.info("Este cliente no tiene ventas pendientes de cobro.");
      return;
    }
    setPaymentClientId(clientId);
    setPaymentSaleId(clientSales[0]!.id);
    setPaymentAmount(String(clientSales[0]!.balance));
    setPaymentBoxId(activeBoxes.find((box) => box.isDefault)?.id ?? activeBoxes[0]?.id ?? "");
    setPaymentDate(todayISO());
    setPaymentNotes("");
  }

  function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentClient) return;
    try {
      const sale = outstandingSales.find((item) => item.id === paymentSaleId);
      if (!sale) throw new Error("Selecciona una venta pendiente válida.");
      actions.registerClientPayment({
        clientId: paymentClient.id,
        saleId: sale.id,
        amount: Number(paymentAmount),
        boxId: paymentBoxId,
        date: new Date(paymentDate + "T12:00:00.000Z").toISOString(),
        notes: paymentNotes,
        createdBy: currentUser,
      });
      toast.success("Abono registrado y entrada de efectivo contabilizada.");
      setPaymentClientId(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Clientes" description="Directorio, clasificación comercial, historial de ventas y cuentas por cobrar.">
        <Button onClick={() => setShowForm(true)}><Plus className="h-4 w-4" /> Nuevo cliente</Button>
      </PageHeader>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard title="Clientes registrados" value={String(clients.length)} icon={UserRound} />
        <StatCard title="Por cobrar · CUP" value={formatMoney(totals.CUP, "CUP")} icon={Wallet} tone={totals.CUP > 0 ? "warning" : "default"} />
        <StatCard title="Por cobrar · USD" value={formatMoney(totals.USD, "USD")} icon={CreditCard} tone={totals.USD > 0 ? "warning" : "default"} />
      </section>

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar cliente</DialogTitle>
            <DialogDescription>Los clientes mayoristas registrados pueden tener saldo a crédito. Los minoristas deben pagar sus compras completas.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitClient} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="client-name">Nombre o razón comercial *</Label><Input id="client-name" value={name} onChange={(event) => setName(event.target.value)} required autoFocus /></div>
            <div className="space-y-2"><Label>Clasificación *</Label><Select value={type} onValueChange={(value) => setType(value as ClientType)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="mayorista">Mayorista</SelectItem><SelectItem value="minorista">Minorista</SelectItem></SelectContent></Select></div>
            <div className="space-y-2"><Label htmlFor="client-phone">Teléfono</Label><Input id="client-phone" value={phone} onChange={(event) => setPhone(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="client-notes">Observaciones</Label><Textarea id="client-notes" value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} /></div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => { setShowForm(false); resetForm(); }}>Cancelar</Button><Button type="submit">Guardar cliente</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(paymentClient)} onOpenChange={(open) => { if (!open) setPaymentClientId(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Registrar abono</DialogTitle><DialogDescription>{paymentClient?.name} · Selecciona la deuda a la que se aplicará el pago.</DialogDescription></DialogHeader>
          {paymentClient && <form onSubmit={submitPayment} className="space-y-4">
            <div className="space-y-2"><Label>Venta pendiente</Label><Select value={paymentSaleId} onValueChange={(value) => { setPaymentSaleId(value); const sale = outstandingSales.find((item) => item.id === value); if (sale) setPaymentAmount(String(sale.balance)); }}><SelectTrigger><SelectValue placeholder="Seleccionar venta" /></SelectTrigger><SelectContent>{outstandingSales.map((sale) => <SelectItem key={sale.id} value={sale.id}>{sale.id.slice(-8)} · Saldo {formatMoney(sale.balance, sale.currency)}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label htmlFor="client-payment-amount">Importe del abono</Label><Input id="client-payment-amount" type="number" min="0.01" step="0.01" max={outstandingSales.find((sale) => sale.id === paymentSaleId)?.balance ?? undefined} value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} required /></div>
            <div className="space-y-2"><Label>Caja receptora</Label><Select value={paymentBoxId} onValueChange={setPaymentBoxId}><SelectTrigger><SelectValue placeholder="Seleccionar caja" /></SelectTrigger><SelectContent>{activeBoxes.map((box) => <SelectItem key={box.id} value={box.id}>{box.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label htmlFor="client-payment-date">Fecha</Label><Input id="client-payment-date" type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} required /></div>
            <div className="space-y-2"><Label htmlFor="client-payment-notes">Observaciones</Label><Textarea id="client-payment-notes" value={paymentNotes} onChange={(event) => setPaymentNotes(event.target.value)} rows={2} /></div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setPaymentClientId(null)}>Cancelar</Button><Button type="submit" disabled={!paymentBoxId}>Confirmar abono</Button></DialogFooter>
          </form>}
        </DialogContent>
      </Dialog>

      <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} className="bg-card pl-9" placeholder="Buscar cliente, teléfono o clasificación…" aria-label="Buscar clientes" /></div>

      {filtered.length === 0 ? <EmptyState title={query ? "No hay clientes coincidentes" : "Todavía no hay clientes"} description={query ? "Prueba con otro término." : "Registra clientes mayoristas y minoristas para asociar ventas, pagos y saldos."} action={!query ? <Button onClick={() => setShowForm(true)}><Plus className="h-4 w-4" /> Registrar primer cliente</Button> : undefined} /> : (
        <TableShell><table className="w-full min-w-[850px] text-sm">
          <thead className="bg-muted/60 text-left text-xs text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Cliente</th><th className="px-4 py-3 font-medium">Tipo</th><th className="px-4 py-3 font-medium">Contacto</th><th className="px-4 py-3 text-right font-medium">Saldo CUP</th><th className="px-4 py-3 text-right font-medium">Saldo USD</th><th className="px-4 py-3 font-medium">Acciones</th></tr></thead>
          <tbody>{filtered.map((client) => {
            const balance = getClientBalance(state, client.id);
            const hasDebt = balance.CUP > 0 || balance.USD > 0;
            return <tr key={client.id} className="border-t">
              <td className="px-4 py-3"><p className="font-medium">{client.name}</p>{client.notes && <p className="max-w-xs truncate text-xs text-muted-foreground">{client.notes}</p>}</td>
              <td className="px-4 py-3"><Badge variant={client.type === "mayorista" ? "default" : "secondary"}>{client.type === "mayorista" ? "Mayorista" : "Minorista"}</Badge></td>
              <td className="px-4 py-3 text-muted-foreground">{client.phone || "—"}</td>
              <td className="px-4 py-3 text-right tabular-nums">{formatMoney(balance.CUP, "CUP")}</td>
              <td className="px-4 py-3 text-right tabular-nums">{formatMoney(balance.USD, "USD")}</td>
              <td className="px-4 py-3"><Button size="sm" variant="outline" disabled={!hasDebt} onClick={() => openPayment(client.id)}><Wallet className="h-4 w-4" /> Registrar abono</Button></td>
            </tr>;
          })}</tbody>
        </table></TableShell>
      )}
    </div>
  );
}
