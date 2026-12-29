import { describe, expect, it } from "vitest";
import { commitOrder, commitSale, deliverOrder, getCashBalance, recordCashCount, registerCashTransfer, registerManualCashMovement, reverseCashMovement, updateOrderStatus } from "./business";
import { createDemoState } from "./demo-data";

function saleInput(state: ReturnType<typeof createDemoState>, quantity = 1) {
  const product = state.products[0]!;
  return {
    date: new Date().toISOString(),
    type: "detalle" as const,
    clientId: null,
    currency: "CUP" as const,
    paidAmount: product.priceWholesaleCUP * quantity,
    discount: 0,
    boxId: state.cashBoxes[0]!.id,
    orderId: null,
    createdBy: "Prueba",
    lines: [{ productId: product.id, quantity, unitPrice: product.priceWholesaleCUP }],
  };
}

describe("ventas e inventario reservado", () => {
  it("descuenta el inventario físico al confirmar una venta", () => {
    const state = createDemoState();
    const product = state.products[0]!;
    const result = commitSale(state, saleInput(state));
    expect(result.state.products.find((item) => item.id === product.id)?.stockPresentations).toBe(product.stockPresentations - 1);
    expect(result.state.sales).toHaveLength(state.sales.length + 1);
  });

  it("impide vender unidades comprometidas por un pedido confirmado", () => {
    const state = createDemoState();
    const product = state.products[0]!;
    const order = commitOrder(state, {
      date: new Date().toISOString(),
      clientId: null,
      clientName: "Cliente de prueba",
      saleType: "mayorista",
      currency: "CUP",
      notes: "",
      createdBy: "Prueba",
      lines: [{ productId: product.id, quantity: product.stockPresentations, unitPrice: product.priceWholesaleCUP }],
    });
    const confirmed = updateOrderStatus(order.state, order.id, "confirmado");
    expect(() => commitSale(confirmed, saleInput(confirmed))).toThrow(/Stock disponible insuficiente/);
  });

  it("no permite entregar un pedido que sigue pendiente", () => {
    const state = createDemoState();
    const product = state.products[0]!;
    const order = commitOrder(state, {
      date: new Date().toISOString(), clientId: null, clientName: "Cliente de prueba",
      saleType: "mayorista", currency: "CUP", notes: "", createdBy: "Prueba",
      lines: [{ productId: product.id, quantity: 1, unitPrice: product.priceWholesaleCUP }],
    });
    expect(() => deliverOrder(order.state, {
      orderId: order.id, quantities: { [product.id]: 1 }, paidAmount: product.priceWholesaleCUP,
      discount: 0, boxId: state.cashBoxes[0]!.id, date: new Date().toISOString(), createdBy: "Prueba",
    })).toThrow(/debe estar confirmado/);
  });

  it("no permite confirmar un pedido por encima de la existencia disponible", () => {
    const state = createDemoState();
    const product = state.products[0]!;
    const order = commitOrder(state, {
      date: new Date().toISOString(),
      clientId: null,
      clientName: "Cliente de prueba",
      saleType: "mayorista",
      currency: "CUP",
      notes: "",
      createdBy: "Prueba",
      lines: [{ productId: product.id, quantity: product.stockPresentations + 1, unitPrice: product.priceWholesaleCUP }],
    });
    expect(() => updateOrderStatus(order.state, order.id, "confirmado")).toThrow(/No se puede confirmar el pedido/);
  });

  it("rechaza denominaciones CUP no aceptadas", () => {
    const state = createDemoState();
    const input = saleInput(state);
    input.cashTender = { "50": 1 };
    input.paidAmount = 50;
    input.lines[0]!.unitPrice = 50;
    expect(() => commitSale(state, input)).toThrow(/Billete no aceptado/);
  });

  it("exige que efectivo recibido menos cambio coincida con el cobro", () => {
    const state = createDemoState();
    const input = saleInput(state);
    input.cashTender = { "1000": 1 };
    input.cashChange = { "100": 1 };
    input.paidAmount = 500;
    expect(() => commitSale(state, input)).toThrow(/debe coincidir con el importe cobrado/);
  });
});

