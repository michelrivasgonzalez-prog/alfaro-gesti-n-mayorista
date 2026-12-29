import { DEFAULT_BOX_ID, LOCAL_USER } from "./demo-data";
import type {
  AppState,
  CashCount,
  CashMovement,
  CashMovementType,
  Client,
  ClientPayment,
  Currency,
  Expense,
  GoodsEntry,
  Order,
  OrderStatus,
  Product,
  Sale,
  SaleType,
  Supplier,
  SupplierPayment,
} from "./types";

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function nowISO(): string {
  return new Date().toISOString();
}

function clone(state: AppState): AppState {
  return structuredClone(state);
}

function requiredProduct(state: AppState, productId: string): Product {
  const product = state.products.find((item) => item.id === productId);
  if (!product) throw new Error("Selecciona un producto válido.");
  return product;
}

function requiredBox(state: AppState, boxId: string) {
  const box = state.cashBoxes.find((item) => item.id === boxId && item.active);
  if (!box) throw new Error("Selecciona una caja activa.");
  return box;
}

function rateFor(state: AppState, currency: Currency): number {
  if (currency === "CUP") return 1;
  if (state.currentRate <= 0) {
    throw new Error("Configura la tasa USD→CUP antes de operar en USD.");
  }
  return state.currentRate;
}

function validateQuantity(product: Product, quantity: number): void {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error("La cantidad debe ser mayor que cero.");
  }
  if (!product.allowFraction && !Number.isInteger(quantity)) {
    throw new Error(
      `${product.name} no admite fraccionar la presentación ${product.presentation}.`,
    );
  }
}

function newMovement(input: {
  boxId: string;
  date: string;
  currency: Currency;
  exchangeRate: number;
  type: CashMovementType;
  direction: "entrada" | "salida";
  amount: number;
  description: string;
  originType: CashMovement["originType"];
  originId: string | null;
  createdBy: string;
}): CashMovement {
  return {
    id: makeId("mov"),
    ...input,
    createdAt: nowISO(),
    reversedBy: null,
  };
}

export interface ProductInput {
  name: string;
  category: string;
  presentation: string;
  baseUnit: string;
  unitsPerPresentation: number;
  allowFraction: boolean;
  priceWholesaleCUP: number;
  priceRetailCUP: number | null;
  supplierId: string | null;
  minStockPresentations: number;
  openingStock: number;
  averageCostCUP: number;
}

export function addProduct(state: AppState, input: ProductInput): AppState {
  if (!input.name.trim()) throw new Error("Escribe el nombre del producto.");
  if (input.unitsPerPresentation <= 0) {
    throw new Error("La equivalencia base debe ser mayor que cero.");
  }
  if (input.openingStock < 0 || input.averageCostCUP < 0) {
    throw new Error("El stock y el costo no pueden ser negativos.");
  }
  if (!input.allowFraction && !Number.isInteger(input.openingStock)) {
    throw new Error("El stock inicial debe ser una presentación completa.");
  }
  const next = clone(state);
  const product: Product = {
    id: makeId("prod"),
    name: input.name.trim(),
    category: input.category.trim() || "Sin categoría",
    presentation: input.presentation.trim() || "unidad",
    baseUnit: input.baseUnit.trim() || "unidad",
    unitsPerPresentation: input.unitsPerPresentation,
    allowFraction: input.allowFraction,
    stockPresentations: input.openingStock,
    averageCostCUP: input.averageCostCUP,
    priceWholesaleCUP: input.priceWholesaleCUP,
    priceRetailCUP: input.priceRetailCUP,
    supplierId: input.supplierId,
    minStockPresentations: input.minStockPresentations,
    active: true,
    createdAt: nowISO(),
  };
  next.products.push(product);
  return next;
}

export function addSupplier(
  state: AppState,
  input: Pick<Supplier, "name" | "phone" | "notes">,
): AppState {
  if (!input.name.trim()) throw new Error("Escribe el nombre del proveedor.");
  const next = clone(state);
  next.suppliers.push({
    id: makeId("sup"),
    name: input.name.trim(),
    phone: input.phone.trim(),
    notes: input.notes.trim(),
    createdAt: nowISO(),
  });
  return next;
}

