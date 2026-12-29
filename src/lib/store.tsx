import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  addCashBox,
  addClient,
  addProduct,
  addSupplier,
  commitEntry,
  commitOrder,
  commitSale,
  deliverOrder,
  recordCashCount,
  registerClientPayment,
  registerExpense,
  registerManualCashMovement,
  registerCashTransfer,
  reverseCashMovement,
  registerSupplierPayment,
  updateExchangeRate,
  updateOrderStatus,
  type EntryInput,
  type OrderInput,
  type ProductInput,
  type SaleInput,
} from "./business";
import { createDemoState, createEmptyState, DEFAULT_CATALOG_OPTIONS, LOCAL_USER } from "./demo-data";
import type {
  AppState,
  CashMovementType,
  Client,
  Currency,
  OrderStatus,
  Supplier,
} from "./types";

const STORAGE_KEY = "alfaro-mayorista-state-v1";

interface BusinessActions {
  addProduct: (input: ProductInput) => void;
  addSupplier: (input: Pick<Supplier, "name" | "phone" | "notes">) => void;
  addClient: (input: Pick<Client, "name" | "type" | "phone" | "notes">) => void;
  createEntry: (input: EntryInput) => string;
  createSale: (input: SaleInput) => string;
  createOrder: (input: OrderInput) => string;
  deliverOrder: (input: {
    orderId: string;
    quantities: Record<string, number>;
    paidAmount: number;
    discount: number;
    boxId: string;
    date: string;
    createdBy: string;
    cashTender?: Record<string, number>;
    cashChange?: Record<string, number>;
  }) => string;
  updateOrderStatus: (
    orderId: string,
    status: Extract<OrderStatus, "confirmado" | "cancelado">,
  ) => void;
  registerClientPayment: (input: {
    clientId: string;
    saleId: string;
    amount: number;
    boxId: string;
    date: string;
    notes: string;
    createdBy: string;
  }) => void;
  registerSupplierPayment: (input: {
    supplierId: string;
    entryId: string;
    amount: number;
    boxId: string;
    date: string;
    notes: string;
    createdBy: string;
  }) => void;
  registerExpense: (input: {
    date: string;
    category: string;
    description: string;
    currency: Currency;
    amount: number;
    boxId: string;
    createdBy: string;
  }) => void;
  registerCashTransfer: (input: { date: string; fromBoxId: string; toBoxId: string; currency: Currency; amount: number; description: string; createdBy: string }) => void;
  reverseCashMovement: (movementId: string, reason: string, createdBy: string) => void;
  registerManualCashMovement: (input: {
    date: string;
    type: Extract<CashMovementType, "apertura" | "retiro" | "ingreso" | "egreso" | "ajuste">;
    direction: "entrada" | "salida";
    currency: Currency;
    amount: number;
    boxId: string;
    description: string;
    createdBy: string;
  }) => void;
  recordCashCount: (input: {
    boxId: string;
    date: string;
    currency: Currency;
    physicalAmount: number;
    billCounts?: Record<string, number>;
    notes: string;
    createdBy: string;
  }) => void;
  updateExchangeRate: (rate: number, notes: string) => void;
  addCashBox: (name: string) => void;
  updateCatalogOptions: (catalogOptions: AppState["settings"]["catalogOptions"]) => void;
  startReal: () => void;
  loadDemo: () => void;
}

interface BusinessContextValue {
  state: AppState;
  hydrated: boolean;
  actions: BusinessActions;
  currentUser: string;
}

const BusinessContext = createContext<BusinessContextValue | null>(null);

