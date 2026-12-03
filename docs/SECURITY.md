# Seguridad y antifraude de mesa

Objetivo: **nadie puede pedir si no está físicamente sentado en una mesa que un camarero ha abierto.**
El QR de la mesa es estático (se puede fotografiar y compartir), así que por sí solo **nunca** da acceso para pedir.

## 1. Principio: la mesa la abre siempre un empleado

- Sin `TableSession` en estado `OPEN` no hay pedidos. Quien escanea el QR ve *"Mesa C4 · Aún no está abierta"*.
- El camarero abre la mesa desde `/staff` (tablet emparejada + PIN personal) escaneando el QR, leyendo la etiqueta NFC (Web NFC) o tocando la mesa en el plano. Indica adultos, niños y bebés y el menú, con el precio vigente ya preseleccionado.
- Al abrirse, el servidor publica `kiosk.assigned` por SSE y la tablet kiosko de la mesa muestra la carta al instante.
- Cada acción queda en `AuditLog` con el actor (`staff:<id>`, `user:<id>`, `device:<id>`, `guest:<sessionDeviceId>`).

## 2. Identidades y credenciales

| Actor | Cómo se autentica | Dónde vive | Caducidad |
|---|---|---|---|
| Propietario / admin / encargado | Email + contraseña (Better Auth, argon2), magic link, Google; 2FA TOTP opcional | Cookie `ba.session_token` (httpOnly, Secure, SameSite=Lax) | 7 días |
| Dispositivo (kiosko, camarero, KDS, caja) | Código de 6 caracteres de un solo uso generado en el panel (caduca a los 30 min) | Cookie `ba_device` con un token aleatorio de 256 bits; en BD solo `sha256(token)` | 5 años, revocable |
| Empleado | PIN personal de 4–6 cifras sobre un dispositivo emparejado | `StaffSession` + cookie `ba_staff`; PIN guardado con argon2id y `pinLookup = sha256(restaurantId:pin)` | Inactividad configurable (15 min por defecto) |
| Comensal (móvil) | QR + PIN de mesa, NFC SUN o código de mesa + PIN | `SessionDevice` + cookie `ba_guest` (httpOnly, Secure, SameSite=Lax), token aleatorio y solo su hash en BD | Hasta que se cobra o anula la mesa |
| Print Agent | Código de emparejamiento → token Bearer | Fichero de configuración local del agente; en BD solo el hash | Revocable |
| Impresora CloudPRNT / Epson SDP | `deviceKey` aleatorio en la URL de sondeo | Configuración de la impresora | Regenerable |

## 3. Unirse con el móvil