export function addClient(
  state: AppState,
  input: Pick<Client, "name" | "type" | "phone" | "notes">,
): AppState {
  if (!input.name.trim()) throw new Error("Escribe el nombre del cliente.");
  const next = clone(state);
  next.clients.push({
    id: makeId("cli"),
    name: input.name.trim(),
    type: input.type,
    phone: input.phone.trim(),
    notes: input.notes.trim(),
    createdAt: nowISO(),
  });
  return next;
}

export interface EntryInput {
  supplierId: string;
  date: string;
  currency: Currency;
  paidAmount: number;
  boxId: string;
  notes: string;
  createdBy: string;
  lines: Array<{ productId: string; quantity: number; unitCost: number }>;
}

export function commitEntry(
  state: AppState,
  input: EntryInput,
): { state: AppState; id: string } {
  const supplier = state.suppliers.find((item) => item.id === input.supplierId);
  if (!supplier) throw new Error("Selecciona un proveedor.");
  if (!input.lines.length) throw new Error("Agrega al menos una línea de producto.");
  if (!Number.isFinite(new Date(input.date).getTime())) throw new Error("Indica una fecha válida para la entrada.");
  if (!Number.isFinite(input.paidAmount)) throw new Error("El importe abonado no es válido.");
  requiredBox(state, input.boxId);
  const exchangeRate = rateFor(state, input.currency);
  const next = clone(state);
  const entryId = makeId("ent");
  const lines = input.lines.map((line) => {
    const product = requiredProduct(state, line.productId);
    if (!product.active) throw new Error(product.name + " está inactivo y no puede recibir entradas.");
    validateQuantity(product, line.quantity);
    if (!Number.isFinite(line.unitCost) || line.unitCost < 0) throw new Error("El costo unitario debe ser un número válido igual o mayor que cero.");
    const unitCostCUP = round2(line.unitCost * exchangeRate);
    const current = next.products.find((item) => item.id === product.id);
    if (!current) throw new Error("El producto no existe.");
    const oldValue = current.stockPresentations * current.averageCostCUP;
    const newValue = line.quantity * unitCostCUP;
    const newStock = current.stockPresentations + line.quantity;
    current.averageCostCUP = newStock > 0 ? round2((oldValue + newValue) / newStock) : 0;
    current.stockPresentations = newStock;
    return {
      productId: product.id,
      quantity: line.quantity,
      unitCost: line.unitCost,
      unitCostCUP,
      total: round2(line.quantity * line.unitCost),
    };
  });
  const total = round2(lines.reduce((sum, line) => sum + line.total, 0));
  if (!Number.isFinite(total) || total <= 0) throw new Error("El total de la entrada debe ser mayor que cero.");
  const paidAmount = round2(input.paidAmount);
  if (paidAmount < 0 || paidAmount > total) {
    throw new Error("El importe abonado debe estar entre cero y el total.");
  }
  const entry: GoodsEntry = {
    id: entryId,
    supplierId: supplier.id,
    date: input.date,
    currency: input.currency,
    exchangeRate,
    lines,
    total,
    paidAmount,
    balance: round2(total - paidAmount),
    notes: input.notes.trim(),
    status: "confirmada",
    createdBy: input.createdBy || LOCAL_USER,
    createdAt: nowISO(),
  };
  next.entries.push(entry);
  if (paidAmount > 0) {
    const payment: SupplierPayment = {
      id: makeId("pagsup"),
      supplierId: supplier.id,
      date: input.date,
      currency: input.currency,
      amount: paidAmount,
      boxId: input.boxId,
      allocations: [{ documentId: entryId, amount: paidAmount }],
      notes: "Abono registrado al confirmar la entrada.",
      createdBy: input.createdBy || LOCAL_USER,
      createdAt: nowISO(),
    };
    next.supplierPayments.push(payment);
    next.cashMovements.push(
      newMovement({
        boxId: input.boxId,
        date: input.date,
        currency: input.currency,
        exchangeRate,
        type: "pago_proveedor",
        direction: "salida",
        amount: paidAmount,
        description: `Abono a ${supplier.name} por entrada ${entryId.slice(-6)}`,
        originType: "entrada",
        originId: entryId,
        createdBy: input.createdBy || LOCAL_USER,
      }),
    );
  }
  return { state: next, id: entryId };
}

