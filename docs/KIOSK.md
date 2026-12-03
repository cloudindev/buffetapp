# Tablets de mesa (kiosko)

La tablet de mesa muestra una pantalla de espera con el logo del restaurante y pasa sola a la carta cuando el camarero abre su mesa. Funciona en cualquier navegador moderno, pero para un restaurante recomendamos **Android con Fully Kiosk Browser**.

## Hardware recomendado

- Tablet Android de 10–11" (Samsung Galaxy Tab A9+, Lenovo Tab M10/M11 o similar), con Android 11 o superior.
- Soporte de mesa con carga y, si se puede, antirrobo.
- Wifi del local con buena cobertura (5 GHz). La tablet aguanta cortes breves gracias a la caché offline.

## 1. Emparejar la tablet

1. En el panel ve a **Dispositivos → Emparejar dispositivo**.
2. Elige **Tablet de mesa** y el modo:
   - **Fija**: la tablet pertenece a una mesa concreta (por ejemplo C4) y se activa sola cuando el camarero abre esa mesa.
   - **Itinerante**: el camarero lleva la tablet, abre la mesa desde ella con su PIN y la deja allí.
3. Abre `https://buffetapp.es/pair` en la tablet (o escanea el QR del diálogo) e introduce el código de 6 caracteres. Caduca a los 30 minutos y solo vale una vez.
4. La tablet queda emparejada de forma permanente (cookie de 5 años) y abre `/kiosk`.

## 2. Opción A (recomendada): Fully Kiosk Browser

1. Instala **Fully Kiosk Browser** desde Google Play y compra la licencia PLUS (necesaria para el modo kiosko).
2. *Settings → Web Content Settings → Start URL*: `https://buffetapp.es/kiosk`
3. *Settings → Kiosk Mode*: actívalo y pon un PIN de salida distinto de los PIN de personal.
4. *Settings → Device Management*:
   - **Keep Screen On**: activado. BuffetApp también pide la Wake Lock API.
   - **Screen Orientation**: horizontal.
   - **Unlock Screen / Turn Screen On**: activados.
5. *Settings → Web Browsing Settings*:
   - **Enable Pull to Refresh**: desactivado.
   - **Autoplay Audio**: activado (aviso de pedido servido).
6. *Settings → Web Auto Reload → Auto Reload on Network Reconnect*: activado.
7. *Settings → Power Settings*: carga continua y **Prevent Sleep while Screen Off**.
8. Si emparejaste la tablet en Chrome, vuelve a emparejarla dentro de Fully con un código nuevo, porque las cookies no se comparten entre navegadores.

## 3. Opción B: PWA de Chrome con fijación de pantalla

1. Abre `https://buffetapp.es/kiosk` en Chrome y empareja la tablet.
2. Menú ⋮ → **Instalar aplicación**. Se instala BuffetApp a pantalla completa con su icono.
3. Ajustes de Android → **Seguridad → Fijar aplicaciones** (o "Anclar pantalla"): actívalo y pide el PIN al desfijar.
4. Abre la app instalada, pulsa *Aplicaciones recientes*, toca el icono de BuffetApp y elige **Fijar**.
5. Ajustes → Pantalla → Tiempo de espera: el máximo. BuffetApp mantiene la pantalla encendida con Wake Lock mientras está visible.

## 4. Uso diario

- **Pantalla de espera**: logo, nombre del restaurante, mesa (si es fija) y *"Esperando a que el camarero abra la mesa"*.
- **Carta**: categorías a la izquierda, platos en el centro y el pedido compartido de la mesa a la derecha. El **PIN de mesa** aparece en la cabecera para que los comensales se unan desde el móvil.
- **Inactividad**: tras *N* segundos sin tocar (Ajustes → Operación, 90 s por defecto) se cierran los diálogos y se vuelve al principio de la carta. El carrito se conserva.
- **Al cobrar** la mesa, la tablet vuelve sola a la pantalla de espera. Las itinerantes quedan libres para otra mesa.

## 5. Salir del modo kiosko

Mantén pulsado **3 segundos** el logo de la esquina superior izquierda (o el logo grande en la pantalla de espera) e introduce un **PIN de personal**. Desde ahí puedes:

- **Liberar la tablet de la mesa** (solo itinerantes).
- **Recargar**.
- **Salir de pantalla completa**.
- **Desemparejar** (habrá que introducir un código nuevo).

## 6. Sin conexión

- Un *service worker* guarda la página y las fotos de la carta, así que si la tablet se recarga sin red sigue mostrando la carta.
- Si se pierde la conexión al añadir platos o enviar la ronda, la operación entra en una **cola local** y se envía sola, en orden, al volver la red. El servidor vuelve a validar los límites y los agotados en ese momento.
- El indicador de wifi tachado en la cabecera avisa de que se está reconectando. Al reconectar, la tablet resincroniza todo el estado.

## 7. Batería y estado

Cada tablet informa cada minuto de su batería, si está cargando y su última conexión. Lo ves en **Dispositivos** del panel. Una tablet que no responde en 3 minutos aparece como desconectada.

## 8. Problemas frecuentes

| Síntoma | Solución |
|---|---|
| "Empareja este dispositivo" | La cookie se perdió (borrado de datos o cambio de navegador): vuelve a emparejarla con un código nuevo. |
| No pasa sola a la carta | Comprueba en Dispositivos que la tablet está asignada a esa mesa y que la red no bloquea conexiones largas (SSE). |
| La pantalla se apaga | Activa *Keep Screen On* en Fully o sube el tiempo de espera de Android. |
| No suena el aviso | En Fully activa *Autoplay Audio*; en Chrome toca la pantalla una vez tras cargar. |
