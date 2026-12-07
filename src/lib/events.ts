/**
 * Barramento de eventos em memória para o painel (SSE).
 * Funciona em um único processo Node (dev / `next start` em 1 instância).
 * Para escalar horizontalmente, troque por PostgreSQL LISTEN/NOTIFY ou Redis Pub/Sub
 * mantendo a mesma interface. O painel também faz polling de segurança a cada 30s.
 */
import { EventEmitter } from "node:events";

export type AdminEventType =
  | "appointment.created"
  | "appointment.updated"
  | "appointment.canceled"
  | "appointment.completed"
  | "block.created"
  | "schedule.changed";

export type AdminEvent = {
  type: AdminEventType;
  appointmentId?: string;
  startsAt?: string;
  /** Texto curto para exibir no toast */
  message?: string;
  at: string;
};

const g = globalThis as unknown as { __adminBus?: EventEmitter };
const bus = g.__adminBus ?? new EventEmitter();
bus.setMaxListeners(200);
g.__adminBus = bus;

export function publishAdminEvent(e: Omit<AdminEvent, "at">) {
  bus.emit("event", { ...e, at: new Date().toISOString() } satisfies AdminEvent);
}

export function subscribeAdminEvents(fn: (e: AdminEvent) => void): () => void {
  bus.on("event", fn);
  return () => bus.off("event", fn);
}