export interface SaleInput {
  date: string;
  type: SaleType;
  clientId: string | null;
  clientName?: string;
  currency: Currency;
  exchangeRate?: number;
  paidAmount: number;
  discount: number;
  boxId: string;
  orderId: string | null;
  createdBy: string;
  lines: Array<{ productId: string; quantity: number; unitPrice: number }>;
  cashTender?: Record<string, number>;
  cashChange?: Record<string, number>;
}

export function commitSale(
  state: AppState,
  input: SaleInput,
): { state: AppState; id: string } {
  if (!input.lines.length) throw new Error("Agrega al menos un producto a la venta.");
  requiredBox(state, input.boxId);
  const client = input.clientId
    ? state.clients.find((item) => item.id === input.clientId)
    : null;
  if (input.clientId && !client) throw new Error("Selecciona un cliente válido.");
  const exchangeRate = input.exchangeRate ?? rateFor(state, input.currency);
  if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) throw new Error("La tasa de cambio de la operación no es válida.");
  const next = clone(state);
  const saleId = makeId("ven");
  let subtotal = 0;
  let costCUP = 0;
  const lines = input.lines.map((line) => {
    const product = requiredProduct(state, line.productId);
    validateQuantity(product, line.quantity);
    if (!Number.isFinite(line.unitPrice) || line.unitPrice < 0) throw new Error("El precio debe ser un número válido igual o mayor que cero.");
    const current = next.products.find((item) => item.id === product.id);
    if (!current) throw new Error("El producto no existe.");
    if (!product.active) throw new Error(`${product.name} está inactivo y no puede venderse.`);
    const reservedElsewhere = state.orders
      .filter((order) =>
        order.id !== input.orderId &&
        (order.status === "confirmado" || order.status === "parcial"),
      )
      .reduce((sum, order) => {
        const reservedLine = order.lines.find((item) => item.productId === product.id);
        return sum + (reservedLine ? Math.max(0, reservedLine.quantity - reservedLine.deliveredQuantity) : 0);
      }, 0);
    const available = round2(current.stockPresentations - reservedElsewhere);
    if (!next.settings.allowNegativeStock && available < line.quantity) {
      throw new Error(`Stock disponible insuficiente para ${product.name}: ${available} ${product.presentation}(s) disponibles; ${reservedElsewhere} reservadas.`);
    }
    current.stockPresentations = round2(current.stockPresentations - line.quantity);
    const total = round2(line.quantity * line.unitPrice);
    const lineCostCUP = round2(line.quantity * current.averageCostCUP);
    subtotal += total;
    costCUP += lineCostCUP;
    return {
      productId: product.id,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      unitCostCUP: current.averageCostCUP,
      total,
      costCUP: lineCostCUP,
    };
  });
  subtotal = round2(subtotal);
  const discount = round2(input.discount);
  if (!Number.isFinite(discount) || discount < 0 || discount > subtotal) {
    throw new Error("El descuento debe estar entre cero y el subtotal.");
  }
  const total = round2(subtotal - discount);
  const paidAmount = round2(input.paidAmount);
  if (!Number.isFinite(paidAmount) || paidAmount < 0 || paidAmount > total) {
    throw new Error("El cobro debe estar entre cero y el total de la venta.");
  }
  const validateBills = (breakdown: Record<string, number> | undefined, label: string) => {
    if (!breakdown) return 0;
    const accepted = new Set(["20000", "10000", "5000", "2000", "1000", "500", "200", "100"]);
    return Object.entries(breakdown).reduce((sum, [denomination, count]) => {
      if (!accepted.has(denomination)) throw new Error(`Billete no aceptado en ${label}: ${denomination} CUP.`);
      if (!Number.isInteger(count) || count < 0) throw new Error(`Cantidad de billetes no válida en ${label}.`);
      return sum + Number(denomination) * count;
    }, 0);
  };
  if (input.currency === "CUP" && (input.cashTender || input.cashChange)) {
    const received = validateBills(input.cashTender, "el efectivo recibido");
    const change = validateBills(input.cashChange, "el cambio");
    if (round2(received - change) !== paidAmount) {
      throw new Error("El efectivo recibido menos el cambio debe coincidir con el importe cobrado.");
    }
  }
  const balance = round2(total - paidAmount);
  if (
    balance > 0 &&
    (input.type !== "mayorista" || !client || client.type !== "mayorista")
  ) {
    throw new Error(
      "El crédito solo está disponible para clientes mayoristas registrados.",
    );
  }
  if (input.orderId) {
    const order = next.orders.find((item) => item.id === input.orderId);
    if (!order || (order.status !== "confirmado" && order.status !== "parcial")) {
      throw new Error("El pedido debe estar confirmado y tener una entrega pendiente.");
    }
    for (const line of lines) {
      const orderLine = order.lines.find((item) => item.productId === line.productId);
      if (!orderLine) throw new Error("La venta contiene productos fuera del pedido.");
      const remaining = orderLine.quantity - orderLine.deliveredQuantity;
      if (line.quantity > remaining) {
        throw new Error("La entrega supera la cantidad pendiente del pedido.");
      }
      orderLine.deliveredQuantity = round2(
        orderLine.deliveredQuantity + line.quantity,
      );
    }
    const fullyDelivered = order.lines.every(
      (line) => line.deliveredQuantity >= line.quantity,
    );
    order.status = fullyDelivered ? "entregado" : "parcial";
    order.saleIds.push(saleId);
  }
  const sale: Sale = {
    id: saleId,
    date: input.date,
    type: input.type,
    clientId: client?.id ?? null,
    clientName: client?.name ?? (input.clientName?.trim() || "Cliente predeterminado"),
    currency: input.currency,
    exchangeRate,
    lines,
    subtotal,
    discount,
    total,
    totalCUP: round2(total * exchangeRate),
    costCUP: round2(costCUP),
    paidAmount,
    balance,
    orderId: input.orderId,
    status: "confirmada",
    createdBy: input.createdBy || LOCAL_USER,
    createdAt: nowISO(),
    ...(input.cashTender ? { cashTender: { ...input.cashTender } } : {}),
    ...(input.cashChange ? { cashChange: { ...input.cashChange } } : {}),
  };
  next.sales.push(sale);
  if (paidAmount > 0) {
    next.cashMovements.push(
      newMovement({
        boxId: input.boxId,
        date: input.date,
        currency: input.currency,
        exchangeRate,
        type: "venta",
        direction: "entrada",
        amount: paidAmount,
        description: `Cobro de venta ${saleId.slice(-6)} · ${sale.clientName}`,
        originType: "venta",
        originId: saleId,
        createdBy: input.createdBy || LOCAL_USER,
      }),
    );
  }
  return { state: next, id: saleId };
}

