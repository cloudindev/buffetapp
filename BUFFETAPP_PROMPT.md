# PROMPT — BuffetApp (buffetapp.es)

> Copia todo este documento como prompt inicial del agente de desarrollo.

---

## 0. Rol y forma de trabajar

Eres un equipo senior completo (arquitecto, full-stack, UX/UI, QA y DevOps) y vas a construir **BuffetApp**, un SaaS multi-tenant para restaurantes buffet libre ("all you can eat") y de menú. Se publica en **https://buffetapp.es**.

**Reglas de ejecución (obligatorias):**

1. **Trabaja de principio a fin sin parar.** No me pidas confirmaciones. Si algo es ambiguo, elige la opción más razonable y profesional, apúntala en `docs/DECISIONS.md` y sigue.
2. Antes de programar, escribe `docs/PLAN.md` con las fases de la sección 14 y ve marcando cada casilla al terminarla.
3. **Todo tiene que funcionar de verdad**: nada de pantallas de mentira, `TODO`, datos falsos en el código ni botones sin acción. Cada flujo descrito aquí tiene que poder hacerse de principio a fin con los datos de ejemplo (seed).
4. Al terminar cada fase: `pnpm typecheck && pnpm lint && pnpm test`, y corrige todo lo que falle antes de seguir.
5. Al final ejecuta los tests E2E de la sección 13 y deja un `README.md` con la puesta en marcha en local y en producción.
6. Código, nombres de variables y commits en **inglés**. Interfaz en **español** por defecto, con i18n.

---

## 1. Visión del producto

BuffetApp sustituye la carta en papel y el "apunta el número en una hoja" por:

- **Tablets Android en modo kiosko** en las mesas (cargan una URL; no hay app nativa).
- **El móvil de cada comensal**, que entra en la mesa escaneando un QR o acercando el móvil a una etiqueta NFC.
- **Una tablet de camarero** para abrir mesas, controlar comensales y atender avisos.
- **Pantallas de cocina (KDS)** por estación, **caja** y un **backoffice** con informes.

Una cuenta (organización) puede tener **varios restaurantes**. Cada restaurante configura sus mesas, su carta (comida y bebidas), sus alérgenos, sus **menús de buffet con precios por franja horaria** y las **reglas de pedido** (límites por persona, tiempo entre rondas, etc.).

Los comensales piden por rondas desde la tablet o el móvil, la cocina recibe las comandas en tiempo real y, al final, **piden la cuenta y pagan en caja** al salir.

---

## 2. Stack técnico (fijo)

- **Next.js** (última versión estable, App Router, Server Actions, Route Handlers) + **TypeScript strict**.
- **Tailwind CSS v4** + **shadcn/ui** (Radix) + **lucide-react** + **Framer Motion** (microinteracciones, con moderación).
- **PostgreSQL 16** + **Prisma**.
- **Redis**: pub/sub para tiempo real, rate-limit y locks.
- **Tiempo real**: Server-Sent Events (`/api/realtime/...`) apoyados en Redis pub/sub. Si se cae la conexión, el cliente reconecta y vuelve a pedir el estado completo.
- **Auth**: Better Auth (o Auth.js v5) con email+contraseña, magic link y Google. 2FA (TOTP) opcional para OWNER/ADMIN. Login con **PIN de empleado** en tablets ya emparejadas.
- **Validación**: Zod en todas las entradas (formularios, acciones y APIs).
- **Estado de cliente**: TanStack Query + Zustand para el carrito compartido.
- **Imágenes**: subida a almacenamiento S3-compatible (OVH Object Storage / MinIO en local). Se procesan con `sharp` a WebP en 3 tamaños (thumb 320, card 640, full 1280) y se guarda un blurhash.
- **QR**: `qrcode` (generación de SVG/PNG/PDF) y lectura con `@zxing/browser` (cámara).
- **NFC**: Web NFC (`NDEFReader`, Chrome Android) para que el camarero lea etiquetas, y verificación de **NTAG 424 DNA SUN** en servidor (ver §6).
- **PDF**: `@react-pdf/renderer` (hojas de QR imprimibles, pre-cuentas e informes).
- **Gráficas**: Recharts.
- **i18n**: next-intl (es, en, fr, de). La carta admite traducciones por idioma.
- **Pagos SaaS**: Stripe Billing (planes y prueba de 14 días). **El cobro a los comensales no pasa por la app**: se paga en caja.
- **Email**: Resend (o SMTP configurable) con React Email.
- **Tests**: Vitest (unitarios, sobre todo el motor de reglas y de precios) y Playwright (E2E).
- **Despliegue**: Docker Compose (app + Postgres + Redis + MinIO + Caddy con HTTPS) para un VPS. Además, un `Dockerfile` de producción multi-stage y GitHub Actions para CI.
- **Calidad**: ESLint, Prettier, Husky + lint-staged. Sentry opcional mediante variable de entorno.

---

## 3. Roles y permisos

