import type { CashMovementType, Currency, OrderStatus } from "./types";

export function formatNumber(value: number, maximumFractionDigits = 2): string {
  return new Intl.NumberFormat("es-ES", {
    maximumFractionDigits,
    minimumFractionDigits: 0,
  }).format(value);
}

export function formatMoney(value: number, currency: Currency): string {
  return `${formatNumber(value)} ${currency}`;
}

export function formatCUP(value: number): string {
  return formatMoney(value, "CUP");
}

export function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isToday(value: string): boolean {
  return value.slice(0, 10) === todayISO();
}

export const orderStatusLabels: Record<OrderStatus, string> = {
  pendiente: "Pendiente",
  confirmado: "Confirmado",
  parcial: "Parcialmente entregado",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

export const movementTypeLabels: Record<CashMovementType, string> = {
  apertura: "Apertura",
  venta: "Cobro de venta",
  abono_cliente: "Abono de cliente",
  pago_proveedor: "Pago a proveedor",
  gasto: "Gasto",
  retiro: "Retiro",
  ingreso: "Ingreso manual",
  egreso: "Egreso manual",
  ajuste: "Ajuste",
};

export function currencySymbol(currency: Currency): string {
  return currency === "CUP" ? "$" : "US$";
}