export interface OrderInput {
  date: string;
  clientId: string | null;
  clientName: string;
  saleType: SaleType;
  currency: Currency;
  notes: string;
  createdBy: string;
  lines: Array<{ productId: string; quantity: number; unitPrice: number }>;
}

export function commitOrder(
  state: AppState,
  input: OrderInput,
): { state: AppState; id: string } {
  if (!input.lines.length) throw new Error("Agrega al menos un producto al pedido.");
  const client = input.clientId
    ? state.clients.find((item) => item.id === input.clientId)
    : null;
  if (input.clientId && !client) throw new Error("Selecciona un cliente válido.");
  const clientName = client?.name ?? input.clientName.trim();
  if (!clientName) throw new Error("Escribe un nombre o usa Cliente predeterminado.");
  const uniqueProducts = new Set(input.lines.map((line) => line.productId));
  if (uniqueProducts.size !== input.lines.length) {
    throw new Error("No repitas el mismo producto en varias líneas del pedido.");
  }
  const exchangeRate = rateFor(state, input.currency);
  const next = clone(state);
  const orderId = makeId("ped");
  const lines = input.lines.map((line) => {
    const product = requiredProduct(state, line.productId);
    validateQuantity(product, line.quantity);
    if (line.unitPrice < 0) throw new Error("El precio no puede ser negativo.");
    return {
      productId: product.id,
      quantity: line.quantity,
      deliveredQuantity: 0,
      unitPrice: line.unitPrice,
    };
  });
  const order: Order = {
    id: orderId,
    date: input.date,
    clientId: client?.id ?? null,
    clientName,
    saleType: input.saleType,
    currency: input.currency,
    exchangeRate,
    lines,
    notes: input.notes.trim(),
    status: "pendiente",
    saleIds: [],
    createdBy: input.createdBy || LOCAL_USER,
    createdAt: nowISO(),
  };
  next.orders.push(order);
  return { state: next, id: orderId };
}

