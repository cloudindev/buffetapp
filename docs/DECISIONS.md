# Decisiones técnicas

Registro de decisiones tomadas ante ambigüedades del enunciado.

| # | Decisión | Motivo |
|---|---|---|
| 1 | **Monorepo pnpm** con `apps/web` y `apps/print-agent`. | El agente de impresión es un binario independiente; comparte protocolo con la web. |
| 2 | **Next.js 16.5 con `cacheComponents: false`**. | La app es casi toda autenticada y en tiempo real; Cache Components obliga a envolver cada lectura de cookies en `<Suspense>`. Se usa `unstable_cache` + `revalidateTag` para la carta. |
| 3 | **Prisma 7.10 (estable)** con `@prisma/adapter-pg`. | La etiqueta `latest` de npm apuntaba a una RC de Prisma 8. |
| 4 | **Better Auth** para usuarios del backoffice (email+contraseña, magic link, Google, TOTP). Organización y membresías son tablas propias. | Control total del modelo multi-tenant (`Membership.restaurantIds` para MANAGER). |
| 5 | Empleados con PIN (`StaffMember`) **no son usuarios** de Better Auth: sesión propia `StaffSession` con caducidad por inactividad. | Las tablets se comparten; el PIN identifica a la persona, el dispositivo emparejado autoriza el restaurante. |
| 6 | El PIN de staff es único por restaurante (`pinLookup = sha256(restaurantId:pin)`) además del hash argon2. | Permite identificar al empleado solo con el PIN, sin elegir nombre, como piden las tablets compartidas. |
| 7 | **Reloj controlable** (`now()`) que en entornos de test lee un desplazamiento desde Redis (`ALLOW_TEST_API=1`). | E2E: "sábado 21:00" y "avanzar el reloj 8 minutos". Desactivado en producción. |
| 8 | Precio "Viernes noche, fines de semana y festivos" se modela con 3 reglas de mayor prioridad (viernes noche, sáb/dom todo el día, festivos). | La prioridad resuelve solapes con mediodía L-V. |
| 9 | Si no hay `S3_ENDPOINT`, las imágenes se guardan en disco (`/uploads`) y se sirven desde `/api/uploads/...`. | Permite desarrollar y testear sin MinIO. En Docker Compose se usa MinIO. |
| 10 | Si no hay `RESEND_API_KEY`, los emails (magic link) se escriben en el log del servidor. | Desarrollo sin proveedor externo. |
| 11 | Si no hay claves de Stripe, la facturación funciona en "modo sin Stripe": trial de 14 días y cambio de plan manual por OWNER en desarrollo. | Arrancar en local sin cuenta de Stripe. |
| 12 | Bloqueo de PIN de mesa **doble**: 5 fallos por IP+mesa → 5 min, y 20 fallos por mesa (todas las IPs) → 5 min. | El enunciado pide "por IP y por mesa". Un límite de 5 por mesa permitiría a un tercero bloquear a los comensales legítimos con 5 intentos; 20 frena ataques distribuidos sin ese efecto. |
| 13 | El PIN de staff admite 4–6 cifras, así que el teclado se envía con ✓ o Intro, no automáticamente a las 4 cifras. | Un envío automático a las 4 cifras impediría usar PIN de 5–6 cifras. |
| 14 | NFC **STATIC** graba en la etiqueta la misma URL del QR (`/t/{qrToken}`) y por tanto pide PIN; solo **SUN** entra sin PIN. | El enunciado define STATIC como "equivalente al QR". |
| 15 | Resolución de etiqueta SUN: el servidor prueba la clave *meta* de cada etiqueta SUN del restaurante hasta que el `PICCDataTag` descifrado es válido (y coincide el UID si está registrado). | La URL SUN no identifica la mesa (la plantilla es común por restaurante), y probar unas decenas de claves AES cuesta microsegundos. |
| 16 | La entrada NFC (`/n/{slug}`) es un Route Handler GET que crea el `SessionDevice` y redirige a `/s/{id}`. | Un Server Component no puede fijar cookies; la lectura NFC abre el navegador con un GET. |
| 17 | Los comensales (no los kioskos) reciben cambios de carta por un canal propio `menu:{restaurantId}`. | `restaurant:*` lleva avisos internos (llamadas, cuentas) que no deben ver los móviles. |
| 18 | Cola offline del kiosko en `localStorage` con las operaciones de carrito y envío, que se reproducen en orden al volver la red; el servidor revalida todo. | La spec pide "cola de reintentos para los envíos"; las Server Actions no se pueden cachear en el service worker. |
| 19 | El *service worker* solo se registra en producción y cachea navegaciones de `/kiosk`, `/s/*` y pantallas operativas (network-first), estáticos e imágenes (cache-first). Nunca cachea SSE ni POST. | Evita servir HTML antiguo en desarrollo y mantiene la carta disponible sin red. |
| 20 | Datos del titular de las páginas legales por variables `LEGAL_*`. | Cada despliegue tiene su propio responsable legal; no se inventan datos fiscales. |
| 21 | El día de servicio va de 05:00 a 05:00 hora local para dashboard, estadísticas e informes. | Las cenas que acaban pasada la medianoche cuentan en el día en que empezaron. |
| 22 | Tras una unión de mesas, los móviles de la mesa absorbida se redirigen a la sesión superviviente (`/s/{id}`). | Sus `SessionDevice` se mueven en la unión, así que la cookie sigue siendo válida. |
| 23 | TLS con Postgres gestionado: `DATABASE_CA_CERT` (CA del proveedor) para verificación completa; nunca se desactiva la verificación. | `pg` ≥ 8.13 trata `sslmode=require` como `verify-full` y la CA de Supabase no está en el almacén de Node. |
| 24 | Los E2E usan su propio entorno: build en `.next-e2e`, puerto 3200, BD `buffetapp_e2e` (se crea, migra y siembra en cada ejecución) y Redis db 1. | La suite reinicia datos y mueve el reloj del servidor; así nunca pisa el entorno de desarrollo. |
| 25 | `lastSeenAt` de dispositivos y Print Agents usa el reloj del servidor (`now()`), igual que el cálculo de "en línea". | Con el reloj de pruebas desplazado, mezclar `new Date()` y `now()` daba equipos falsamente desconectados. |
| 26 | El teclado de PIN no envía dos veces el mismo PIN (autoenvío al completar + Enter). | Cada PIN incorrecto cuenta para el bloqueo; un doble envío gastaba dos intentos. |
| 27 | El seed borra antes las líneas de pedido de la demo: `OrderItem → Product` es RESTRICT a propósito (un producto con historial se desactiva, no se borra). | Permite volver a sembrar una demo con pedidos sin relajar la integridad del historial. |
| 28 | Marca: el logo oficial (`docs/brand/logo-buffetapp.jpg`) se vectoriza en `public/brand/` (`logo.svg`/`mark.svg` con tinta ciruela #310A51 para fondos blancos; `logo-dark.svg`/`mark-dark.svg` con tinta crema para el tema oscuro; `logo-email.png` para emails). Color corporativo #FFB4AA en el logo y la interfaz, con texto #310A51 encima. Títulos en Outfit 600 en lugar de Fraunces. | El JPG tiene fondo blanco y la app es oscura: la tinta morada no se vería. El coral del JPG mide #FD9990, pero el color corporativo indicado es #FFB4AA. Contraste ciruela sobre coral ≈ 9,7:1. Outfit es una sans geométrica recta como el rótulo del logo. El tema claro (sin uso hoy) usa un coral más oscuro (#B8473B) porque #FFB4AA sobre blanco no da contraste para texto. |