1. **QR + PIN de mesa.** `/t/{qrToken}` (24 bytes aleatorios). El PIN de 4 cifras **rota cada 10 minutos** (configurable) y se ve en la tablet kiosko y en la del camarero. Quien ya se unió sigue dentro con su cookie.
2. **NFC NTAG 424 DNA SUN (sin PIN).** Cada lectura genera `/n/{slug}?picc_data=…&cmac=…`. El servidor descifra `picc_data` con la clave *meta* AES-128 de la etiqueta, recalcula el SDMMAC con la clave de sesión derivada de la clave *file*, compara en tiempo constante y exige que el **contador sea mayor que el último aceptado**, con una actualización atómica `UPDATE … WHERE nfcLastCounter < :ctr` (dos lecturas simultáneas con el mismo contador no pueden pasar). Las claves de cada etiqueta se guardan cifradas con AES-256-GCM bajo `NFC_MASTER_KEY`. Detalles en [NFC.md](NFC.md).
3. **Código a mano.** `/{slug}`: el comensal escribe "C4" (o hace una foto al número; el OCR corre en su navegador con Tesseract.js, sin enviar la imagen) y después el PIN.
4. **Límites.**
   - `maxDevices = comensales + 2` por sesión. El camarero ve y expulsa dispositivos; al expulsar uno se vacían sus líneas del carrito.
   - PIN: 5 fallos por IP y mesa → 5 minutos de bloqueo; además, 20 fallos por mesa (de cualquier IP) → 5 minutos de bloqueo para frenar ataques distribuidos (ver DECISIONS #12).
   - PIN de personal: 5 fallos por dispositivo → 5 minutos de bloqueo.
   - Emparejamiento: 10 intentos cada 10 minutos por IP.
5. **Señales opcionales** (desactivadas por defecto, por restaurante): lista de IPs públicas del wifi del local y geovalla GPS. La geovalla se usa como señal y no como única barrera: solo rechaza si el móvil la envía y está claramente fuera (radio + precisión informada).
6. **Cierre.** Al cobrar o anular se revocan todos los `SessionDevice`, se vacía el carrito, los móviles ven *"Gracias por tu visita"* y el kiosko vuelve a la pantalla de espera (las tablets itinerantes quedan libres).
7. **Regenerar QR.** El `qrToken` se puede regenerar desde el panel, lo que invalida los QR impresos anteriores.

```mermaid
sequenceDiagram
    autonumber
    actor W as Camarero (tablet /staff)
    participant S as BuffetApp (servidor)
    participant R as Redis (locks, rate-limit, pub/sub)
    participant K as Kiosko de la mesa
    actor G as Comensal (móvil)
    participant T as Etiqueta NTAG 424 DNA

    W->>S: PIN personal (cookie ba_device)
    S->>R: rate-limit staffpin:{dispositivo}
    S-->>W: cookie ba_staff (StaffSession)
    W->>S: Abrir C4 (2 adultos + 1 niño, Infinity)
    S->>R: lock table:C4
    S->>S: TableSession OPEN + PIN 4 cifras + AuditLog
    S-)K: SSE device:{id} → kiosk.assigned
    K->>S: carta + estado (cookie ba_device)
    K-->>G: muestra PIN de mesa

    alt QR + PIN
        G->>S: GET /t/{qrToken}
        S-->>G: pide PIN (mesa abierta)
        G->>S: PIN
        S->>R: fallos join:{mesa}:{ipHash} (5 → bloqueo 5 min)
        S->>S: comprueba PIN vigente (rota cada 10 min)
    else NFC SUN
        G->>T: acerca el móvil
        T-->>G: URL /n/{slug}?picc_data&cmac (contador +1)
        G->>S: GET /n/{slug}?…
        S->>S: AES-CBC descifra UID+contador, AES-CMAC verifica
        S->>S: UPDATE nfcLastCounter WHERE < contador (anti-replay)
    end
    S->>S: maxDevices, IPs permitidas y geovalla
    S-->>G: SessionDevice + cookie ba_guest (httpOnly)
    G->>S: añadir al carrito / enviar ronda
    S->>R: lock round:{sesión}
    S->>S: validateRound (límites, intervalo, cuotas) en transacción
    S-)K: SSE session:{id} → cart.updated / order.updated
    W->>S: Cobrar (caja)
    S->>S: PAID + revoca SessionDevice
    S-)G: session.ended → "Gracias por tu visita"
    S-)K: kiosk.assigned(null) → pantalla de espera
```

## 4. Aislamiento multi-tenant

- Todas las consultas de panel pasan por `tenantDb(ctx)`, una extensión de Prisma que inyecta `organizationId` o `restaurantId` en cada `where` y en cada `create`. Los modelos anidados se filtran por su relación padre, y los modelos desconocidos **fallan cerrados**. Hay tests en `test/tenant.test.ts`.
- Los servicios operativos (comensal, kiosko, KDS) validan siempre que la sesión, el producto o el pedido pertenecen al restaurante del actor.
- El canal SSE autoriza **cada** canal pedido: `restaurant:*` y `kds:*` solo a dispositivos, empleados o usuarios de ese restaurante; `session:*` a su kiosko asignado o a sus comensales; `device:*` solo al propio dispositivo; `menu:*` (cambios de carta) también a los comensales de ese restaurante.

## 5. Servidor como fuente de verdad

- Los precios se congelan al abrir la mesa (snapshots en `TableSession`) y en cada línea de pedido (`unitPrice`, `priceMode`).
- `validateRound` corre en el servidor dentro de una transacción con un lock de Redis por sesión: sin envíos dobles, y los límites no se pueden saltar manipulando el cliente.
- Agotados: se comprueban en el momento del envío (`liveProductInfo`) aunque el cliente tenga la carta en caché.
- Impresión idempotente: `PrintJob.dedupeKey` único por ronda, impresora y copia; un reintento nunca reimprime.

## 6. Otras medidas

- Server Actions con verificación de origen de Next.js; los Route Handlers que mutan comprueban `Origin` (`assertSameOrigin`).
- Cookies `httpOnly`, `Secure` en producción y `SameSite=Lax`; ningún token en `localStorage`.
- Validación con Zod de toda entrada.
- Subidas: solo imágenes, reprocesadas con sharp a WebP (se eliminan EXIF y metadatos); máximo 8 MB.
- RGPD: las IPs se guardan solo como HMAC (`IP_HASH_SALT`) y se borran a los 30 días (`/api/cron/cleanup`, diario).
- Stripe: webhooks verificados con firma e idempotentes (`StripeEvent`).
- API de pruebas (`/api/test/*`, reloj controlable) solo con `ALLOW_TEST_API=1` y nunca en producción.

## 7. Rotación de secretos

| Secreto | Efecto de rotarlo |
|---|---|
| `AUTH_SECRET` | Cierra todas las sesiones del panel |
| `IP_HASH_SALT` | Ninguno (los bloqueos en curso se reinician) |
| `NFC_MASTER_KEY` | **Invalida todas las etiquetas SUN**: hay que volver a registrarlas. Rótala solo con un plan de re-grabado |
| Token de dispositivo | Revoca el dispositivo desde el panel y vuelve a emparejarlo |
| `deviceKey` de impresora | Regenéralo en Impresión y actualiza la URL en la impresora |
