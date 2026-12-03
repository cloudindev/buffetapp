# Facturación con Stripe

BuffetApp tiene **un único plan, todo incluido: 180 € al mes por restaurante** (sin IVA). Se cobra con **Stripe Billing**: Checkout para dar de alta la suscripción, Customer Portal para que el propietario cambie la tarjeta, descargue facturas o cancele, y un **webhook** que refleja el estado de Stripe en la organización.

La suscripción tiene **una línea con cantidad = número de restaurantes**. Al crear o eliminar un restaurante, la aplicación actualiza la cantidad en Stripe (`syncRestaurantQuantity`) con prorrateo; cada ajuste queda auditado (`billing.quantity_sync`, o `billing.quantity_sync_failed` si Stripe falla, sin bloquear la creación del restaurante).

Código relevante:

| Pieza | Archivo |
| --- | --- |
| Cliente de Stripe (lazy), Checkout, Portal, sincronización | `apps/web/src/server/stripe.ts` |
| Webhook (firma + idempotencia) | `apps/web/src/app/api/stripe/webhook/route.ts` |
| Página de facturación (solo OWNER) | `apps/web/src/app/app/billing/` |
| Plan, precio y funciones incluidas | `apps/web/src/lib/plans.ts` |
| Restaurantes y mesas de la organización | `apps/web/src/server/services/billing.ts` |

## 1. Crear los productos y precios

