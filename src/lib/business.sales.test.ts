import { describe, expect, it } from "vitest";
import { commitOrder, commitSale, deliverOrder, updateOrderStatus } from "./business";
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
