export type PlanId = "STARTER" | "PRO" | "BUSINESS";

export type PlanDef = {
  id: PlanId;
  name: string;
  priceMonthly: number; // cents, VAT excluded
  tagline: string;
  limits: { restaurants: number | null; tables: number | null; nfcSun: boolean; advancedReports: boolean; multiUser: boolean; api: boolean };
  features: string[];
  highlighted?: boolean;
};

export const PLANS: PlanDef[] = [
  {
    id: "STARTER",
    name: "Starter",
    priceMonthly: 4900,
    tagline: "Para un buffet que empieza a digitalizarse",
    limits: { restaurants: 1, tables: 15, nfcSun: false, advancedReports: false, multiUser: false, api: false },
    features: ["1 restaurante", "Hasta 15 mesas", "Tablets kiosko y móviles ilimitados", "KDS, caja e impresión de comandas", "Informes básicos"],
  },
  {
    id: "PRO",
    name: "Pro",
    priceMonthly: 9900,
    tagline: "El favorito de los buffets con mucha rotación",
    limits: { restaurants: 3, tables: null, nfcSun: true, advancedReports: true, multiUser: true, api: false },
    features: ["Hasta 3 restaurantes", "Mesas ilimitadas", "NFC seguro (NTAG 424 DNA)", "Informes avanzados y por camarero", "Varios usuarios de gestión"],
    highlighted: true,
  },
  {
    id: "BUSINESS",
    name: "Business",
    priceMonthly: 19900,
    tagline: "Grupos y franquicias",
    limits: { restaurants: null, tables: null, nfcSun: true, advancedReports: true, multiUser: true, api: true },
    features: ["Restaurantes ilimitados", "Usuarios ilimitados", "API e integración con TPV", "Soporte prioritario", "Todo lo de Pro"],
  },
];

export const TRIAL_DAYS = 14;
export const planById = (id: PlanId) => PLANS.find((p) => p.id === id)!;
