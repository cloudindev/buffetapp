"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { restaurantAction, AppError } from "@/server/context";
import { run } from "@/server/action";
import { HOLIDAYS } from "../../../../../prisma/seed-data/catalog";

const holidayInput = z.object({
  restaurantId: z.string(),
  id: z.string().optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida")
    .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d), "Fecha no válida"),
  name: z.string().trim().min(1, "Pon un nombre al festivo").max(80, "Máximo 80 caracteres"),
  scope: z.enum(["NATIONAL", "REGIONAL", "LOCAL"]),
});

/** Holidays are read live by price resolution, so no catalog cache invalidation is needed. */
export async function saveHoliday(input: z.input<typeof holidayInput>) {
  return run(async () => {
    const d = holidayInput.parse(input);
    const r = await restaurantAction(d.restaurantId);
    const clash = await r.rdb.holiday.findFirst({ where: { date: d.date, ...(d.id ? { id: { not: d.id } } : {}) } });
    if (clash) throw new AppError(`Ya hay un festivo ese día: «${clash.name}»`, "DUPLICATE");
    if (d.id) await r.rdb.holiday.update({ where: { id: d.id }, data: { date: d.date, name: d.name, scope: d.scope } });
    else await r.rdb.holiday.create({ data: { restaurantId: d.restaurantId, date: d.date, name: d.name, scope: d.scope } });
    revalidatePath(`/app/${r.restaurant.slug}/holidays`);
    return { year: Number(d.date.slice(0, 4)) };
  });
}

export async function deleteHoliday(restaurantId: string, id: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    await r.rdb.holiday.delete({ where: { id } });
    revalidatePath(`/app/${r.restaurant.slug}/holidays`);
  });
}

/** Imports the bundled calendar (national + Asturias + Oviedo). Existing dates are kept untouched. */
export async function preloadHolidays(restaurantId: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const res = await r.rdb.holiday.createMany({
      data: HOLIDAYS.map((h) => ({ restaurantId, date: h.date, name: h.name, scope: h.scope })),
      skipDuplicates: true,
    });
    revalidatePath(`/app/${r.restaurant.slug}/holidays`);
    return { created: res.count, skipped: HOLIDAYS.length - res.count };
  });
}