| Rol | Qué puede hacer |
|---|---|
| OWNER | Todo, incluida la facturación SaaS y borrar la organización |
| ADMIN | Todo excepto la facturación SaaS |
| MANAGER | Gestionar uno o varios restaurantes (carta, mesas, menús, reglas, informes, personal) |
| WAITER | Tablet de camarero: abrir/cerrar mesas, editar comensales, añadir bebidas, atender avisos |
| KITCHEN | KDS: ver y cambiar el estado de las comandas de su estación |
| CASHIER | Caja: ver cuentas abiertas, aplicar descuentos (si tiene permiso), marcar como cobrado |
| KIOSK (dispositivo) | Solo la experiencia de comensal de la mesa que tenga asignada |
| GUEST (móvil comensal) | Solo su sesión de mesa mientras esté abierta |

El aislamiento multi-tenant es estricto: **todas** las consultas filtran por `organizationId` (y por `restaurantId` cuando toca) mediante un helper central (`tenantDb(ctx)`). Añade tests que demuestren que un tenant no puede leer datos de otro.

---

## 4. Modelo de datos (orientativo; complétalo)

```
Organization(id, name, slug, plan, stripeCustomerId, trialEndsAt, createdAt)
User(id, email, name, ...)  Membership(userId, organizationId, role, restaurantIds[])
StaffMember(id, restaurantId, name, role, pinHash, active)   // empleados con PIN en tablets

Restaurant(id, organizationId, name, slug, address, lat, lng, timezone="Europe/Madrid",
  currency="EUR", vatRate=10, logoUrl, coverUrl, brandColor, openingHours JSON,
  geoFenceEnabled=false, geoFenceRadiusM=150, allowedPublicIps[], settings JSON)
Holiday(id, restaurantId, date, name, scope[NATIONAL|REGIONAL|LOCAL])  // + "víspera" calculada

Zone(id, restaurantId, name, sortOrder)                      // Sala, Terraza...
Table(id, restaurantId, zoneId, prefix, number, code /* "C4" = prefix+number */, seats,
  qrToken (opaco, 32+ chars, rotable), nfcMode[NONE|STATIC|SUN], nfcUid, nfcKeyEnc,
  nfcLastCounter, posX, posY, shape, active)

Device(id, restaurantId, type[KIOSK|STAFF|KDS|CASHIER], name, tokenHash, pairedAt,
  lastSeenAt, assignedTableId?, mode[FIXED|ROAMING], kdsStationId?, appVersion, battery?)

Allergen(id, code, nameI18n, icon)        // seed: los 14 de la UE (Reglamento 1169/2011)
DietaryTag(id, code, nameI18n, icon)      // vegetariano, vegano, sin gluten, picante 1/2/3, nuevo, recomendado

Category(id, restaurantId, kind[FOOD|DRINK|DESSERT], nameI18n, icon, sortOrder, active,
  kdsStationId?)
Product(id, restaurantId, categoryId, number /* nº de carta: 1, 91, 193… */, nameI18n,
  descriptionI18n, imageUrl, blurhash, allergens[], tags[], unitsLabel ("3 uds"),
  aLaCartePrice?, countsAsDishes=1, isMixed=false, active, soldOut, sortOrder, kdsStationId?)
KdsStation(id, restaurantId, name)        // Sushi, Cocina caliente, Barra…

BuffetMenu(id, restaurantId, name, type[UNLIMITED_ROUNDS|FIXED_QUOTA|TAKEAWAY],
  description, includesDrinks, includesDessert, active, color, sortOrder)
MenuPriceRule(id, menuId, label, daysOfWeek[], startTime, endTime, onHolidays[ANY|ONLY|EXCLUDE],
  excludeHolidayEve, adultPrice, childPrice, infantPrice=0, priority)
MenuProduct(menuId, productId, mode[INCLUDED|SUPPLEMENT|NOT_AVAILABLE], supplementPrice?,
  maxPerPersonPerRound?, maxPerSession?)
MenuCategoryRule(menuId, categoryId, mode, quotaPerPerson?)  // ej. menú del día: 4 platos + 1 bebida + café
MenuRules(menuId, maxDishesPerPersonPerRound, roundIntervalMinutes,
  intervalStartsOn[SENT|SERVED], maxRounds?, maxSessionMinutes?, childrenCountForLimit=true,
  infantsCountForLimit=false, drinksCountForLimit=false, wastePolicyText, extra JSON)
RestaurantRules(restaurantId, defaults…)  // reglas generales heredables por los menús

TableSession(id, restaurantId, tableId, menuId, priceRuleId, adults, children, infants,
  adultPriceSnapshot, childPriceSnapshot, status[OPEN|BILL_REQUESTED|PAID|CANCELLED],
  joinPin, joinPinRotatedAt, openedByStaffId, openedAt, closedAt, notes, maxDevices)
SessionDevice(id, sessionId, kind[KIOSK|GUEST], tokenHash, nickname, emoji, joinedVia[KIOSK|QR_PIN|NFC_SUN|STAFF],
  ipHash, userAgent, joinedAt, revokedAt)
CartItem(id, sessionId, productId, qty, note, addedByDeviceId)        // carrito compartido de la mesa
Order(id, sessionId, roundNumber, status[SENT|IN_PROGRESS|SERVED|CANCELLED], sentAt, servedAt, sentByDeviceId)
OrderItem(id, orderId, productId, qty, unitPrice /* 0 si incluido, suplemento o precio carta */,
  priceMode, note, status[PENDING|PREPARING|READY|SERVED|CANCELLED], kdsStationId)
ExtraCharge(id, sessionId, label, amount, qty)   // bebidas, postres o cargos que añade el camarero
Discount(id, sessionId, type[PERCENT|AMOUNT], value, reason, staffId)
Payment(id, sessionId, amount, method[CASH|CARD|OTHER], staffId, paidAt)
WaiterCall(id, sessionId, reason[HELP|DRINKS|BILL|OTHER], status, createdAt, resolvedAt)
AuditLog(id, organizationId, actor, action, entity, entityId, data, ip, createdAt)

PrintAgent(id, restaurantId, name, tokenHash, status[ONLINE|OFFLINE], lastSeenAt, version, hostInfo)
Printer(id, restaurantId, name, connection[AGENT_NETWORK|AGENT_USB|STAR_CLOUDPRNT|EPSON_SDP],
  printAgentId?, host?, port=9100, usbId?, deviceKey?, paperWidth[58|80], charset, copies,
  cutPaper=true, beep=false, active, isDefault)
PrintRoute(id, restaurantId, printerId, kdsStationId? | categoryId?, docType[KITCHEN_TICKET|BILL|DRINKS|TEST])
PrintJob(id, restaurantId, printerId, orderId?, sessionId?, docType, payload (ESC/POS base64 + texto),
  status[QUEUED|SENT|PRINTED|FAILED], attempts, error, createdAt, printedAt, requestedByStaffId?)
```