export function updateOrderStatus(
  state: AppState,
  orderId: string,
  status: Extract<OrderStatus, "confirmado" | "cancelado">,
): AppState {
  const next = clone(state);
  const order = next.orders.find((item) => item.id === orderId);
  if (!order) throw new Error("El pedido no existe.");
  if (order.status === "entregado") {
    throw new Error("Un pedido entregado no puede cambiar de estado.");
  }
  if (order.status === "parcial" && status === "confirmado") {
    throw new Error("Un pedido parcialmente entregado no puede volver a confirmarse.");
  }
  if (status === "confirmado") {
    for (const line of order.lines) {
      const product = requiredProduct(state, line.productId);
      const reservedByOthers = state.orders
        .filter((item) => item.id !== order.id && (item.status === "confirmado" || item.status === "parcial"))
        .reduce((sum, item) => {
          const match = item.lines.find((entry) => entry.productId === line.productId);
          return sum + (match ? Math.max(0, match.quantity - match.deliveredQuantity) : 0);
        }, 0);
      const available = round2(product.stockPresentations - reservedByOthers);
      const requested = line.quantity - line.deliveredQuantity;
      if (!next.settings.allowNegativeStock && available < requested) {
        throw new Error(`No se puede confirmar el pedido: ${product.name} tiene ${available} ${product.presentation}(s) disponibles y se necesitan ${requested}.`);
      }
    }
  }
  order.status = status;
  return next;
}

export function deliverOrder(
  state: AppState,
  input: {
    orderId: string;
    quantities: Record<string, number>;
    paidAmount: number;
    discount: number;
    boxId: string;
    date: string;
    createdBy: string;
    cashTender?: Record<string, number>;
    cashChange?: Record<string, number>;
  },
): { state: AppState; id: string } {
  const order = state.orders.find((item) => item.id === input.orderId);
  if (!order) throw new Error("El pedido no existe.");
  const lines = order.lines.flatMap((line) => {
    const quantity = input.quantities[line.productId] ?? 0;
    if (quantity <= 0) return [];
    return [
      {
        productId: line.productId,
        quantity,
        unitPrice: line.unitPrice,
      },
    ];
  });
  if (!lines.length) throw new Error("Indica al menos una cantidad a entregar.");
  return commitSale(state, {
    date: input.date,
    type: order.saleType,
    clientId: order.clientId,
    currency: order.currency,
    exchangeRate: order.exchangeRate,
    paidAmount: input.paidAmount,
    discount: input.discount,
    boxId: input.boxId,
    orderId: order.id,
    createdBy: input.createdBy,
    lines,
    ...(input.cashTender ? { cashTender: input.cashTender } : {}),
    ...(input.cashChange ? { cashChange: input.cashChange } : {}),
  });
}

export function registerClientPayment(
  state: AppState,
  input: {
    clientId: string;
    saleId: string;
    amount: number;
    boxId: string;
    date: string;
    notes: string;
    createdBy: string;
  },
): AppState {
  const next = clone(state);
  const client = next.clients.find((item) => item.id === input.clientId);
  const sale = next.sales.find((item) => item.id === input.saleId);
  if (!client || !sale || sale.clientId !== client.id) {
    throw new Error("La venta no pertenece al cliente seleccionado.");
  }
  if (sale.status !== "confirmada") throw new Error("La venta está anulada.");
  const amount = round2(input.amount);
  if (amount <= 0 || amount > sale.balance) {
    throw new Error("El abono debe ser mayor que cero y no superar el saldo.");
  }
  requiredBox(next, input.boxId);
  sale.paidAmount = round2(sale.paidAmount + amount);
  sale.balance = round2(sale.balance - amount);
  const payment: ClientPayment = {
    id: makeId("pagcli"),
    clientId: client.id,
    date: input.date,
    currency: sale.currency,
    amount,
    boxId: input.boxId,
    allocations: [{ documentId: sale.id, amount }],
    notes: input.notes.trim(),
    createdBy: input.createdBy || LOCAL_USER,
    createdAt: nowISO(),
  };
  next.clientPayments.push(payment);
  next.cashMovements.push(
    newMovement({
      boxId: input.boxId,
      date: input.date,
      currency: sale.currency,
      exchangeRate: sale.exchangeRate,
      type: "abono_cliente",
      direction: "entrada",
      amount,
      description: `Abono de ${client.name} a venta ${sale.id.slice(-6)}`,
      originType: "cliente",
      originId: payment.id,
      createdBy: input.createdBy || LOCAL_USER,
    }),
  );
  return next;
}