En el [Dashboard de Stripe](https://dashboard.stripe.com) (primero en **modo de prueba**, después repite en modo real):

1. **Catálogo de productos → Añadir producto**: «BuffetApp», precio **180,00 €**, recurrente mensual, **por unidad** (modelo de precio estándar). Su `price_…` va en `STRIPE_PRICE`.
2. Moneda **EUR**. El importe de `src/lib/plans.ts` es **sin IVA**, así que en el precio elige **Comportamiento fiscal: «Excluido» (exclusive)**. Si además activas Stripe Tax (Configuración → Impuestos, con el registro de IVA de España), pon `STRIPE_AUTOMATIC_TAX=true` y Checkout añadirá el 21 % (o la inversión del sujeto pasivo para empresas de la UE con NIF-IVA válido).
3. No configures el periodo de prueba en el precio: BuffetApp da 14 días de prueba al crear la organización y, al pasar por Checkout durante la prueba, envía los días que quedan en `subscription_data.trial_period_days`. El cliente no paga nada hasta que termina.
4. Copia el **ID del precio** (`price_…`, no el del producto) a `STRIPE_PRICE`.

Si cambias el precio en el futuro, crea un precio nuevo en el mismo producto, actualiza `STRIPE_PRICE` y archiva el antiguo: las suscripciones existentes siguen con su precio hasta que las migres desde Stripe.

## 2. Variables de entorno

```bash
STRIPE_SECRET_KEY=sk_live_…          # o sk_test_… en pruebas
STRIPE_WEBHOOK_SECRET=whsec_…        # secreto de firma del endpoint (paso 4)
STRIPE_PRICE=price_…                 # 180 €/mes por unidad (= restaurante); se acepta STRIPE_PRICE_PRO por compatibilidad
STRIPE_AUTOMATIC_TAX=true            # opcional, solo si Stripe Tax está activado
APP_URL=https://buffetapp.es         # se usa para las URL de vuelta de Checkout y del Portal
```

Stripe se considera **activo** cuando hay `STRIPE_SECRET_KEY` y `STRIPE_PRICE`. Si falta algo, la aplicación funciona en modo demo (sección 6) y la página de facturación indica qué variable falta.

## 3. Customer Portal

Configuración → Billing → **Customer portal**:

- Activa: actualizar método de pago, ver historial de facturas, actualizar datos de facturación (nombre, dirección, NIF).
- **Cambiar de plan / cantidad**: desactívalo. Solo hay un plan y la cantidad la ajusta la aplicación según los restaurantes.
- **Cancelaciones**: «Al final del periodo de facturación», con encuesta de motivo.
- Enlaces a la política de privacidad y condiciones: `https://buffetapp.es/legal/privacidad` y `https://buffetapp.es/legal/aviso-legal`.

Cuando una organización ya tiene una suscripción viva, la página de facturación ofrece el Portal en lugar de un Checkout nuevo, para no crear dos suscripciones.

## 4. Webhook

Desarrolladores → **Webhooks → Añadir endpoint**:

- URL: **`https://buffetapp.es/api/stripe/webhook`**
- Versión de la API: la de la cuenta (el SDK `stripe` 23 usa `2026-11-18`).
- Eventos:
  - `checkout.session.completed`
  - `customer.subscription.created`
  - `customer.subscription.updated`
  - `customer.subscription.deleted`
- Copia el **Secreto de firma** (`whsec_…`) a `STRIPE_WEBHOOK_SECRET`.

Qué hace cada evento:

| Evento | Efecto en `Organization` |
| --- | --- |
| `checkout.session.completed` | Enlaza la organización por `client_reference_id` (= id de la organización), guarda `stripeCustomerId`, recupera la suscripción y la sincroniza. |
| `customer.subscription.created` / `updated` | `plan` (siempre el plan único), estado → `subscriptionStatus`, `stripeSubscriptionId`, `currentPeriodEnd` y, si está en prueba, `trialEndsAt`. |
| `customer.subscription.deleted` | `subscriptionStatus = CANCELED`, limpia `stripeSubscriptionId` y `currentPeriodEnd` (para poder contratar de nuevo). |

La organización se busca por, en este orden: `client_reference_id` / `metadata.organizationId`, `stripeSubscriptionId` y `stripeCustomerId`.

Equivalencia de estados:

| Stripe | BuffetApp |
| --- | --- |
| `trialing` | `TRIALING` |
| `active` | `ACTIVE` |
| `past_due`, `unpaid` | `PAST_DUE` |
| `canceled`, `incomplete_expired` | `CANCELED` |
| `incomplete`, `paused` | `INCOMPLETE` |

Cada sincronización queda en el registro de auditoría (`billing.subscription_sync`, actor «Stripe»).

### Idempotencia

Stripe puede entregar el mismo evento más de una vez. El endpoint:

1. Verifica la firma con el **cuerpo sin procesar** (`req.text()`) y `STRIPE_WEBHOOK_SECRET`. Firma inválida → `400`. Sin secreto o sin clave configurada → `503`.
2. **Inserta primero** el id del evento en la tabla `StripeEvent`. Si ya existía (violación de clave única, `P2002`), responde `200 { duplicate: true }` sin volver a procesarlo.
3. Procesa el evento. Si falla, **borra** la fila de `StripeEvent` y responde `500`, para que Stripe lo reintente y el reintento no se descarte como duplicado.

Como cada evento contiene el estado completo de la suscripción, procesarlos fuera de orden no deja datos a medias: el último en llegar manda. Los eventos de una suscripción antigua ya cancelada se ignoran si la organización tiene otra más nueva.

## 5. Probar en local con Stripe CLI

```bash
stripe login
stripe listen --forward-to localhost:3100/api/stripe/webhook
# copia el whsec_… que imprime a STRIPE_WEBHOOK_SECRET en apps/web/.env y reinicia el servidor de desarrollo

stripe trigger checkout.session.completed
stripe trigger customer.subscription.updated
```

Con las claves de prueba, ve a `/app/billing`, pulsa «Activar suscripción» y paga con la tarjeta `4242 4242 4242 4242` (cualquier fecha futura y CVC). Para probar un cobro fallido usa `4000 0000 0000 0341` y comprueba que la organización pasa a `PAST_DUE` y aparece el aviso en el panel.

Para reenviar un evento concreto: `stripe events resend evt_…`. Si lo reenvías dos veces, el segundo responde `duplicate: true`.

## 6. Modo demo (sin claves de Stripe)

Ver `docs/DECISIONS.md` #11. Sin `STRIPE_SECRET_KEY` (o sin `STRIPE_PRICE`):

- Las organizaciones nuevas empiezan en `TRIALING` con 14 días de prueba.
- En `/app/billing` el OWNER ve el aviso «Facturación en modo demo» y la cuota que pagaría (180 € × restaurantes). No se cobra nada ni se emiten facturas; todas las funciones están disponibles.
- El webhook responde `503` porque no hay nada que verificar.

## 7. Paso a producción

- [ ] Producto y precio (180 €/mes por unidad) creados en **modo real** con IVA excluido.
- [ ] Variables `STRIPE_*` de producción en el servidor (no las de prueba).
- [ ] Endpoint del webhook en modo real apuntando a `https://buffetapp.es/api/stripe/webhook` con los cuatro eventos.
- [ ] Customer Portal configurado en modo real (la configuración de prueba no se copia sola).
- [ ] Datos fiscales de la empresa y numeración de facturas en Configuración → Facturación.
- [ ] Prueba completa: alta con Checkout, alta de un segundo restaurante (la cantidad pasa a 2), cancelación y comprobación en `/app/billing`.