Todos los importes se guardan en **céntimos (Int)**. Las horas se calculan siempre con la zona horaria del restaurante.

---

## 5. Motores de negocio (con tests unitarios exhaustivos)

### 5.1 Resolución de precio del menú
`resolveMenuPrice(menu, restaurant, datetime)` devuelve la `MenuPriceRule` que aplica, según día de la semana, franja horaria, festivo y víspera de festivo, y la de mayor `priority` si coinciden varias. El precio queda **congelado** en `TableSession` en el momento de abrir la mesa.

**Seed obligatorio** (restaurante de ejemplo "Demo Buffet Oviedo"):

- Horario: 13:00–16:30 y 20:00–23:30, de lunes a domingo.
- **Menú Infinity · All you can eat** (UNLIMITED_ROUNDS, no incluye bebida ni postre):
  - Mediodía de lunes a viernes: 18,90 € adulto / 12,90 € infantil
  - Noches de lunes a jueves: 24,90 € / 12,90 €
  - Viernes noche, fines de semana y festivos: 26,90 € / 14,90 €
  - Menores de 3 años o de menos de 1 m: gratis. Entre 1 m y 1,30 m: precio infantil (se muestra al camarero como ayuda al abrir la mesa).
  - Reglas: máximo 4 platos por persona y ronda, una ronda cada 8 minutos, las bebidas no cuentan para el límite.
- **Menú del día** (FIXED_QUOTA): 16,90 € con 4 platos + 1 bebida + café, de lunes a jueves salvo víspera de festivo.
- **Takeaway** (TAKEAWAY): 27,90 € con 7 platos variados, sin productos `isMixed`.

Carta de ejemplo con numeración real por categorías: Entrantes (1–9), Sopas (21–23), Poke (31–33), Chirashi (34–36), Tartar (39–44), Temaki (50–59), Carpaccio/Tataki (61–82), Onigiri (71–73), Uramaki (91–118), Maki (130–144), Gunkan (150–163), Especiales (171–192), Nigiri (193–215), Dim sum (301–308), Arroz (321–326), Tallarines (331–336), Fritos (340–369), Teppanyaki (370–378), Salteados (380–390). Mete al menos 60 productos realistas con alérgenos correctos, más bebidas (refrescos, cerveza, vino, agua, café) y postres con precio de carta. Añade también 2 productos marcados como **SUPPLEMENT** dentro del buffet (por ejemplo "Nigiri de toro +3,50 €" y "Ostra +2,00 €") para demostrar que un producto puede estar en el menú con coste añadido en lugar de a 0 €.

### 5.2 Motor de reglas de pedido
`validateRound(session, cartItems, now)` se ejecuta **en servidor**, dentro de una transacción y con lock de Redis por sesión para evitar envíos dobles. Comprueba:

- Que la sesión está en estado `OPEN` y el dispositivo no está revocado.
- Que ha pasado el intervalo desde la ronda anterior (contando desde el envío o desde que se sirvió, según `intervalStartsOn`).
- El límite de platos de la ronda: `maxDishesPerPersonPerRound × comensales que cuentan`, sumando `countsAsDishes` de cada producto y teniendo en cuenta qué categorías cuentan.
- Los límites por producto y por sesión, las rondas máximas y la duración máxima.
- En FIXED_QUOTA, la cuota total por persona y categoría.
- Que cada producto esté disponible (no `soldOut`) y no esté excluido del menú.

Devuelve errores **legibles y accionables** ("Puedes enviar 2 platos más en esta ronda", "Próxima ronda en 03:12"). La interfaz muestra los mismos cálculos en vivo, pero **la fuente de verdad es el servidor**.