export function registerSupplierPayment(
  state: AppState,
  input: {
    supplierId: string;
    entryId: string;
    amount: number;
    boxId: string;
    date: string;
    notes: string;
    createdBy: string;
  },
): AppState {
  const next = clone(state);
  const supplier = next.suppliers.find((item) => item.id === input.supplierId);
  const entry = next.entries.find((item) => item.id === input.entryId);
  if (!supplier || !entry || entry.supplierId !== supplier.id) {
    throw new Error("La entrada no pertenece al proveedor seleccionado.");
  }
  if (entry.status !== "confirmada") throw new Error("La entrada está anulada.");
  if (!Number.isFinite(input.amount)) throw new Error("El importe del pago no es válido.");
  const amount = round2(input.amount);
  if (amount <= 0 || amount > entry.balance) {
    throw new Error("El pago debe ser mayor que cero y no superar el saldo.");
  }
  requiredBox(next, input.boxId);
  entry.paidAmount = round2(entry.paidAmount + amount);
  entry.balance = round2(entry.balance - amount);
  const payment: SupplierPayment = {
    id: makeId("pagsup"),
    supplierId: supplier.id,
    date: input.date,
    currency: entry.currency,
    amount,
    boxId: input.boxId,
    allocations: [{ documentId: entry.id, amount }],
    notes: input.notes.trim(),
    createdBy: input.createdBy || LOCAL_USER,
    createdAt: nowISO(),
  };
  next.supplierPayments.push(payment);
  next.cashMovements.push(
    newMovement({
      boxId: input.boxId,
      date: input.date,
      currency: entry.currency,
      exchangeRate: entry.exchangeRate,
      type: "pago_proveedor",
      direction: "salida",
      amount,
      description: `Pago a ${supplier.name} por entrada ${entry.id.slice(-6)}`,
      originType: "proveedor",
      originId: payment.id,
      createdBy: input.createdBy || LOCAL_USER,
    }),
  );
  return next;
}

export function registerExpense(
  state: AppState,
  input: {
    date: string;
    category: string;
    description: string;
    currency: Currency;
    amount: number;
    boxId: string;
    createdBy: string;
  },
): AppState {
  if (!input.description.trim()) throw new Error("Describe el gasto.");
  if (input.amount <= 0) throw new Error("El gasto debe ser mayor que cero.");
  requiredBox(state, input.boxId);
  const exchangeRate = rateFor(state, input.currency);
  const next = clone(state);
  const expenseId = makeId("gas");
  const expense: Expense = {
    id: expenseId,
    date: input.date,
    category: input.category.trim() || "General",
    description: input.description.trim(),
    currency: input.currency,
    exchangeRate,
    amount: round2(input.amount),
    amountCUP: round2(input.amount * exchangeRate),
    boxId: input.boxId,
    createdBy: input.createdBy || LOCAL_USER,
    createdAt: nowISO(),
  };
  next.expenses.push(expense);
  next.cashMovements.push(
    newMovement({
      boxId: input.boxId,
      date: input.date,
      currency: input.currency,
      exchangeRate,
      type: "gasto",
      direction: "salida",
      amount: expense.amount,
      description: `${expense.category}: ${expense.description}`,
      originType: "gasto",
      originId: expenseId,
      createdBy: input.createdBy || LOCAL_USER,
    }),
  );
  return next;
}

