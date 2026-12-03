# Facturación con Stripe

BuffetApp cobra su suscripción (Starter, Pro, Business) con **Stripe Billing**: Checkout para dar de alta la suscripción, Customer Portal para que el propietario cambie la tarjeta, descargue facturas, cambie de plan o cancele, y un **webhook** que refleja el estado de Stripe en la organización.

Código relevante:

| Pieza | Archivo |
| --- | --- |
| Cliente de Stripe (lazy), Checkout, Portal, sincronización | `apps/web/src/server/stripe.ts` |
| Webhook (firma + idempotencia) | `apps/web/src/app/api/stripe/webhook/route.ts` |
| Página de facturación (solo OWNER) | `apps/web/src/app/app/billing/` |
| Planes, precios y límites | `apps/web/src/lib/plans.ts` |
| Uso frente a límites | `apps/web/src/server/services/billing.ts`, `apps/web/src/server/services/plan.ts` |

## 1. Crear los productos y precios

En el [Dashboard de Stripe](https://dashboard.stripe.com) (primero en **modo de prueba**, después repite en modo real):

1. **Catálogo de productos → Añadir producto**. Crea tres productos:

   | Producto | Precio | Facturación | Variable de entorno |
   | --- | --- | --- | --- |
   | BuffetApp Starter | 49,00 € | Recurrente, mensual | `STRIPE_PRICE_STARTER` |
   | BuffetApp Pro | 99,00 € | Recurrente, mensual | `STRIPE_PRICE_PRO` |
   | BuffetApp Business | 199,00 € | Recurrente, mensual | `STRIPE_PRICE_BUSINESS` |

2. Moneda **EUR**. Los importes de `src/lib/plans.ts` son **sin IVA**, así que en cada precio elige **Comportamiento fiscal: «Excluido» (exclusive)**. Si además activas Stripe Tax (Configuración → Impuestos, con el registro de IVA de España), pon `STRIPE_AUTOMATIC_TAX=true` y Checkout añadirá el 21 % (o la inversión del sujeto pasivo para empresas de la UE con NIF-IVA válido).
3. No configures el periodo de prueba en el precio: BuffetApp da 14 días de prueba al crear la organización y, al pasar por Checkout durante la prueba, envía los días que quedan en `subscription_data.trial_period_days`. El cliente no paga nada hasta que termina.
4. Copia el **ID del precio** (`price_…`, no el del producto) de cada uno a su variable de entorno.

Si cambias los precios en el futuro, crea un precio nuevo en el mismo producto, actualiza la variable y archiva el antiguo: las suscripciones existentes siguen con su precio y el webhook las reconoce mientras su `price_…` siga configurado. Si archivas un precio que alguien aún usa, el webhook mantiene el plan que la organización tenía.

## 2. Variables de entorno

```bash
STRIPE_SECRET_KEY=sk_live_…          # o sk_test_… en pruebas
STRIPE_WEBHOOK_SECRET=whsec_…        # secreto de firma del endpoint (paso 4)
STRIPE_PRICE_STARTER=price_…
STRIPE_PRICE_PRO=price_…
STRIPE_PRICE_BUSINESS=price_…
STRIPE_AUTOMATIC_TAX=true            # opcional, solo si Stripe Tax está activado
APP_URL=https://buffetapp.es         # se usa para las URL de vuelta de Checkout y del Portal
```

Stripe se considera **activo** cuando hay `STRIPE_SECRET_KEY` y los tres `STRIPE_PRICE_*`. Si falta algo, la aplicación funciona en modo demo (sección 6) y la página de facturación indica qué variable falta.

## 3. Customer Portal

Configuración → Billing → **Customer portal**:

- Activa: actualizar método de pago, ver historial de facturas, actualizar datos de facturación (nombre, dirección, NIF).
- **Cambiar de plan**: activa «Los clientes pueden cambiar de plan» y añade los tres productos con sus precios mensuales. Prorrateo recomendado: «Prorratear los cambios».
- **Cancelaciones**: «Al final del periodo de facturación», con encuesta de motivo.
- Enlaces a la política de privacidad y condiciones: `https://buffetapp.es/legal/privacidad` y `https://buffetapp.es/legal/aviso-legal`.

Cuando una organización ya tiene una suscripción viva, el botón de cambio de plan abre el Portal en lugar de un Checkout nuevo, para no crear dos suscripciones.

> Aviso: el Portal no aplica los límites de BuffetApp. Si alguien baja de plan teniendo más mesas o restaurantes de los que permite el nuevo plan, el webhook guarda el plan nuevo igualmente y la aplicación deja de permitir **crear** más por encima del límite, pero no borra nada. Para evitarlo, en modo demo y en el Checkout se comprueban los límites antes de cambiar.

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
| `customer.subscription.created` / `updated` | Precio → `plan` (con las variables `STRIPE_PRICE_*`), estado → `subscriptionStatus`, `stripeSubscriptionId`, `currentPeriodEnd` y, si está en prueba, `trialEndsAt`. |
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

Con las claves de prueba, ve a `/app/billing`, elige un plan y paga con la tarjeta `4242 4242 4242 4242` (cualquier fecha futura y CVC). Para probar un cobro fallido usa `4000 0000 0000 0341` y comprueba que la organización pasa a `PAST_DUE` y aparece el aviso en el panel.

Para reenviar un evento concreto: `stripe events resend evt_…`. Si lo reenvías dos veces, el segundo responde `duplicate: true`.

## 6. Modo demo (sin claves de Stripe)

Ver `docs/DECISIONS.md` #11. Sin `STRIPE_SECRET_KEY` (o sin alguno de los `STRIPE_PRICE_*`):

- Las organizaciones nuevas empiezan en `TRIALING` con 14 días de prueba.
- En `/app/billing` el OWNER ve el aviso «Facturación en modo demo» y puede **cambiar de plan directamente**. No se cobra nada ni se emiten facturas.
- Los límites se aplican igual: no se puede bajar a un plan si la organización tiene más restaurantes, más mesas activas en algún restaurante, mesas con NFC seguro o más usuarios de gestión de los que el plan permite. La página explica qué sobra en cada caso.
- El estado y la fecha de fin de prueba no cambian al cambiar de plan en modo demo. Cada cambio queda auditado (`billing.plan_change`).
- El webhook responde `503` porque no hay nada que verificar.

## 7. Paso a producción

- [ ] Productos y precios creados en **modo real** con IVA excluido.
- [ ] Variables `STRIPE_*` de producción en el servidor (no las de prueba).
- [ ] Endpoint del webhook en modo real apuntando a `https://buffetapp.es/api/stripe/webhook` con los cuatro eventos.
- [ ] Customer Portal configurado en modo real (la configuración de prueba no se copia sola).
- [ ] Datos fiscales de la empresa y numeración de facturas en Configuración → Facturación.
- [ ] Prueba completa: alta con Checkout, cambio de plan en el Portal, cancelación y comprobación en `/app/billing`.
