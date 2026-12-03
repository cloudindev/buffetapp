"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { prisma } from "@/server/db";
import { requireUser, ORG_COOKIE, cookieOpts } from "@/server/context";
import { getAdminT, type AdminT } from "@/i18n/admin";
import { slugify } from "@/lib/utils";
import { TRIAL_DAYS } from "@/lib/plans";
import { importDemoCatalog, importHolidays, seedGlobals, demoImageImporter, OPENING_HOURS } from "@/server/seed/demo";
import { processImage } from "@/server/storage";
import { DEFAULT_RESTAURANT_RULES } from "@/domain/menu";

const makeSchema = (t: AdminT) => z.object({
  orgName: z.string().trim().min(2, t("onboarding.errors.nameTooShort")).max(80),
  restaurantName: z.string().trim().min(2, t("onboarding.errors.nameTooShort")).max(80),
  address: z.string().trim().max(160).optional().default(""),
  timezone: z.string().default("Europe/Madrid"),
  plan: z.enum(["STARTER", "PRO", "BUSINESS"]).catch("PRO"),
  importDemo: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
});

export type OnboardingState = { error?: string; fieldErrors?: Record<string, string> };

async function uniqueSlug(base: string, exists: (s: string) => Promise<boolean>) {
  const root = slugify(base) || "restaurante";
  let s = root;
  for (let i = 2; await exists(s); i++) s = `${root}-${i}`;
  return s;
}

export async function completeOnboarding(_: OnboardingState, form: FormData): Promise<OnboardingState> {
  const user = await requireUser();
  const t = await getAdminT("auth");
  const parsed = makeSchema(t).safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] = i.message;
    return { fieldErrors };
  }
  const d = parsed.data;
  const orgSlug = await uniqueSlug(d.orgName, async (s) => !!(await prisma.organization.findUnique({ where: { slug: s } })));
  const rSlug = await uniqueSlug(d.restaurantName, async (s) => !!(await prisma.restaurant.findUnique({ where: { slug: s } })));
  const { org, restaurant } = await prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: { name: d.orgName, slug: orgSlug, plan: d.plan, subscriptionStatus: "TRIALING", trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 86400_000) },
    });
    await tx.membership.create({ data: { userId: user.id, organizationId: org.id, role: "OWNER" } });
    const restaurant = await tx.restaurant.create({
      data: { organizationId: org.id, name: d.restaurantName, slug: rSlug, address: d.address || null, timezone: d.timezone, openingHours: OPENING_HOURS as never },
    });
    await tx.restaurantRules.create({ data: { restaurantId: restaurant.id, ...DEFAULT_RESTAURANT_RULES } });
    await tx.zone.create({ data: { restaurantId: restaurant.id, name: t("onboarding.defaultZone"), sortOrder: 0 } });
    return { org, restaurant };
  });
  await importHolidays(prisma, restaurant.id);
  if (d.importDemo) {
    await seedGlobals(prisma);
    await prisma.restaurantRules.delete({ where: { restaurantId: restaurant.id } });
    await importDemoCatalog(prisma, restaurant.id, { images: demoImageImporter(processImage, restaurant.id) });
  } else {
    await seedGlobals(prisma);
  }
  (await cookies()).set(ORG_COOKIE, org.id, cookieOpts(60 * 60 * 24 * 365));
  redirect(`/app/${restaurant.slug}/dashboard?welcome=1`);
}