export function BusinessProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => createDemoState());
  const [hydrated, setHydrated] = useState(false);
  const stateRef = useRef(state);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as AppState;
        if (parsed.version === 1) {
          const migrated: AppState = {
            ...parsed,
            settings: {
              ...parsed.settings,
              catalogOptions: {
                categories: parsed.settings?.catalogOptions?.categories ?? DEFAULT_CATALOG_OPTIONS.categories,
                presentations: parsed.settings?.catalogOptions?.presentations ?? DEFAULT_CATALOG_OPTIONS.presentations,
                baseUnits: parsed.settings?.catalogOptions?.baseUnits ?? DEFAULT_CATALOG_OPTIONS.baseUnits,
              },
            },
          };
          const boxes = [...(migrated.cashBoxes ?? [])];
          const reserve = boxes.find((box) => box.id === "caja-1");
          if (reserve) reserve.name = "Caja 1 · Reserva organizada";
          if (!boxes.some((box) => box.id === "caja-2")) {
            boxes.push({ id: "caja-2", name: "Caja 2 · Movimiento diario", isDefault: true, active: true });
          }
          for (const box of boxes) box.isDefault = box.id === "caja-2";
          migrated.cashBoxes = boxes;
          stateRef.current = migrated;
          setState(migrated);
        }
      }
    } catch {
      // Si el almacenamiento está dañado, se mantiene el estado demo inicial.
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // La aplicación sigue funcionando aunque el navegador bloquee el almacenamiento.
    }
  }, [state, hydrated]);

  function replace(next: AppState): void {
    stateRef.current = next;
    setState(next);
  }

  function update(updater: (current: AppState) => AppState): void {
    replace(updater(stateRef.current));
  }

  const actions: BusinessActions = {
    addProduct: (input) => update((current) => addProduct(current, input)),
    addSupplier: (input) => update((current) => addSupplier(current, input)),
    addClient: (input) => update((current) => addClient(current, input)),
    createEntry: (input) => {
      const result = commitEntry(stateRef.current, input);
      replace(result.state);
      return result.id;
    },
    createSale: (input) => {
      const result = commitSale(stateRef.current, input);
      replace(result.state);
      return result.id;
    },
    createOrder: (input) => {
      const result = commitOrder(stateRef.current, input);
      replace(result.state);
      return result.id;
    },
    deliverOrder: (input) => {
      const result = deliverOrder(stateRef.current, input);
      replace(result.state);
      return result.id;
    },
    updateOrderStatus: (orderId, status) =>
      update((current) => updateOrderStatus(current, orderId, status)),
    registerClientPayment: (input) =>
      update((current) => registerClientPayment(current, input)),
    registerSupplierPayment: (input) =>
      update((current) => registerSupplierPayment(current, input)),
    registerExpense: (input) => update((current) => registerExpense(current, input)),
    registerCashTransfer: (input) => update((current) => registerCashTransfer(current, input)),
    reverseCashMovement: (movementId, reason, createdBy) => update((current) => reverseCashMovement(current, movementId, reason, createdBy)),
    registerManualCashMovement: (input) =>
      update((current) => registerManualCashMovement(current, input)),
    recordCashCount: (input) => update((current) => recordCashCount(current, input)),
    updateExchangeRate: (rate, notes) =>
      update((current) => updateExchangeRate(current, rate, notes)),
    addCashBox: (name) => update((current) => addCashBox(current, name)),
    updateCatalogOptions: (catalogOptions) =>
      update((current) => ({
        ...current,
        settings: {
          ...current.settings,
          catalogOptions: {
            categories: [...new Set(catalogOptions.categories.map((item) => item.trim()).filter(Boolean))],
            presentations: [...new Set(catalogOptions.presentations.map((item) => item.trim()).filter(Boolean))],
            baseUnits: [...new Set(catalogOptions.baseUnits.map((item) => item.trim()).filter(Boolean))],
          },
        },
      })),
    startReal: () => replace(createEmptyState()),
    loadDemo: () => replace(createDemoState()),
  };

  return (
    <BusinessContext.Provider
      value={{ state, hydrated, actions, currentUser: LOCAL_USER }}
    >
      {children}
    </BusinessContext.Provider>
  );
}

export function useBusiness(): BusinessContextValue {
  const context = useContext(BusinessContext);
  if (!context) throw new Error("useBusiness debe usarse dentro de BusinessProvider.");
  return context;
}
