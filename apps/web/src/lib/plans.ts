/**
 * Pricing: a single all-inclusive plan, billed per restaurant (docs/DECISIONS.md #29).
 * The database keeps the historical `Plan` enum (STARTER | PRO | BUSINESS); every value maps to
 * this plan, so older organizations get everything included without a migration.
 */
export type PlanId = "STARTER" | "PRO" | "BUSINESS";

export type PlanDef = {
  id: PlanId;
  name: string;
  /** Per restaurant and month, in cents, VAT excluded. */
  priceMonthly: number;
  tagline: string;
  limits: { restaurants: number | null; tables: number | null; nfcSun: boolean; advancedReports: boolean; multiUser: boolean; api: boolean };
  features: string[];
};

export const PLAN: PlanDef = {
  id: "PRO",
  name: "BuffetApp",
  priceMonthly: 18000,
  tagline: "Todas las opciones incluidas, por restaurante",
  limits: { restaurants: null, tables: null, nfcSun: true, advancedReports: true, multiUser: true, api: true },
  features: [
    "Mesas ilimitadas",
    "Tablets y móviles ilimitados",
    "Cocina (KDS), caja e impresión de comandas",
    "NFC seguro (NTAG 424 DNA)",
    "Informes avanzados y por camarero",
    "Usuarios de gestión ilimitados",
    "Integración con TPV (webhook)",
    "Cuatro idiomas",
  ],
};

export const PLANS: PlanDef[] = [PLAN];
export const TRIAL_DAYS = 14;
export const planById = (id?: PlanId | null): PlanDef => PLANS.find((p) => p.id === id) ?? PLAN;

/** Monthly amount (cents, VAT excluded) for an organization with `restaurants` restaurants. */
export const monthlyTotal = (restaurants: number) => PLAN.priceMonthly * Math.max(1, restaurants);
