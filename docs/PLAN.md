# BuffetApp — Plan de ejecución

Monorepo pnpm: `apps/web` (Next.js 16), `apps/print-agent` (Node), `docs/`.

## Fases

- [x] **1. Scaffolding y fundamentos** — monorepo, design system (tokens, componentes base, iconos de alérgenos), Docker Compose, Prisma, auth (Better Auth) y multi-tenancy (`tenantDb`).
- [x] **2. Backoffice** — restaurantes, zonas, mesas (QR/NFC/PDF), carta, alérgenos, menús, franjas, reglas, festivos, staff y dispositivos.
- [x] **3. Motores de negocio** — `resolveMenuPrice`, `validateRound`, `computeBill` con tests.
- [x] **4. Tiempo real** — SSE + Redis pub/sub, emparejamiento de dispositivos.
- [x] **5. Tablet de camarero** — plano, apertura de mesa, gestión de sesión.
- [x] **6. Experiencia de comensal** — kiosko + móvil, acceso seguro (PIN, NFC SUN, OCR), carrito compartido.
- [x] **7. KDS, caja, impresión y trazabilidad** — Print Agent, CloudPRNT/Epson SDP, rutas, cola, línea de tiempo.
- [x] **8. Informes y dashboard en vivo**.
- [x] **9. SaaS** — Stripe, planes, límites, landing, onboarding, i18n, legales.
- [x] **10. PWA/offline kiosko, pulido UX, accesibilidad, rendimiento**.
- [x] **11. Seed completo, E2E, README, docs y CI**.