### 5.3 Cálculo de la cuenta
`computeBill(session)` suma los comensales por precio congelado, los suplementos, los productos a precio de carta (bebidas y postres), los cargos extra y los descuentos, y desglosa el IVA incluido (10 % por defecto, configurable). Genera una **pre-cuenta** (pantalla + PDF/impresión de 80 mm).

> La app **no emite facturas fiscales**. Deja una interfaz `PosIntegration` (webhook/exportación) para enviar la cuenta al TPV del restaurante, que es quien factura.

---

## 6. Acceso seguro a la mesa (antifraude): diseño obligatorio

Objetivo: **nadie puede pedir si no está físicamente sentado en una mesa que un camarero ha abierto.** El QR es estático y se puede fotografiar y compartir, así que por sí solo **nunca** da acceso para pedir.

### 6.1 Principio: la mesa la abre siempre un empleado
- Una mesa sin `TableSession` abierta **no acepta pedidos**. Quien escanee su QR ve: *"Mesa C4 · Aún no está abierta. Un camarero la abrirá en breve."*
- El camarero, desde la tablet de staff, abre la mesa escaneando su QR (cámara), leyendo su etiqueta NFC (Web NFC) o eligiéndola en el plano de sala. Después indica **adultos / niños / bebés** y el **menú** (con el precio que aplica ahora mismo) y confirma. En ese momento se crea la sesión.
- Al abrirse, la tablet kiosko de esa mesa se activa al instante (por SSE) y muestra la carta.

### 6.2 Dos modos de tablet kiosko
- **FIXED**: la tablet está emparejada con una mesa concreta. Se activa sola cuando el camarero abre esa mesa.
- **ROAMING**: el camarero lleva la tablet, abre la mesa desde la propia tablet con su PIN, que pasa a modo kiosko asignado a esa mesa, y la deja allí. Para salir del modo kiosko hace falta el PIN de staff (botón oculto: mantener pulsado el logo 3 s).

### 6.3 Unirse con el móvil (capas de seguridad)
1. **QR → PIN de mesa.** El QR lleva a `buffetapp.es/t/{qrToken}`. Si la mesa está abierta, se pide un **PIN de 4 dígitos** que se ve en la tablet kiosko de la mesa (y en la del camarero). El PIN **rota cada 10 minutos** y al cerrar la sesión. Quien ya se haya unido sigue dentro gracias a una cookie firmada (httpOnly, SameSite=Lax, ligada a `SessionDevice`).
2. **NFC con NTAG 424 DNA SUN (modo PRO, recomendado).** Cada vez que se acerca un móvil, la etiqueta genera una URL única con contador y CMAC cifrado (`/n/{restaurantSlug}?picc_data=…&cmac=…`). El servidor descifra con la clave AES de esa etiqueta, comprueba el CMAC y que el contador sea **mayor que el último usado** (impide reutilizarla). Como demuestra presencia física, **no pide PIN**. Implementa la verificación SUN (AES-128, SDMMAC) con tests y vectores de prueba, y una pantalla de alta de etiquetas que genera y guarda las claves cifradas (AES-GCM con `NFC_MASTER_KEY`) y explica paso a paso cómo grabarlas con NXP TagXplorer/TagWriter.
   - **Modo STATIC** (NTAG213/215, más barato): URL fija equivalente al QR, así que también pide PIN.
   - *Nota en la interfaz*: los móviles **no leen RFID de 125 kHz**; hay que usar **NFC de 13,56 MHz** (NTAG).
3. **Introducir el código a mano**: en `buffetapp.es/{restaurantSlug}` se escribe "C4" y el PIN. Opcionalmente se puede **hacer una foto al número** (OCR con Tesseract.js en el cliente) para rellenar el código de mesa.
4. **Límites**: `maxDevices = comensales + 2` por sesión. El camarero ve los dispositivos conectados y puede expulsar a cualquiera. Los intentos de PIN tienen rate-limit por IP y por mesa (5 intentos y luego 5 minutos de bloqueo). Cada acceso queda en el `AuditLog`.
5. **Señales opcionales (desactivadas por defecto, configurables por restaurante)**: geovalla por GPS (radio configurable, se usa como señal y no como única barrera, porque en interiores falla) y lista de IPs públicas del wifi del local.
6. **Al cerrar o cobrar** la sesión se revocan todos los `SessionDevice`, los móviles ven "Gracias por tu visita" y el kiosko vuelve a la pantalla de espera.
7. El `qrToken` se puede **regenerar** desde el backoffice (invalida los QR impresos anteriores y genera un PDF nuevo).

Documenta este modelo en `docs/SECURITY.md` con un diagrama de secuencia en Mermaid.

---

## 7. Aplicaciones y rutas

