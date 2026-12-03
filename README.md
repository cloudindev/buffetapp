# BuffetApp

SaaS multi-restaurante para **buffets libres y restaurantes de menú**:

- Pedidos por rondas desde la tablet de mesa o el móvil, con límites por persona, intervalos entre rondas y cuotas.
- Tablet de camarero, cocina (KDS), caja e impresión de comandas.
- Informes y backoffice completo.

La interfaz está en español por defecto e internacionalizada a inglés, francés y alemán.

## Qué incluye

| Pantalla | Ruta | Para quién |
|---|---|---|
| Landing pública, precios, alta | `/`, `/signup`, `/onboarding` | Restaurantes |
| Backoffice | `/app/[restaurant]/…` | Propietario / administrador / encargado |
| Emparejar dispositivo | `/pair` | Cualquier tablet o pantalla |
| Tablet de mesa (kiosko) | `/kiosk` | Comensales |
| Móvil del comensal | `/t/{qrToken}` (QR + PIN), `/n/{slug}` (NFC SUN), `/{slug}` (código + PIN), `/s/{sessionId}` | Comensales |
| Tablet de camarero | `/staff` | Camareros (PIN) |
| Cocina | `/kds` | Cocina (PIN) |
| Caja | `/cashier` | Caja (PIN) |
| Print Agent | `apps/print-agent` | PC o Raspberry del local |

Características clave:

- **Precios por franjas**: día, hora, festivos y vísperas, con prioridad. Se congelan al abrir la mesa.
- **Reglas de ronda**: platos por persona, minutos entre rondas (desde el envío o desde que se sirve), máximo de rondas y cuotas de menú del día. El servidor es la fuente de verdad.
- **Carrito compartido en tiempo real** entre el kiosko y los móviles de la mesa: SSE + Redis pub/sub, con resincronización al reconectar.
- **Acceso antifraude**: la mesa la abre siempre un empleado, el PIN rota cada 10 min, NFC NTAG 424 DNA SUN, límites de dispositivos y rate-limit. Ver [docs/SECURITY.md](docs/SECURITY.md).
- **Impresión de comandas**:
  - Vías: Print Agent (ESC/POS por TCP 9100 o USB), Star CloudPRNT y Epson Server Direct Print.
  - Rutas por estación o categoría, y cola con reintentos idempotentes.
- **Trazabilidad**: AuditLog de cada acción (quién abrió, anuló, descontó o cobró) e informe por camarero.
- **Kiosko PWA**: Wake Lock, pantalla completa, salida oculta con PIN, caché offline y cola de reintentos. Ver [docs/KIOSK.md](docs/KIOSK.md).

## Stack

- **Aplicación**: Next.js 16 (App Router, Server Actions, `proxy.ts`), React 19, TypeScript estricto, Tailwind CSS 4, Radix UI.
- **Datos**: Prisma 7 + PostgreSQL 16, Redis (pub/sub, locks, rate-limit).
- **Autenticación y pagos**: Better Auth (email, magic link, Google, TOTP 2FA), Stripe Billing.
- **Comunicaciones e i18n**: Resend, next-intl.
- **Ficheros**: S3 o MinIO, con sharp para WebP y blurhash, y @react-pdf para QR, alérgenos y tickets.
- **Tests**: Vitest (motores de negocio, NFC SUN, tenancy, ESC/POS) y Playwright (E2E).

```
apps/web            Next.js (backoffice, guest, staff, KDS, cashier, API)
  src/domain        pure business engines: pricing, rules, bill (tested)
  src/server        services, tenancy, realtime, NFC, printing, auth
  prisma            schema, migrations, seed
  e2e               Playwright scenarios (spec §13)
apps/print-agent    Node CLI: pairing, SSE stream, ESC/POS over TCP/USB, discovery
docs                PLAN, DECISIONS, SECURITY, KIOSK, DEPLOY, PRINTING, NFC, BILLING
```

## Desarrollo local

Requisitos: Node 22, pnpm 9, PostgreSQL 16 y Redis 7 (locales o `docker compose up -d postgres redis`).

```bash
pnpm install
cp apps/web/.env.example apps/web/.env       # rellena AUTH_SECRET, NFC_MASTER_KEY, IP_HASH_SALT
createdb buffetapp && createdb buffetapp_test
cd apps/web
pnpm prisma migrate deploy
DATABASE_URL=postgresql://localhost:5432/buffetapp_test pnpm prisma migrate deploy
pnpm db:seed                                  # restaurante "Demo Buffet Oviedo"
pnpm dev                                      # http://localhost:3100
```

### Datos de demostración

- **Panel**: `demo@buffetapp.es` / `Demo2026!`
- **PIN de personal**: Laura 1111, Marcos 2222 (camareros), Chen 3333 (cocina), Ana 4444 (caja, con descuentos), Pablo 9999 (encargado)
- **Códigos de emparejamiento** (válidos un año, reutilizables en la demo):

| Código | Dispositivo |
|---|---|
| `KIOSC4` | Kiosko fijo de la mesa C4 |
| `KIOSKR` | Kiosko itinerante |
| `STAFF1` | Tablet de camarero |
| `KDSALL` | Cocina |
| `CAJA01` | Caja |
| `AGENT1` | Print Agent |

- **Recorrido rápido**:
  1. Abre `/pair?code=STAFF1`, entra con el PIN 1111 y abre la mesa C4.
  2. En otra ventana abre `/pair?code=KIOSC4`: la carta aparece con el PIN de mesa.
  3. En el móvil, escanea el QR de C4 (Mesas y QR → PDF) e introduce ese PIN.

### Calidad

```bash
pnpm typecheck && pnpm lint && pnpm test     # en cada fase
pnpm test:e2e                                # Playwright: los 11 escenarios del §13
```

La suite E2E no toca tus datos de desarrollo:

- Compila la app en `.next-e2e` y la sirve en `http://localhost:3200`.
- Usa la base de datos `buffetapp_e2e` (se crea, migra y siembra en cada ejecución) y Redis db 1.
- Activa la API de pruebas (`/api/test/clock`, `/api/test/reset`) para mover el reloj del servidor.
- El escenario 10 arranca el Print Agent real (`apps/print-agent`) contra dos impresoras TCP 9100 simuladas.

Variables útiles: `E2E_SKIP_BUILD=1` reutiliza la última compilación; `E2E_BASE_URL` apunta a un servidor ya arrancado; `E2E_DATABASE_URL` y `E2E_REDIS_URL` cambian el destino.

## Despliegue

- **Vercel + Supabase + Upstash + S3**, o **Docker Compose** (app + Postgres + Redis + MinIO + Caddy). Ver [docs/DEPLOY.md](docs/DEPLOY.md).
- **Impresoras y Print Agent**: [docs/PRINTING.md](docs/PRINTING.md).
- **Etiquetas NFC SUN**: [docs/NFC.md](docs/NFC.md).
- **Planes y Stripe**: [docs/BILLING.md](docs/BILLING.md).

## Documentación

- [docs/PLAN.md](docs/PLAN.md): fases de construcción.
- [docs/DECISIONS.md](docs/DECISIONS.md): decisiones ante ambigüedades.
- [docs/SECURITY.md](docs/SECURITY.md): modelo de acceso a mesa, con diagrama de secuencia.
- [docs/KIOSK.md](docs/KIOSK.md): tablets Android con Fully Kiosk o PWA.