describe("tesorería y traslados internos", () => {
  it("crea las dos cajas con Caja 2 como caja predeterminada", () => {
    const state = createDemoState();
    expect(state.cashBoxes.map((box) => box.id)).toEqual(["caja-1", "caja-2"]);
    expect(state.cashBoxes.find((box) => box.isDefault)?.id).toBe("caja-2");
  });

  it("traslada efectivo sin cambiar el total ni crear un ingreso comercial", () => {
    const state = registerManualCashMovement(createDemoState(), {
      date: new Date().toISOString(), type: "ingreso", direction: "entrada",
      currency: "CUP", amount: 1000, boxId: "caja-2", description: "Fondo inicial", createdBy: "Prueba",
    });
    const before = getCashBalance(state, "CUP", "caja-1") + getCashBalance(state, "CUP", "caja-2");
    const next = registerCashTransfer(state, {
      date: new Date().toISOString(), fromBoxId: "caja-2", toBoxId: "caja-1",
      currency: "CUP", amount: 1000, description: "Traslado de cierre", createdBy: "Prueba",
    });
    const after = getCashBalance(next, "CUP", "caja-1") + getCashBalance(next, "CUP", "caja-2");
    expect(after).toBe(before);
    const transfers = next.cashMovements.filter((movement) => movement.type === "traslado");
    expect(transfers).toHaveLength(2);
    expect(transfers[0]?.transferId).toBe(transfers[1]?.transferId);
  });

  it("impide trasladar más efectivo del disponible o entre la misma caja", () => {
    const state = createDemoState();
    expect(() => registerCashTransfer(state, {
      date: new Date().toISOString(), fromBoxId: "caja-2", toBoxId: "caja-1",
      currency: "USD", amount: 201, description: "Exceso", createdBy: "Prueba",
    })).toThrow(/Saldo insuficiente/);
    expect(() => registerCashTransfer(state, {
      date: new Date().toISOString(), fromBoxId: "caja-2", toBoxId: "caja-2",
      currency: "CUP", amount: 1, description: "Misma caja", createdBy: "Prueba",
    })).toThrow(/dos cajas diferentes/);
  });

  it("permite registrar y trasladar USD aunque no exista una tasa configurada", () => {
    const state = createDemoState();
    state.currentRate = 0;
    const empty = { ...state, cashMovements: [] };
    empty.cashMovements.push({
      id: "usd-open", boxId: "caja-2", date: new Date().toISOString(), currency: "USD",
      exchangeRate: 0, type: "apertura", direction: "entrada", amount: 75,
      description: "Saldo inicial USD", originType: "manual", originId: null,
      createdBy: "Prueba", createdAt: new Date().toISOString(), reversedBy: null,
    });
    const next = registerCashTransfer(empty, {
      date: new Date().toISOString(), fromBoxId: "caja-2", toBoxId: "caja-1",
      currency: "USD", amount: 25, description: "Reserva USD", createdBy: "Prueba",
    });
    expect(getCashBalance(next, "USD", "caja-2")).toBe(50);
    expect(getCashBalance(next, "USD", "caja-1")).toBe(25);
  });
});

describe("arqueos de tesorería", () => {
  it("conserva el desglose de billetes capturado", () => {
    const state = createDemoState();
    const next = recordCashCount(state, {
      boxId: "caja-2", date: new Date().toISOString(), currency: "CUP",
      physicalAmount: 20500, billCounts: { "20000": 1, "500": 1 },
      notes: "Conteo de prueba", createdBy: "Prueba",
    });
    expect(next.cashCounts.at(-1)?.billCounts).toEqual({ "20000": 1, "500": 1 });
    expect(next.cashCounts.at(-1)?.physicalAmount).toBe(20500);
  });
});

describe("validación del conteo de fajos", () => {
  it("rechaza cantidades de billetes fraccionarias o negativas", () => {
    const state = createDemoState();
    expect(() => recordCashCount(state, {
      boxId: "caja-2", date: new Date().toISOString(), currency: "CUP",
      physicalAmount: 100, billCounts: { "100": 1.5 }, notes: "", createdBy: "Prueba",
    })).toThrow(/números enteros/);
    expect(() => recordCashCount(state, {
      boxId: "caja-2", date: new Date().toISOString(), currency: "CUP",
      physicalAmount: 100, billCounts: { "100": -1 }, notes: "", createdBy: "Prueba",
    })).toThrow(/números enteros/);
  });
});

describe("reversiones auditadas de tesorería", () => {
  it("revierte un movimiento manual sin borrar el original", () => {
    const state = registerManualCashMovement(createDemoState(), {
      date: new Date().toISOString(), type: "ingreso", direction: "entrada",
      currency: "CUP", amount: 500, boxId: "caja-2", description: "Fondo inicial", createdBy: "Prueba",
    });
    const before = getCashBalance(state, "CUP", "caja-2");
    const next = registerCashTransfer(state, {
      date: new Date().toISOString(), fromBoxId: "caja-2", toBoxId: "caja-1",
      currency: "CUP", amount: 500, description: "Traslado para reversión", createdBy: "Prueba",
    });
    const movement = next.cashMovements.find((item) => item.type === "traslado" && item.direction === "salida");
    if (!movement) throw new Error("Falta el movimiento de prueba.");
    const reverted = reverseCashMovement(next, movement.id, "Error de registro", "Prueba");
    expect(reverted.cashMovements).toHaveLength(next.cashMovements.length + 2);
    expect(reverted.cashMovements.find((item) => item.id === movement.id)?.reversedBy).toBeTruthy();
    expect(getCashBalance(reverted, "CUP", "caja-2")).toBe(before);
    expect(getCashBalance(reverted, "CUP", "caja-1")).toBe(getCashBalance(state, "CUP", "caja-1"));
  });

  it("impide repetir una reversión y exige motivo", () => {
    const state = registerManualCashMovement(createDemoState(), {
      date: new Date().toISOString(), type: "ingreso", direction: "entrada",
      currency: "CUP", amount: 100, boxId: "caja-2",
      description: "Ingreso de prueba", createdBy: "Prueba",
    });
    const movement = state.cashMovements[state.cashMovements.length - 1];
    expect(() => reverseCashMovement(state, movement.id, "", "Prueba")).toThrow(/motivo/);
    const once = reverseCashMovement(state, movement.id, "Corrección", "Prueba");
    expect(() => reverseCashMovement(once, movement.id, "Segundo intento", "Prueba")).toThrow(/ya fue revertido/);
  });
});