```
/                         Landing pública SaaS (oscura, premium): hero, funciones, cómo funciona, precios, FAQ, contacto
/login /signup /onboarding  Alta: organización → primer restaurante → importar plantilla de carta demo (opcional)
/app                      Backoffice (OWNER/ADMIN/MANAGER)
  /app/[restaurant]/dashboard       KPIs en vivo
  /app/[restaurant]/floor           Plano de sala (arrastrar y soltar mesas, estados en vivo)
  /app/[restaurant]/tables          CRUD de mesas y zonas, alta masiva (prefijo C, del 1 al 20), QR/NFC, PDF imprimible
  /app/[restaurant]/menu            Carta: categorías (comida, bebidas, postres) y productos (foto, título, descripción, alérgenos, etiquetas, nº, traducciones)
  /app/[restaurant]/buffet-menus    Menús de buffet: franjas de precio, qué incluye cada uno (matriz producto × menú), reglas
  /app/[restaurant]/rules           Reglas generales del restaurante (heredables)
  /app/[restaurant]/allergens       Vista de alérgenos y exportación de la ficha obligatoria (PDF)
  /app/[restaurant]/holidays        Festivos (precarga nacionales y de Asturias; edición libre)
  /app/[restaurant]/devices         Emparejar tablets (código de 6 caracteres), estado, batería, última conexión
  /app/[restaurant]/staff           Camareros, cocina y caja: alta, PIN y trazabilidad
  /app/[restaurant]/printing        Agentes de impresión, impresoras, rutas, plantilla de ticket y cola de trabajos
  /app/[restaurant]/reports         Informes
  /app/[restaurant]/settings        Marca, horarios, IVA, idiomas, seguridad (geovalla, IPs), integraciones
  /app/billing                      Plan SaaS (Stripe Customer Portal)
/pair                     Emparejar dispositivo (introducir el código y queda guardado de forma permanente)
/kiosk                    Experiencia de comensal en tablet (pantalla de espera ↔ carta)
/staff                    Tablet de camarero (login por PIN)
/kds                      Pantalla de cocina por estación
/cashier                  Caja
/t/[qrToken]  /n/[slug]  /[slug]   Entrada del comensal con el móvil
/s/[sessionId]            Experiencia de comensal en móvil
```

### 7.1 Experiencia de comensal (kiosko y móvil, mismo componente adaptativo)

Corrige los problemas de la app de referencia (precios "€0" que confunden, rejilla de fotos enormes, alérgenos mezclados con etiquetas, "A enviar", erratas como "Picnate", ninguna información sobre las reglas):

- **Cabecera fija**: mesa "C4", menú y comensales, **estado de la ronda** (anillo de progreso "3 / 8 platos"), **cuenta atrás hasta la próxima ronda**, selector de idioma, botón *Llamar al camarero*.
- **Tablet en horizontal (3 columnas)**: carril de categorías a la izquierda (iconos + texto, con *scroll-spy*), rejilla central de productos (3–4 columnas, imagen 4:3 con blurhash, nº, nombre, iconos de alérgenos, etiquetas y una insignia **"Incluido"** o **"+2,50 €"**; **nunca "€0"**) y **panel del pedido** siempre visible a la derecha.
- **Móvil**: categorías en chips horizontales, lista o rejilla de 2 columnas y el carrito en un *bottom sheet* que se mantiene abierto.
- **Pedido rápido por número**: teclado numérico grande ("91 ×2") porque en los buffets la gente pide por número. Además, buscador por nombre o número.
- **Filtro de alérgenos**: el comensal marca lo que **no puede tomar** y los platos que lo contienen se atenúan con aviso (o se ocultan, a su elección). Los alérgenos (14 de la UE) van **separados** de las etiquetas (vegano, picante, etc.). Al tocar un plato se abre una ficha con foto grande, descripción completa y alérgenos con nombre.
- **Carrito compartido en tiempo real** entre el kiosko y los móviles de la mesa: cada línea muestra quién la añadió (emoji o apodo). Botón principal: **"Enviar ronda 3 (6 platos)"**. Si se supera el límite, se bloquea con un mensaje claro.
- **Historial de rondas**: cada plato con su estado (enviado, preparando, listo, servido).
- **Bebidas y postres**: sección propia con precio de carta. Se suman a la cuenta y no cuentan para el límite (configurable).
- **Pedir la cuenta**: resumen (comensales × precio + suplementos + bebidas) → confirmar → la sesión pasa a `BILL_REQUESTED`, aviso a caja y al camarero, y pantalla de *"Pasa por caja al salir. ¡Gracias!"*.
- **Kiosko**: pantalla de espera elegante con el logo del restaurante y "Esperando a que el camarero abra la mesa". Wake Lock API, pantalla completa, sin menús del navegador, vuelta automática a la portada tras inactividad, modo offline con la carta en caché (PWA + service worker) y cola de reintentos para los envíos. Instrucciones en `docs/KIOSK.md` para Android: Fully Kiosk Browser (recomendado) o PWA de Chrome con fijación de pantalla.

### 7.2 Tablet de camarero
- Plano de sala con colores por estado: libre, abierta, ronda pendiente, pide la cuenta, llamada. Tiempo transcurrido en cada mesa.
- **Abrir mesa**: escanear QR o NFC o tocar la mesa → stepper grande de adultos, niños y bebés (con la ayuda de alturas) → elegir menú (se marca el que corresponde a la hora actual, con su precio) → abrir. Se muestra el PIN de la mesa y el kiosko vinculado.
- Durante el servicio: cambiar comensales o menú, añadir bebidas o cargos, anular líneas, ver y expulsar dispositivos, cambiar o unir mesas, atender llamadas, marcar platos como servidos.
- Notificaciones en vivo con sonido y vibración.

