"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { restaurantAction } from "@/server/context";
import { run } from "@/server/action";
import { invalidateCatalog } from "@/server/services/catalog";
import { ALLERGEN_CODES } from "@/components/icons/allergen-icons";

const input = z.object({ restaurantId: z.string(), productId: z.string(), code: z.enum(ALLERGEN_CODES), on: z.boolean() });

/** Adds or removes one allergen from a product (matrix quick edit). */
export async function setProductAllergen(raw: z.input<typeof input>) {
  return run(async () => {
    const d = input.parse(raw);
    const r = await restaurantAction(d.restaurantId);
    const p = await r.rdb.product.findFirstOrThrow({ where: { id: d.productId }, select: { allergens: true } });
    const set = new Set(p.allergens);
    if (d.on) set.add(d.code);
    else set.delete(d.code);
    const allergens = ALLERGEN_CODES.filter((c) => set.has(c));
    await r.rdb.product.update({ where: { id: d.productId }, data: { allergens } });
    invalidateCatalog(d.restaurantId);
    revalidatePath(`/app/${r.restaurant.slug}/allergens`);
    revalidatePath(`/app/${r.restaurant.slug}/menu`);
    return { allergens };
  });
}
