import "server-only";
import { prisma } from "../db";
import { planById, type PlanId } from "@/lib/plans";
import { AppError } from "../context";

/** Server-side plan limits (upgrade prompts in the UI mirror these). */
export async function assertTableLimit(organizationId: string, restaurantId: string, adding: number) {
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
  const limit = planById(org.plan as PlanId).limits.tables;
  if (limit == null) return;
  const count = await prisma.table.count({ where: { restaurantId, active: true } });
  if (count + adding > limit) {
    throw new AppError(`Tu plan ${planById(org.plan as PlanId).name} permite ${limit} mesas activas (tienes ${count}). Mejora a Pro para mesas ilimitadas.`, "PLAN_LIMIT", 402);
  }
}

export async function assertRestaurantLimit(organizationId: string) {
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
  const limit = planById(org.plan as PlanId).limits.restaurants;
  if (limit == null) return;
  const count = await prisma.restaurant.count({ where: { organizationId } });
  if (count + 1 > limit) throw new AppError(`Tu plan ${planById(org.plan as PlanId).name} permite ${limit} ${limit === 1 ? "restaurante" : "restaurantes"}. Mejora tu plan para añadir más.`, "PLAN_LIMIT", 402);
}

export async function assertFeature(organizationId: string, feature: "nfcSun" | "advancedReports" | "multiUser" | "api") {
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
  const plan = planById(org.plan as PlanId);
  if (!plan.limits[feature]) {
    const names = { nfcSun: "NFC seguro (NTAG 424 DNA)", advancedReports: "los informes avanzados", multiUser: "varios usuarios", api: "la API" };
    throw new AppError(`Tu plan ${plan.name} no incluye ${names[feature]}. Mejora a Pro.`, "PLAN_FEATURE", 402);
  }
}

export async function planOf(organizationId: string) {
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
  return planById(org.plan as PlanId);
}
