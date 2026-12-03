"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { restaurantAction } from "@/server/context";
import { run } from "@/server/action";
import { audit } from "@/server/audit";
import { invalidateCatalog } from "@/server/services/catalog";
import { getAdminT, type AdminT } from "@/i18n/admin";

const optionalInt = (min: number, max: number, msg: string) =>
  z.preprocess((v) => (v === "" || v === undefined ? null : v), z.coerce.number().int(msg).min(min, msg).max(max, msg).nullable());

const makeRulesInput = (t: AdminT) =>
  z.object({
    restaurantId: z.string(),
    maxDishesPerPersonPerRound: z.coerce.number().int(t("validation.integer")).min(1, t("validation.minDishes")).max(50, t("validation.maxDishes")),
    roundIntervalMinutes: z.coerce.number().int(t("validation.integer")).min(0, t("validation.notNegative")).max(120, t("validation.maxInterval")),
    intervalStartsOn: z.enum(["SENT", "SERVED"]),
    maxRounds: optionalInt(1, 100, t("validation.roundsRange")),
    maxSessionMinutes: optionalInt(10, 600, t("validation.sessionRange")),
    childrenCountForLimit: z.boolean(),
    infantsCountForLimit: z.boolean(),
    drinksCountForLimit: z.boolean(),
    dessertsCountForLimit: z.boolean(),
    wastePolicyText: z.string().trim().max(500, t("validation.maxChars")).nullable().transform((v) => v || null),
  });

export type RulesInput = z.input<ReturnType<typeof makeRulesInput>>;

export async function saveRestaurantRules(input: RulesInput) {
  return run(async () => {
    const t = await getAdminT("rules");
    const { restaurantId, ...d } = makeRulesInput(t).parse(input);
    const r = await restaurantAction(restaurantId);
    await r.rdb.restaurantRules.upsert({ where: { restaurantId }, create: { restaurantId, ...d }, update: d });
    await audit(r.rctx, { action: "rules.update", entity: "RestaurantRules", entityId: restaurantId, restaurantId, data: d });
    invalidateCatalog(restaurantId);
    revalidatePath(`/app/${r.restaurant.slug}/rules`);
    revalidatePath(`/app/${r.restaurant.slug}/buffet-menus`);
  });
}
