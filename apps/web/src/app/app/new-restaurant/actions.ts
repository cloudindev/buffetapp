"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db";
import { requireOrgCtx, AppError } from "@/server/context";
import { run } from "@/server/action";
import { getAdminT, type AdminT } from "@/i18n/admin";
import { audit } from "@/server/audit";
import { assertRestaurantLimit } from "@/server/services/plan";
import { syncRestaurantQuantity } from "@/server/stripe";
import { importDemoCatalog, importHolidays, seedGlobals, demoImageImporter, OPENING_HOURS } from "@/server/seed/demo";
import { processImage } from "@/server/storage";
import { DEFAULT_RESTAURANT_RULES } from "@/domain/menu";
import { slugify } from "@/lib/utils";

const validTimezone = (tz: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

const makeSchema = (t: AdminT) =>
  z.object({
    name: z.string().trim().min(2, t("actions.nameShort")).max(80, t("actions.max80")),
    address: z.string().trim().max(160, t("actions.max160")).default(""),
    timezone: z.string().refine(validTimezone, t("actions.invalidTimezone")),
    importDemo: z.boolean().default(false),
  });

async function uniqueSlug(base: string) {
  const root = slugify(base) || "restaurante";
  let s = root;
  for (let i = 2; await prisma.restaurant.findUnique({ where: { slug: s }, select: { id: true } }); i++) s = `${root}-${i}`;
  return s;
}

export async function createRestaurant(input: z.input<ReturnType<typeof makeSchema>>) {
  return run(async () => {
    const t = await getAdminT("newRestaurant");
    const d = makeSchema(t).parse(input);
    const o = await requireOrgCtx("restaurant.create");
    await assertRestaurantLimit(o.organization.id);
    const slug = await uniqueSlug(d.name);
    // Raw prisma on purpose: the tenant context (o.db) only covers restaurants that already exist,
    // so it cannot write the new restaurant's children. Org ownership is enforced by requireOrgCtx.
    const restaurant = await prisma.$transaction(async (tx) => {
      const r = await tx.restaurant.create({
        data: { organizationId: o.organization.id, name: d.name, slug, address: d.address || null, timezone: d.timezone, openingHours: OPENING_HOURS as never },
      });
      await tx.restaurantRules.create({ data: { restaurantId: r.id, ...DEFAULT_RESTAURANT_RULES } });
      await tx.zone.create({ data: { restaurantId: r.id, name: "Sala", sortOrder: 0 } });
      return r;
    });
    try {
      await importHolidays(prisma, restaurant.id);
      await seedGlobals(prisma);
      if (d.importDemo) {
        await prisma.restaurantRules.delete({ where: { restaurantId: restaurant.id } });
        await importDemoCatalog(prisma, restaurant.id, { images: demoImageImporter(processImage, restaurant.id) });
      }
    } catch (e) {
      console.error(e);
      await prisma.restaurant.delete({ where: { id: restaurant.id } }).catch(() => {});
      throw new AppError(t("actions.createFailed"), "CREATE_FAILED", 500);
    }
    await audit(o.ctx, {
      action: "restaurant.create",
      entity: "Restaurant",
      entityId: restaurant.id,
      restaurantId: restaurant.id,
      data: { name: restaurant.name, slug, importDemo: d.importDemo },
    });
    await syncRestaurantQuantity(o.organization.id);
    revalidatePath("/app", "layout");
    redirect(`/app/${restaurant.slug}/dashboard?welcome=1`);
  });
}
