import { z } from "zod";
import { LOCALES } from "@/i18n/config";

export const restaurantSettingsSchema = z.object({
  staffInactivityMinutes: z.number().int().min(1).max(240).default(15),
  pinRotationMinutes: z.number().int().min(2).max(120).default(10),
  kioskIdleSeconds: z.number().int().min(20).max(900).default(90),
  autoPrintRounds: z.boolean().default(true),
  printBillAtCashier: z.boolean().default(true),
  printWaiterDrinks: z.boolean().default(true),
  kdsWarnMinutes: z.number().int().min(1).max(120).default(10),
  kdsLateMinutes: z.number().int().min(1).max(240).default(20),
  allowGuestJoin: z.boolean().default(true),
  allowCodeEntry: z.boolean().default(true),
  maxExtraDevices: z.number().int().min(0).max(10).default(2),
  posWebhookUrl: z.string().url().or(z.literal("")).default(""),
  posWebhookSecret: z.string().default(""),
  defaultLocale: z.enum(LOCALES).default("es"),
  heightHelp: z.boolean().default(true),
  /** Diners can add dishes by typing their menu number (# button). */
  orderByNumber: z.boolean().default(true),
  /** Diners can write a note for the kitchen in the dish detail. */
  dishNotes: z.boolean().default(true),
});

export type RestaurantSettings = z.infer<typeof restaurantSettingsSchema>;

export function parseSettings(json: unknown): RestaurantSettings {
  const r = restaurantSettingsSchema.safeParse(json ?? {});
  return r.success ? r.data : restaurantSettingsSchema.parse({});
}
