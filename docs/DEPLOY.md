# Despliegue

BuffetApp necesita:

- **Postgres 15+**
- **Redis**: tiempo real (pub/sub), locks y rate-limits
- **Almacenamiento S3** para las fotos de la carta
- Un **dominio con HTTPS**

Hay dos opciones probadas: **Vercel + servicios gestionados** o **Docker Compose** en un VPS.

## Variables de entorno

La referencia completa está en [`apps/web/.env.example`](../apps/web/.env.example). Las imprescindibles son:

| Variable | Descripción |
|---|---|
| `APP_URL`, `NEXT_PUBLIC_APP_URL` | URL pública, por ejemplo `https://buffetapp.es` (se usa en QR, emails y NFC) |
| `DATABASE_URL` | Postgres. Con *pooler* usa la URL agrupada |
| `DIRECT_URL` | Conexión directa o de sesión, solo para migraciones |
| `REDIS_URL` (o `KV_URL`) | Redis con soporte pub/sub (TCP, `rediss://` con TLS) |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `NFC_MASTER_KEY` | `openssl rand -base64 32`. No la rotes sin volver a grabar las etiquetas SUN |
| `IP_HASH_SALT` | `openssl rand -base64 32` |
| `CRON_SECRET` | Protege `/api/cron/cleanup` (limpieza RGPD diaria) |
| `S3_*` | Endpoint, bucket, credenciales y URL pública. Si se deja vacío se usa `./uploads` (solo con disco persistente) |

Opcionales:

- `RESEND_API_KEY`: sin ella, los emails se escriben en el log.
- `GOOGLE_CLIENT_*`
- `STRIPE_*`: sin ellas, la facturación funciona en modo demo; ver [BILLING.md](BILLING.md).
- `LEGAL_*`: datos del titular para el aviso legal.

## Opción A: Vercel

1. **Proyecto**: importa el repositorio y configúralo así:
   - Root directory: `apps/web`
   - Install: `pnpm install --frozen-lockfile`
   - Build: `pnpm prisma generate && pnpm next build`
   - Plan: el plan Hobby es solo para uso no comercial, así que un SaaS necesita **Pro**. Las conexiones SSE (`/api/realtime`, `/api/print-agent/stream`) usan `maxDuration: 300` y los clientes se reconectan solos y resincronizan (configurado en `apps/web/vercel.json`).
2. **Postgres (Supabase o Neon)**. En Supabase, en *Project → Connect*:
   - `DATABASE_URL`: el *transaction pooler* (puerto 6543), con `?sslmode=require&pgbouncer=true`.
   - `DIRECT_URL`: el *session pooler* (puerto 5432) para migraciones. El host `db.<ref>.supabase.co` es solo IPv6.
   - `DATABASE_CA_CERT`: el certificado de Supabase (*Project Settings → Database → SSL Configuration → Download certificate*). Pega el PEM completo o su base64. Supabase firma con su propia CA, que no está en el almacén de Node, y el driver `pg` trata `sslmode=require` como verificación completa: **sin esta variable la conexión TLS falla** (`self-signed certificate in certificate chain`). Con ella la conexión se verifica por completo.
3. **Redis**: Upstash (Vercel Marketplace → Upstash Redis) con TCP/TLS. Pon la URL `rediss://…` en `REDIS_URL`; Vercel la inyecta como `KV_URL` y BuffetApp acepta las dos.
4. **S3**: Cloudflare R2, AWS S3 o Supabase Storage (S3 compatible). Crea un bucket de lectura pública y pon su URL en `S3_PUBLIC_URL`.
5. **Migraciones** (desde tu máquina o desde CI):
   ```bash
   cd apps/web
   DIRECT_URL="postgresql://…:5432/postgres" pnpm prisma migrate deploy
   DIRECT_URL="postgresql://…:5432/postgres" pnpm db:seed:globals   # alérgenos y etiquetas
   # Opcional, restaurante demo:  DATABASE_URL="$DIRECT_URL" pnpm db:seed
   ```
6. **Dominio**: añade `buffetapp.es` y `www.buffetapp.es` (redirección al apex). En el registrador:
   - `A @ → 216.198.79.1` (o el valor que indique Vercel)
   - `CNAME www → cname.vercel-dns.com`
7. **Cron**: `vercel.json` programa `/api/cron/cleanup` a diario. Vercel envía `Authorization: Bearer $CRON_SECRET`.
8. **Stripe** (opcional): crea el producto y su precio (180 €/mes por unidad = restaurante), configura `STRIPE_PRICE` y el webhook `https://buffetapp.es/api/stripe/webhook`.

## Opción B: Docker Compose (VPS)

Requiere Docker 24+ y un dominio que apunte al servidor (puertos 80 y 443 abiertos).

```bash
git clone https://github.com/cloudindev/buffetapp.git && cd buffetapp
cp .env.docker.example .env        # DOMAIN y secretos
docker compose up -d --build
```

El stack levanta:

- **postgres**, **redis** y **minio**, con volúmenes persistentes.
- **minio-init**: crea el bucket con lectura pública.
- **migrate**: ejecuta `prisma migrate deploy` y siembra los catálogos globales en cada arranque (idempotente).
- **app**: Next.js en modo *standalone*, con usuario sin privilegios y healthcheck en `/api/health`.
- **cron**: llama a la limpieza diaria.
- **caddy**: HTTPS automático (Let's Encrypt), `www` redirigido al apex, sin buffering para SSE y fotos servidas en `/media/*`.

Restaurante de demostración (opcional):

```bash
docker compose run --rm migrate pnpm db:seed
```

Actualizar a una versión nueva:

```bash
git pull && docker compose up -d --build   # migrate corre antes que app
```

Copias de seguridad:

```bash
docker compose exec postgres pg_dump -U buffetapp buffetapp | gzip > backup-$(date +%F).sql.gz
docker compose exec minio mc mirror /data/buffetapp /backup/photos   # o rclone a otro bucket
```

## Escalado

- La app no guarda estado: puedes ejecutar varias réplicas detrás del balanceador. El tiempo real va por Redis pub/sub y los locks por Redis.
- Las conexiones SSE son de larga duración. El balanceador no debe *bufferizar* (`flush_interval -1` en Caddy, `proxy_buffering off` en nginx).
- Postgres: los índices por `restaurantId` cubren las consultas del servicio. Con pooler, usa el modo *transaction* para la app.

## Comprobación tras el despliegue

1. `GET /api/health` debe responder `{"ok":true,"checks":{"db":true,"redis":true}}`.
2. Crea una cuenta en `/signup` y un restaurante con la carta de demostración.
3. Empareja una tablet de camarero (`/pair`), abre una mesa y comprueba que el kiosko de esa mesa se activa solo.
4. Empareja el Print Agent ([PRINTING.md](PRINTING.md)) y usa **Imprimir prueba**.
