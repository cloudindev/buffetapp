import "server-only";
import { prisma, type Tx } from "./db";
import type { TenantCtx, Actor } from "./tenant";

export type AuditInput = {
  action: string;
  entity: string;
  entityId?: string | null;
  restaurantId?: string | null;
  sessionId?: string | null;
  data?: Record<string, unknown> | null;
  ip?: string | null;
};

export function actorKey(a: Actor) {
  return `${a.type}:${a.id}`;
}

/** Writes an audit log entry. Pass `tx` to make it part of a transaction. */
export async function audit(ctx: Pick<TenantCtx, "organizationId" | "actor">, e: AuditInput, tx?: Tx) {
  const db = tx ?? prisma;
  await db.auditLog.create({
    data: {
      organizationId: ctx.organizationId,
      restaurantId: e.restaurantId ?? null,
      sessionId: e.sessionId ?? null,
      actor: actorKey(ctx.actor),
      actorName: ctx.actor.name,
      action: e.action,
      entity: e.entity,
      entityId: e.entityId ?? null,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: (e.data ?? undefined) as any,
      ip: e.ip ?? null,
    },
  });
}

export const AUDIT_LABELS: Record<string, string> = {
  "session.open": "Abrió la mesa",
  "session.update_guests": "Cambió comensales",
  "session.change_menu": "Cambió el menú",
  "session.move_table": "Cambió de mesa",
  "session.merge_table": "Unió mesas",
  "session.request_bill": "Pidió la cuenta",
  "session.pay": "Cobró y cerró la mesa",
  "session.cancel": "Anuló la mesa",
  "session.reopen": "Reabrió la mesa",
  "session.pin_rotated": "PIN de mesa rotado",
  "device.join": "Dispositivo unido",
  "device.join_failed": "Intento de unión fallido",
  "device.kick": "Expulsó un dispositivo",
  "round.sent": "Envió una ronda",
  "order.item_cancel": "Anuló una línea",
  "order.item_status": "Cambió estado de plato",
  "order.served": "Marcó como servido",
  "extra.add": "Añadió un cargo",
  "extra.void": "Anuló un cargo",
  "discount.add": "Aplicó un descuento",
  "discount.remove": "Quitó un descuento",
  "call.create": "Llamó al camarero",
  "call.resolve": "Atendió la llamada",
  "print.reprint": "Reimprimió una comanda",
  "print.test": "Imprimió prueba",
  "table.qr_rotate": "Regeneró el QR",
  "table.nfc_register": "Registró etiqueta NFC",
  "product.sold_out": "Marcó agotado",
  "staff.create": "Alta de empleado",
  "staff.pin_reset": "Restableció PIN",
  "staff.pin_viewed": "Consultó el PIN",
  "staff.deactivate": "Desactivó empleado",
  "staff.login": "Entró con PIN",
  "staff.login_failed": "PIN incorrecto",
  "device.pair": "Emparejó dispositivo",
  "device.revoke": "Revocó dispositivo",
  "device.assign": "Asignó tablet a mesa",
  "platform.trial_extended": "BuffetApp amplió la prueba",
  "platform.suspended": "BuffetApp suspendió la cuenta",
  "platform.reactivated": "BuffetApp reactivó la cuenta",
};
