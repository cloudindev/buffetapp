/**
 * Realtime event contract shared by server and client (discriminated union).
 * Channels:
 *  - restaurant:{id}           floor plan, waiter/cashier alerts, sold-out, printers
 *  - session:{id}              shared cart, rounds, PIN rotation, close
 *  - kds:{restaurantId}:{stationId|all}  kitchen tickets
 *  - device:{id}               kiosk assignment, revocation
 *  - menu:{restaurantId}       catalog changed (sold-out, prices) — readable by guests of that restaurant
 */

export type Channel =
  | `restaurant:${string}`
  | `session:${string}`
  | `kds:${string}:${string}`
  | `device:${string}`
  | `agent:${string}`
  | `menu:${string}`;

export type RealtimeEvent =
  // restaurant:{id}
  | { type: "table.updated"; tableId: string; sessionId: string | null; status: string | null }
  | { type: "session.opened"; sessionId: string; tableId: string; tableCode: string }
  | { type: "session.closed"; sessionId: string; tableId: string; tableCode: string; reason: "PAID" | "CANCELLED" }
  | { type: "bill.requested"; sessionId: string; tableId: string; tableCode: string }
  | { type: "waiter.called"; callId: string; sessionId: string; tableCode: string; reason: string }
  | { type: "waiter.call.resolved"; callId: string }
  | { type: "round.sent"; sessionId: string; orderId: string; tableCode: string; roundNumber: number; dishes: number }
  | { type: "product.updated"; productId: string; soldOut: boolean; active: boolean }
  | { type: "menu.changed" }
  | { type: "printer.status"; printerId: string; online: boolean; pending: number; name: string }
  | { type: "print.alert"; printerId: string; printerName: string; pending: number; message: string }
  | { type: "device.updated"; deviceId: string }
  // session:{id}
  | { type: "cart.updated"; sessionId: string }
  | { type: "order.updated"; sessionId: string; orderId: string }
  | { type: "session.updated"; sessionId: string }
  | { type: "pin.rotated"; sessionId: string }
  | { type: "session.ended"; sessionId: string; reason: "PAID" | "CANCELLED" | "BILL_REQUESTED" }
  | { type: "device.revoked"; sessionDeviceId: string }
  // kds
  | { type: "kds.order"; orderId: string; tableCode: string; roundNumber: number }
  | { type: "kds.item"; orderId: string; itemIds: string[]; status: string }
  // device:{id}
  | { type: "kiosk.assigned"; sessionId: string | null; tableId: string | null }
  | { type: "device.revoke" }
  // agent:{id}
  | { type: "agent.job"; jobId: string }
  | { type: "agent.discover" }
  // transport
  | { type: "hello"; channels: string[]; serverTime: string }
  | { type: "ping"; t: number };

export type RealtimeEnvelope = { channel: string; event: RealtimeEvent; id: string; ts: number };
