/**
 * Seed: global catalogs + demo organization "Perla Sushi" with the restaurant "Perla Sushi" (slug perla-sushi).
 *   pnpm db:seed              (idempotent: recreates the demo org; SEED_SKIP_IMAGES=1 skips dish photos,
 *                              DEMO_PASSWORD sets the demo owner's password when the user is created)
 * Login: demo@buffetapp.es / Demo2026!  ·  Staff PINs: Laura 1111, Marcos 2222, Chen (cocina) 3333, Ana (caja) 4444, Pablo (encargado) 9999
 * Pairing codes (valid 1 year): KIOSC4 (kiosko C4), KIOSKR (kiosko itinerante), STAFF1 (camarero), KDSALL (cocina), CAJA01 (caja), AGENT1 (print agent)
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { pgConfig } from "../src/server/pg-config";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../src/generated/prisma/client";
import { seedGlobals, importDemoCatalog, importHolidays, createTables, demoImageImporter, OPENING_HOURS } from "../src/server/seed/demo";
import { hashPin, pinLookup, encryptPin } from "../src/server/pin";
import { processImage } from "../src/server/storage";

const db = new PrismaClient({ adapter: new PrismaPg(pgConfig(process.env.DATABASE_URL!)) });

const DEMO_EMAIL = "demo@buffetapp.es";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "Demo2026!";

async function main() {
  console.log("› Global catalogs");
  await seedGlobals(db);

  console.log("› Demo organization");
  // OrderItem → Product is RESTRICT (products with history are deactivated, not deleted),
  // so order lines go first; everything else cascades from the organization.
  // Also removes the demo as it was named before (Demo Buffet / demo-buffet-oviedo).
  const ORG_SLUGS = ["perla-sushi", "demo-buffet"];
  const RESTAURANT_SLUGS = ["perla-sushi", "demo-buffet-oviedo"];
  const demoRestaurants = await db.restaurant.findMany({ where: { OR: [{ slug: { in: RESTAURANT_SLUGS } }, { organization: { slug: { in: ORG_SLUGS } } }] }, select: { id: true } });
  await db.orderItem.deleteMany({ where: { order: { restaurantId: { in: demoRestaurants.map((r) => r.id) } } } });
  await db.organization.deleteMany({ where: { slug: { in: ORG_SLUGS } } });
  await db.restaurant.deleteMany({ where: { slug: { in: RESTAURANT_SLUGS } } });
  const org = await db.organization.create({
    data: { name: "Perla Sushi", slug: "perla-sushi", plan: "PRO", subscriptionStatus: "TRIALING", trialEndsAt: new Date(Date.now() + 14 * 86400_000) },
  });

  let user = await db.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (!user) {
    user = await db.user.create({ data: { email: DEMO_EMAIL, name: "Demo Owner", emailVerified: true } });
    await db.account.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(DEMO_PASSWORD) } });
  }
  await db.membership.create({ data: { userId: user.id, organizationId: org.id, role: "OWNER" } });

  const r = await db.restaurant.create({
    data: {
      organizationId: org.id,
      name: "Perla Sushi",
      slug: "perla-sushi",
      locales: ["es", "en", "fr", "de", "zh"],
      address: "Calle Uría 10, 33003 Oviedo, Asturias",
      lat: 43.3623,
      lng: -5.8485,
      openingHours: OPENING_HOURS as never,
      settings: {},
    },
  });

  console.log("› Catalog, menus and rules");
  // SEED_SKIP_IMAGES=1: no dish photos (e.g. seeding a server whose object storage is not configured yet).
  const cat = await importDemoCatalog(db, r.id, { images: process.env.SEED_SKIP_IMAGES === "1" ? undefined : demoImageImporter(processImage, r.id) });
  await importHolidays(db, r.id);

  console.log("› Zones and tables");
  const sala = await db.zone.create({ data: { restaurantId: r.id, name: "Sala", sortOrder: 0 } });
  const terraza = await db.zone.create({ data: { restaurantId: r.id, name: "Terraza", sortOrder: 1 } });
  await createTables(db, r.id, sala.id, "C", 1, 16, { cols: 6 });
  await createTables(db, r.id, terraza.id, "T", 1, 6, { cols: 6, startY: 480, seats: 2 });

  console.log("› Staff");
  const staff = [
    { name: "Laura", role: "WAITER" as const, pin: "1111", color: "#D8B67A" },
    { name: "Marcos", role: "WAITER" as const, pin: "2222", color: "#7AA7FF" },
    { name: "Chen", role: "KITCHEN" as const, pin: "3333", color: "#F2B84B" },
    { name: "Ana", role: "CASHIER" as const, pin: "4444", color: "#5BD69A", canDiscount: true },
    { name: "Pablo", role: "MANAGER" as const, pin: "9999", color: "#F06A6A", canDiscount: true },
  ];
  for (const s of staff) {
    await db.staffMember.create({ data: { restaurantId: r.id, name: s.name, role: s.role, color: s.color, canDiscount: s.canDiscount ?? false, pinHash: await hashPin(s.pin), pinLookup: pinLookup(r.id, s.pin), pinEncrypted: encryptPin(s.pin) } });
  }

  console.log("› Printers and routes");
  const cocina = await db.printer.create({ data: { restaurantId: r.id, name: "Cocina", connection: "AGENT_NETWORK", host: "192.168.1.50", port: 9100, isDefault: true } });
  const sushi = await db.printer.create({ data: { restaurantId: r.id, name: "Barra sushi", connection: "AGENT_NETWORK", host: "192.168.1.51", port: 9100 } });
  await db.printRoute.createMany({
    data: [
      { restaurantId: r.id, printerId: sushi.id, kdsStationId: cat.stationIds.sushi, docType: "KITCHEN_TICKET" },
      { restaurantId: r.id, printerId: cocina.id, kdsStationId: cat.stationIds.hot, docType: "KITCHEN_TICKET" },
      { restaurantId: r.id, printerId: cocina.id, kdsStationId: cat.stationIds.bar, docType: "DRINKS" },
      { restaurantId: r.id, printerId: cocina.id, docType: "BILL" },
    ],
  });

  console.log("› Pairing codes");
  const c4 = await db.table.findFirstOrThrow({ where: { restaurantId: r.id, code: "C4" } });
  const year = new Date(Date.now() + 365 * 86400_000);
  await db.pairingCode.deleteMany({ where: { code: { in: ["KIOSC4", "KIOSKR", "STAFF1", "KDSALL", "CAJA01", "AGENT1"] } } });
  await db.pairingCode.createMany({
    data: [
      { restaurantId: r.id, code: "KIOSC4", deviceType: "KIOSK", deviceName: "Tablet mesa C4", mode: "FIXED", assignedTableId: c4.id, expiresAt: year },
      { restaurantId: r.id, code: "KIOSKR", deviceType: "KIOSK", deviceName: "Tablet itinerante 1", mode: "ROAMING", expiresAt: year },
      { restaurantId: r.id, code: "STAFF1", deviceType: "STAFF", deviceName: "Tablet camareros", expiresAt: year },
      { restaurantId: r.id, code: "KDSALL", deviceType: "KDS", deviceName: "Pantalla cocina", expiresAt: year },
      { restaurantId: r.id, code: "CAJA01", deviceType: "CASHIER", deviceName: "Caja", expiresAt: year },
      { restaurantId: r.id, code: "AGENT1", target: "PRINT_AGENT", deviceName: "PC barra", expiresAt: year },
    ],
  });

  const counts = { products: await db.product.count({ where: { restaurantId: r.id } }), tables: await db.table.count({ where: { restaurantId: r.id } }) };
  console.log(`✓ Seed complete: ${counts.products} products, ${counts.tables} tables.`);
  console.log(`  Login ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