export function registerManualCashMovement(
  state: AppState,
  input: {
    date: string;
    type: Extract<CashMovementType, "apertura" | "retiro" | "ingreso" | "egreso" | "ajuste">;
    direction: "entrada" | "salida";
    currency: Currency;
    amount: number;
    boxId: string;
    description: string;
    createdBy: string;
  },
): AppState {
  if (input.amount <= 0) throw new Error("El importe debe ser mayor que cero.");
  if (!input.description.trim()) throw new Error("Escribe el motivo del movimiento.");
  requiredBox(state, input.boxId);
  const exchangeRate = input.currency === "CUP" ? 1 : state.currentRate;
  const next = clone(state);
  next.cashMovements.push(
    newMovement({
      boxId: input.boxId,
      date: input.date,
      currency: input.currency,
      exchangeRate,
      type: input.type,
      direction: input.direction,
      amount: round2(input.amount),
      description: input.description.trim(),
      originType: "manual",
      originId: null,
      createdBy: input.createdBy || LOCAL_USER,
    }),
  );
  return next;
}


export interface CashTransferInput {
  date: string;
  fromBoxId: string;
  toBoxId: string;
  currency: Currency;
  amount: number;
  description: string;
  createdBy: string;
}

/** Registra las dos caras del traslado en una sola operación, sin crear ingreso comercial. */
export function registerCashTransfer(state: AppState, input: CashTransferInput): AppState {
  if (input.fromBoxId === input.toBoxId) throw new Error("Elige dos cajas diferentes.");
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error("El importe del traslado debe ser mayor que cero.");
  if (!input.description.trim()) throw new Error("Describe el motivo del traslado.");
  requiredBox(state, input.fromBoxId);
  requiredBox(state, input.toBoxId);
  const available = getCashBalance(state, input.currency, input.fromBoxId);
  if (available < input.amount) throw new Error(`Saldo insuficiente en la caja de origen: ${available} ${input.currency} disponibles.`);
  const next = clone(state);
  const transferId = makeId("tras");
  const exchangeRate = input.currency === "CUP" ? 1 : state.currentRate;
  const common = {
    date: input.date,
    currency: input.currency,
    exchangeRate,
    type: "traslado" as const,
    amount: round2(input.amount),
    description: input.description.trim(),
    originType: "traslado" as const,
    originId: transferId,
    createdBy: input.createdBy || LOCAL_USER,
  };
  const outgoing = newMovement({ ...common, boxId: input.fromBoxId, direction: "salida" });
  const incoming = newMovement({ ...common, boxId: input.toBoxId, direction: "entrada" });
  outgoing.transferId = transferId;
  incoming.transferId = transferId;
  next.cashMovements.push(outgoing, incoming);
  return next;
}

/** Revierte movimientos manuales o traslados sin borrar el registro original. */
export function reverseCashMovement(state: AppState, movementId: string, reason: string, createdBy: string): AppState {
  const original = state.cashMovements.find((movement) => movement.id === movementId);
  if (!original) throw new Error("No se encontró el movimiento.");
  if (original.reversedBy) throw new Error("Este movimiento ya fue revertido.");
  if (original.originType !== "manual" && original.originType !== "traslado") {
    throw new Error("Este movimiento debe revertirse desde su operación de origen.");
  }
  if (!reason.trim()) throw new Error("Escribe el motivo de la reversión.");
  const originals = original.transferId
    ? state.cashMovements.filter((movement) => movement.transferId === original.transferId)
    : [original];
  if (originals.some((movement) => movement.reversedBy)) throw new Error("El traslado ya fue revertido total o parcialmente.");
  const next = clone(state);
  for (const movement of originals) {
    const reversal = newMovement({
      boxId: movement.boxId,
      date: nowISO(),
      currency: movement.currency,
      exchangeRate: movement.exchangeRate,
      type: movement.type,
      direction: movement.direction === "entrada" ? "salida" : "entrada",
      amount: movement.amount,
      description: `Reversión de ${movement.id}: ${reason.trim()}`,
      originType: movement.originType,
      originId: movement.originId,
      createdBy: createdBy || LOCAL_USER,
    });
    if (movement.transferId) reversal.transferId = `rev-${movement.transferId}`;
    next.cashMovements.push(reversal);
    const target = next.cashMovements.find((item) => item.id === movement.id);
    if (target) target.reversedBy = reversal.id;
  }
  return next;
}