### 7.3 KDS (cocina)
- Columnas por estado. Cada tarjeta muestra mesa, ronda, hora, cronómetro con colores (verde, ámbar, rojo según SLA configurable) y platos con nº, cantidad y nota.
- Filtro por estación. Botones grandes para empezar, marcar listo o marcar todo. Modo "agrupar por plato" (por ejemplo, 14 × Ura sake en total) para preparar en lote.
- Sonido cuando entra una comanda nueva.

### 7.4 Caja
- Lista de sesiones abiertas o pendientes de cobro → detalle de la cuenta → descuento (con permiso) → método de pago → **cobrado**, que cierra la sesión, revoca los dispositivos e imprime la pre-cuenta.

### 7.5 Backoffice: detalles clave
- **Mesas**: alta individual o masiva. El código se forma con prefijo y número ("C" + 4 = "C4"). Al crearse se generan **automáticamente** el `qrToken`, el QR (SVG/PNG) y el registro NFC preparado. Exportación a **PDF de pegatinas o tent cards** (A4 con varias por hoja, A6, 5×5 cm) con el logo, "Mesa C4", el QR y el texto "Escanea o acerca tu móvil".
- **Productos**: subir la foto arrastrando, con recorte 4:3. Selector visual de alérgenos con iconos, duplicar, activar o desactivar, **agotado al momento** (se ve en tiempo real en todas las mesas), reordenar arrastrando e importar/exportar CSV.
- **Menús**: editor de franjas de precio con vista de calendario semanal ("¿qué precio se aplica el sábado a las 21:00?" con simulador) y matriz producto × menú (incluido, suplemento con precio, no disponible) con edición por categoría.
- **Reglas**: formulario claro con vista previa en lenguaje natural ("Máx. 4 platos por persona cada 8 minutos; las bebidas no cuentan").

### 7.5 bis Impresión de comandas (obligatorio, configurable por el ADMIN)

Cada ronda que envían los comensales **se imprime automáticamente** en la impresora de comandas del restaurante, además de aparecer en el KDS. El ADMIN/MANAGER lo configura todo en `/app/[restaurant]/printing`.

**Arquitectura**: la app está en la nube y la impresora en la red local del restaurante, así que no se puede imprimir "directo". Implementa estas vías:

1. **BuffetApp Print Agent (vía principal)**: un agente ligero en Node.js (carpeta `apps/print-agent`, empaquetado con `pkg` para Windows, macOS y Linux/Raspberry Pi, más imagen Docker) que se instala en un PC o una Raspberry del local.
   - Se empareja con un código de 6 caracteres (igual que las tablets) y abre una conexión **saliente** (WebSocket o SSE + ACK por HTTPS) con buffetapp.es, así que no hay que abrir puertos en el router.
   - Recibe los `PrintJob` y los manda en **ESC/POS** a impresoras de red (TCP 9100) o USB. Contesta con el estado (impreso o error) y se reconecta solo.
   - Descubre impresoras en la red local (escaneo del puerto 9100 y mDNS) para que el ADMIN las dé de alta con un clic.
   - Se instala como servicio que arranca con el sistema, y la guía va en `docs/PRINTING.md`.
2. **Impresoras con impresión en la nube nativa, sin agente**: Star **CloudPRNT** y Epson **Server Direct Print**. La impresora consulta un endpoint de buffetapp.es (`/api/print/cloudprnt/[deviceKey]`, `/api/print/epson-sdp/[deviceKey]`) y recoge sus trabajos.
3. Deja la interfaz `PrintProvider` preparada para añadir más (por ejemplo PrintNode) sin tocar el resto.

**Configuración en el backoffice**:
- Alta de agentes e impresoras con su estado en vivo (online/offline, último contacto, trabajos en cola) y **botón de "Imprimir prueba"**.
- **Rutas de impresión**: qué se imprime en cada impresora según la estación KDS o la categoría (por ejemplo, sushi en la impresora de la barra de sushi, calientes en cocina y bebidas en barra). Una ronda se **divide en varios tickets** según estas rutas. Hay una impresora por defecto para lo que no tenga ruta.
- Opciones por impresora: ancho de papel (58/80 mm), juego de caracteres (acentos y ñ correctos, CP858/CP1252), nº de copias, corte de papel, pitido y tamaño de letra grande para los números de plato.
- Interruptores: imprimir rondas automáticamente sí/no, imprimir pre-cuenta en caja, imprimir bebidas que añade el camarero.
- **Plantilla del ticket de comanda**: nombre del restaurante, **MESA C4** en grande, ronda nº, hora, comensales, menú, camarero que abrió la mesa, líneas "**2 × 91** Ura sake salmón" con nota, y un código corto de la comanda. Vista previa en pantalla.
- **Cola y fiabilidad**: si la impresora o el agente están caídos, el trabajo queda en cola y se reintenta con backoff. Aviso en vivo al camarero, KDS y backoffice ("Impresora Cocina sin conexión, 3 comandas pendientes"). Historial de trabajos con **reimprimir** (queda registrado quién reimprimió). Idempotencia: una ronda nunca se imprime dos veces por un reintento.

### 7.5 ter Camareros y trazabilidad

