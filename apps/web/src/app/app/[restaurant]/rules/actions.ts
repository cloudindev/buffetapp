"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { restaurantAction } from "@/server/context";
import { run } from "@/server/action";
import { audit } from "@/server/audit";
import { invalidateCatalog } from "@/server/services/catalog";

const optionalInt = (min: number, max: number, msg: string) =>
  z.preprocess((v) => (v === "" || v === undefined ? null : v), z.coerce.number().int(msg).min(min, msg).max(max, msg).nullable());

const rulesInput = z.object({
  restaurantId: z.string(),
  maxDishesPerPersonPerRound: z.coerce.number().int("Número entero").min(1, "Mínimo 1 plato").max(50, "Máximo 50 platos"),
  roundIntervalMinutes: z.coerce.number().int("Número entero").min(0, "No puede ser negativo").max(120, "Máximo 120 minutos"),
  intervalStartsOn: z.enum(["SENT", "SERVED"]),
  maxRounds: optionalInt(1, 100, "Entre 1 y 100 rondas"),
  maxSessionMinutes: optionalInt(10, 600, "Entre 10 y 600 minutos"),
  childrenCountForLimit: z.boolean(),
  infantsCountForLimit: z.boolean(),
  drinksCountForLimit: z.boolean(),
  dessertsCountForLimit: z.boolean(),
  wastePolicyText: z.string().trim().max(500, "Máximo 500 caracteres").nullable().transform((v) => v || null),
});

export type RulesInput = z.input<typeof rulesInput>;

export async function saveRestaurantRules(input: RulesInput) {
  return run(async () => {
    const { restaurantId, ...d } = rulesInput.parse(input);
    const r = await restaurantAction(restaurantId);
    await r.rdb.restaurantRules.upsert({ where: { restaurantId }, create: { restaurantId, ...d }, update: d });
    await audit(r.rctx, { action: "rules.update", entity: "RestaurantRules", entityId: restaurantId, restaurantId, data: d });
    invalidateCatalog(restaurantId);
    revalidatePath(`/app/${r.restaurant.slug}/rules`);
    revalidatePath(`/app/${r.restaurant.slug}/buffet-menus`);
  });
}