export function recordCashCount(
  state: AppState,
  input: {
    boxId: string;
    date: string;
    currency: Currency;
    physicalAmount: number;
    billCounts?: Record<string, number>;
    notes: string;
    createdBy: string;
  },
): AppState {
  if (!Number.isFinite(input.physicalAmount) || input.physicalAmount < 0) throw new Error("El efectivo físico no puede ser negativo.");
  if (input.billCounts && Object.values(input.billCounts).some((count) => !Number.isInteger(count) || count < 0)) throw new Error("Las cantidades de billetes deben ser números enteros no negativos.");
  const expected = getCashBalance(state, input.currency, input.boxId);
  const next = clone(state);
  const count: CashCount = {
    id: makeId("arq"),
    boxId: input.boxId,
    date: input.date,
    currency: input.currency,
    expectedAmount: expected,
    physicalAmount: round2(input.physicalAmount),
    difference: round2(input.physicalAmount - expected),
    notes: input.notes.trim(),
    createdBy: input.createdBy || LOCAL_USER,
    createdAt: nowISO(),
    ...(input.billCounts ? { billCounts: { ...input.billCounts } } : {}),
  };
  next.cashCounts.push(count);
  return next;
}

export function updateExchangeRate(
  state: AppState,
  rate: number,
  notes: string,
): AppState {
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error("La tasa debe ser mayor que cero.");
  }
  const next = clone(state);
  const date = nowISO();
  next.currentRate = rate;
  next.exchangeRates.push({
    id: makeId("tasa"),
    rate,
    date,
    notes: notes.trim(),
    createdAt: date,
  });
  return next;
}

export function addCashBox(state: AppState, name: string): AppState {
  if (!name.trim()) throw new Error("Escribe el nombre de la gaveta.");
  const next = clone(state);
  next.cashBoxes.push({
    id: makeId("caja"),
    name: name.trim(),
    isDefault: false,
    active: true,
  });
  return next;
}

export function getCashBalance(
  state: AppState,
  currency: Currency,
  boxId = DEFAULT_BOX_ID,
): number {
  return round2(
    state.cashMovements
      .filter(
        (movement) =>
          movement.boxId === boxId &&
          movement.currency === currency &&
          !movement.reversedBy,
      )
      .reduce(
        (sum, movement) =>
          sum + (movement.direction === "entrada" ? movement.amount : -movement.amount),
        0,
      ),
  );
}

export function getInventoryValue(state: AppState): number {
  return round2(
    state.products.reduce(
      (sum, product) => sum + product.stockPresentations * product.averageCostCUP,
      0,
    ),
  );
}

export function getReceivables(state: AppState): Record<Currency, number> {
  const totals: Record<Currency, number> = { CUP: 0, USD: 0 };
  for (const sale of state.sales) {
    if (sale.status === "confirmada") totals[sale.currency] += sale.balance;
  }
  return { CUP: round2(totals.CUP), USD: round2(totals.USD) };
}

export function getPayables(state: AppState): Record<Currency, number> {
  const totals: Record<Currency, number> = { CUP: 0, USD: 0 };
  for (const entry of state.entries) {
    if (entry.status === "confirmada") totals[entry.currency] += entry.balance;
  }
  return { CUP: round2(totals.CUP), USD: round2(totals.USD) };
}

export function getLowStockProducts(state: AppState): Product[] {
  return state.products.filter(
    (product) => product.active && product.stockPresentations <= product.minStockPresentations,
  );
}

export function getClientBalance(
  state: AppState,
  clientId: string,
): Record<Currency, number> {
  const totals: Record<Currency, number> = { CUP: 0, USD: 0 };
  for (const sale of state.sales) {
    if (sale.clientId === clientId && sale.status === "confirmada") {
      totals[sale.currency] += sale.balance;
    }
  }
  return { CUP: round2(totals.CUP), USD: round2(totals.USD) };
}

export function getSupplierBalance(
  state: AppState,
  supplierId: string,
): Record<Currency, number> {
  const totals: Record<Currency, number> = { CUP: 0, USD: 0 };
  for (const entry of state.entries) {
    if (entry.supplierId === supplierId && entry.status === "confirmada") {
      totals[entry.currency] += entry.balance;
    }
  }
  return { CUP: round2(totals.CUP), USD: round2(totals.USD) };
}

export function getOrderRemaining(order: Order, productId: string): number {
  const line = order.lines.find((item) => item.productId === productId);
  return line ? round2(line.quantity - line.deliveredQuantity) : 0;
}