- El ADMIN/MANAGER crea **usuarios camarero** (y de cocina o caja) en `/app/[restaurant]/staff`: nombre, rol, restaurante(s), PIN personal de 4–6 dígitos, foto o avatar opcional, activo/inactivo. Puede restablecer el PIN, y los empleados dados de baja no se borran (se desactivan para conservar el histórico).
- En las tablets compartidas cada empleado **se identifica con su PIN** antes de abrir una mesa. La sesión de staff caduca tras X minutos de inactividad (configurable) para que nadie opere con el usuario de otro.
- **Toda acción queda trazada con el empleado**: quién abrió la mesa (y cuándo, con cuántos comensales y qué menú), quién cambió comensales o menú, quién añadió bebidas, anuló líneas, aplicó descuentos, expulsó dispositivos, reimprimió comandas, cobró y cerró.
- Ficha de la sesión de mesa con **línea de tiempo** completa (eventos del `AuditLog`).
- Informe **por camarero**: mesas abiertas, comensales dados de alta, facturación de sus mesas, tiempo de respuesta a llamadas, anulaciones y descuentos, con filtro por fechas y exportación.

### 7.6 Informes (filtros por restaurante y fechas; exportación CSV y PDF)
- **En vivo**: mesas ocupadas o libres, comensales en sala, rondas en cocina, tiempo medio de preparación, llamadas pendientes.
- **Ventas**: facturación por día, servicio (mediodía o noche) y menú; ticket medio por comensal; suplementos y bebidas.
- **Comensales**: adultos, niños y bebés; ocupación por franja; rotación de mesas; duración media de la sesión.
- **Cocina**: platos más pedidos (top y bottom), unidades por plato y por estación, tiempos de preparación y servicio, mapa de calor de pedidos por hora.
- **Operación**: rondas por sesión, platos por comensal (control de desperdicio), llamadas al camarero y tiempo de respuesta, rendimiento por empleado.
- **Comparativas** con el periodo anterior.

---

## 8. Diseño UX/UI: modo oscuro, elegante y muy usable

**Dirección estética**: restaurante premium por la noche. Fondo casi negro cálido, superficies con poca elevación, un único acento champán/dorado, fotografía de comida como protagonista y tipografía con carácter. Nada de rojo chillón ni bordes duros.

**Tokens (CSS variables + Tailwind theme):**
```
--bg: #0B0B0E;  --surface: #141418;  --surface-2: #1C1C22;  --surface-3: #25252D;
--border: rgba(255,255,255,0.08);  --text: #F4F1EA;  --text-muted: #A3A0A8;  --text-subtle: #6E6B75;
--accent: #D8B67A (champán);  --accent-fg: #17130B;  --accent-soft: rgba(216,182,122,0.14);
--success: #5BD69A;  --warning: #F2B84B;  --danger: #F06A6A;  --info: #7AA7FF;
radius: 14px tarjetas / 999px chips;  sombras suaves + borde interior 1px
```
- **Tipografía**: *Fraunces* (o *Cormorant Garamond*) para títulos y nombres de restaurante; *Inter* (o *Geist*) para la interfaz, con números tabulares en precios y contadores.
- **Kiosko táctil**: objetivos táctiles de **al menos 56 px**, texto base de 18 px, nada que dependa del *hover*, retroalimentación al pulsar en menos de 100 ms (escala 0.97 + háptica en móvil), animaciones de 150–250 ms y `prefers-reduced-motion` respetado.
- **Accesibilidad**: contraste AA, foco visible, etiquetas ARIA, iconos de alérgenos siempre con texto o tooltip y nunca diferenciados solo por color.
- **Estados vacíos, cargas (skeletons) y errores** diseñados en todas las pantallas.
- **Iconos de alérgenos**: diseña un set SVG propio y coherente (línea fina, 24 px, círculo de color tenue por alérgeno) para los 14 de la UE y las etiquetas. Que sea original y no copie sets de terceros.
- La marca del restaurante (logo, color de acento opcional) se aplica a la experiencia del comensal. BuffetApp solo aparece como "Powered by BuffetApp", discreto.
- El backoffice también es oscuro (con interruptor a claro opcional): barra lateral colapsable, tablas con TanStack Table, *command palette* (⌘K) y formularios con autoguardado donde tenga sentido.

---

## 9. Tiempo real (canales)
- `restaurant:{id}` → plano de sala, avisos al camarero y caja, agotados.
- `session:{id}` → carrito compartido, estado de las rondas, PIN rotado, cierre.
- `kds:{restaurantId}:{stationId}` → comandas.
- `device:{id}` → asignación y desasignación del kiosko, revocaciones.

Los eventos llevan tipos en una unión discriminada de TypeScript compartida entre cliente y servidor. Cada cliente sigue el patrón *heartbeat*, reconexión y re-sincronización.

---

## 10. SaaS y planes
- Planes de ejemplo (configurables en Stripe): **Starter** (1 restaurante, 15 mesas), **Pro** (3 restaurantes, mesas ilimitadas, NFC SUN, informes avanzados), **Business** (ilimitado, varios usuarios, API). Prueba de 14 días sin tarjeta.
- Límites aplicados en servidor y avisos de mejora de plan en la interfaz. Webhooks de Stripe idempotentes.
- Onboarding guiado con checklist (crear mesas → imprimir QR → cargar carta → crear menú → emparejar tablet → primera mesa de prueba).

