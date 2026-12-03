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