---

## 11. Seguridad general y RGPD
- Cookies httpOnly y Secure. CSRF cubierto por Server Actions y comprobación del origen en los Route Handlers. CSP estricta. Rate-limit en auth, PIN y envío de rondas.
- Tokens de dispositivo y de sesión: aleatorios de 256 bits, guardados como hash (SHA-256). PIN de staff con argon2.
- Los comensales no dejan datos personales. Las IPs se guardan como hash con sal y se borran a los 30 días.
- `AuditLog` para las acciones sensibles (abrir y cerrar mesa, anulaciones, descuentos, expulsiones, regenerar QR).
- Páginas legales básicas: aviso legal, privacidad y cookies.

---

## 12. Rendimiento
- Carta precargada y cacheada (revalidación por etiqueta cuando cambia). Imágenes `next/image` con tamaños responsive. LCP por debajo de 2 s en una tablet Android de gama media.
- Paginación y agregaciones en SQL para los informes (vistas materializadas o tablas de resumen diarias).

---

## 13. Tests y criterios de aceptación (Definition of Done)

**Unitarios (Vitest)**: `resolveMenuPrice` (todas las franjas del seed, festivos, vísperas, cambio de horario), `validateRound` (límites, intervalos, cuotas, niños, bebidas), `computeBill`, verificación NFC SUN (vectores de prueba de NXP), rotación de PIN y aislamiento multi-tenant.

**E2E (Playwright) — tienen que pasar:**
1. Alta de cuenta → crear restaurante → alta masiva de mesas C1–C10 → descargar el PDF de QR.
2. Crear un producto con foto y alérgenos → aparece en el kiosko.
3. El camarero abre C4 (2 adultos + 1 niño, Infinity, sábado 21:00 → 26,90 € / 14,90 €) → el kiosko emparejado se activa solo.
4. Un móvil entra por QR sin PIN → bloqueado. Con el PIN correcto → entra. Con un PIN incorrecto 5 veces → bloqueado.
5. El carrito se sincroniza entre el kiosko y el móvil. Enviar 13 platos (límite 12) → error claro. Enviar 12 → OK. Intentar otra ronda antes de 8 minutos → cuenta atrás. Avanzar el reloj → OK.
6. El KDS recibe la comanda → preparando → listo. El comensal ve los estados en vivo.
7. Producto con suplemento + 2 bebidas → la cuenta es correcta. Pedir la cuenta → caja → cobrado → los dispositivos quedan revocados y el kiosko vuelve a la portada.
8. Una URL QR de una mesa cerrada no permite pedir. Una URL NFC SUN reutilizada (mismo contador) es rechazada.
9. Los informes reflejan la sesión anterior, incluido el informe por camarero con el empleado que abrió la mesa.
10. Al enviar una ronda con sushi y platos calientes se crean 2 `PrintJob` según las rutas, y el Print Agent (en modo simulado contra un servidor TCP 9100 de prueba) los recibe en ESC/POS y los confirma como impresos. Con el agente desconectado quedan en cola, se avisa y se imprimen al volver, **sin duplicados**.
11. El ADMIN crea un camarero con PIN; el camarero entra en la tablet con su PIN y abre una mesa, y su nombre aparece en el ticket impreso y en la línea de tiempo de la sesión.

---

## 14. Fases (ejecútalas todas seguidas)
1. Scaffolding, design system (tokens, componentes base, iconos de alérgenos), Docker Compose, Prisma, auth y multi-tenancy.
2. Backoffice: restaurantes, zonas, mesas (QR/NFC/PDF), carta, alérgenos, menús, franjas, reglas, festivos, staff y dispositivos.
3. Motores de negocio (precio, reglas, cuenta) con tests.
4. Tiempo real (SSE + Redis) y emparejamiento de dispositivos.
5. Tablet de camarero y apertura de mesa.
6. Experiencia de comensal (kiosko + móvil), acceso seguro (PIN, NFC SUN, OCR) y carrito compartido.
7. KDS, caja, **impresión de comandas** (Print Agent + CloudPRNT/Epson SDP, rutas, cola) y trazabilidad por camarero.
8. Informes y dashboard en vivo.
9. SaaS: Stripe, planes, límites, landing pública, onboarding, i18n, páginas legales.
10. PWA/offline del kiosko, pulido de UX, accesibilidad y rendimiento.
11. Seed completo, tests E2E, README, `docs/` (DECISIONS, SECURITY, KIOSK, DEPLOY) y CI.

## 15. Variables de entorno (`.env.example`)
```
DATABASE_URL, REDIS_URL, APP_URL=https://buffetapp.es, AUTH_SECRET,
GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, RESEND_API_KEY, EMAIL_FROM,
S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY, S3_PUBLIC_URL,
STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_STARTER, STRIPE_PRICE_PRO, STRIPE_PRICE_BUSINESS,
NFC_MASTER_KEY, IP_HASH_SALT, SENTRY_DSN (opcional)
```

**Empieza ya por la fase 1 y no te detengas hasta completar la fase 11 con todos los tests en verde.**
