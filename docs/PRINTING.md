# Impresión de tickets en BuffetApp

Esta guía explica cómo imprime BuffetApp los tickets de cocina, las pre-cuentas y los tickets de prueba en impresoras térmicas del restaurante, cómo instalar el **BuffetApp Print Agent** y cómo configurar impresoras con conexión directa a la nube (Star CloudPRNT y Epson Server Direct Print).

---

## 1. Arquitectura

buffetapp.es está en la nube y **no puede abrir conexiones hacia la red local del restaurante** (las impresoras están detrás del router, con IPs privadas). Por eso siempre es el restaurante quien inicia la conexión, **hacia fuera**:

```
   Restaurante (LAN)                                       Nube
 ┌──────────────────────────────────────┐          ┌──────────────────────┐
 │  Impresora red 192.168.1.50:9100 ◄─┐ │          │                      │
 │                                    │ │  HTTPS   │                      │
 │  Impresora USB /dev/usb/lp0 ◄──────┤ │ saliente │                      │
 │                                    │ │ ───────► │   buffetapp.es       │
 │      ┌────────────────────────┐    │ │  (SSE)   │   /api/print-agent/* │
 │      │ BuffetApp Print Agent  │────┘ │          │                      │
 │      │ (PC, Raspberry Pi…)    │──────┼─────────►│                      │
 │      └────────────────────────┘      │          │                      │
 │                                      │          │                      │
 │  Star CloudPRNT / Epson SDP ─────────┼─────────►│ /api/print/cloudprnt │
 │  (la impresora consulta sola)        │  HTTPS   │ /api/print/epson-sdp │
 └──────────────────────────────────────┘          └──────────────────────┘
```

- **No hay que abrir puertos** en el router ni configurar VPN: el agente y las impresoras cloud sólo hacen peticiones HTTPS salientes (puerto 443), igual que un navegador.
- El servidor genera los bytes **ESC/POS** del ticket (`apps/web/src/server/printing/templates.ts`). El agente no interpreta nada: recibe los bytes y los reenvía a la impresora.
- El agente mantiene abierto un canal **Server-Sent Events** (`GET /api/print-agent/stream`). Por ahí recibe los trabajos al instante, un `ping` cada 15 s y peticiones de búsqueda de impresoras. Si en 45 s no llega nada, reconecta solo (espera exponencial de 1 s a 30 s con aleatoriedad).

### Tipos de conexión de una impresora

| Tipo (`Printer.connection`) | Cómo llega el ticket                                                               | Necesita agente |
| --------------------------- | ---------------------------------------------------------------------------------- | --------------- |
| `AGENT_NETWORK`             | El agente abre TCP al puerto 9100 (RAW/JetDirect) de la impresora                  | Sí              |
| `AGENT_USB`                 | El agente escribe en el dispositivo USB (Linux `/dev/usb/lp0`)                     | Sí              |
| `STAR_CLOUDPRNT`            | La impresora Star consulta `https://buffetapp.es/api/print/cloudprnt/{deviceKey}`  | No              |
| `EPSON_SDP`                 | La impresora Epson consulta `https://buffetapp.es/api/print/epson-sdp/{deviceKey}` | No              |

---

## 2. Emparejar el agente

1. En BuffetApp entra en **`/app/[restaurante]/printing`** (menú _Impresión_) y pulsa **Añadir agente**.
2. Se muestra un **código de 6 caracteres** (p. ej. `K7F2QX`). Es de un solo uso y caduca en pocos minutos.
3. En el equipo del restaurante ejecuta:

   ```bash
   buffetapp-print-agent pair K7F2QX --name "PC Cocina"
   ```

   - `--name` es opcional (por defecto, el nombre del equipo).
   - `--server URL` sólo hace falta para entornos de prueba (por defecto `https://buffetapp.es`).

4. El agente guarda `{ server, agentId, token }` en `~/.buffetapp-agent/config.json` (o en `$BUFFETAPP_AGENT_HOME/config.json`) con permisos `0600`. **Ese fichero es la credencial del agente**: no lo compartas.
5. Arranca el agente (`buffetapp-print-agent run`) o instálalo como servicio (sección 3). En la página _Impresión_ aparecerá **En línea**.

Para desvincular un equipo, revoca el agente desde la página _Impresión_: su token deja de funcionar y el agente mostrará `Token rechazado por el servidor… Vuelve a emparejar`.

### Comandos del agente

| Comando                                        | Qué hace                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| `pair <CÓDIGO> [--server URL] [--name NOMBRE]` | Empareja el equipo con el restaurante                                      |
| `run`                                          | Conecta e imprime indefinidamente (modo servicio)                          |
| `discover [--send] [--no-mdns]`                | Busca impresoras en la red; con `--send` envía el resultado al servidor    |
| `test-print <host> [puerto] [--width 58\|80]`  | Imprime un ticket de prueba directamente (sin pasar por el servidor)       |
| `status`                                       | Muestra configuración, diario de impresión y prueba la conexión            |
| `fake-printer [--port 9100] [--out DIR]`       | Impresora falsa para pruebas: guarda cada trabajo en `DIR/<fecha>-<n>.bin` |

Variable `BUFFETAPP_AGENT_DEBUG=1` para ver trazas detalladas.

---

## 3. Instalación

Requisitos: cualquier equipo que esté **encendido durante el servicio** y en la **misma red** que las impresoras (un PC de caja, un mini PC o una Raspberry Pi 3/4/5). Consumo de recursos mínimo (~50 MB de RAM).

### 3.1 Binarios

Se publican binarios autocontenidos (no necesitan Node.js):

| Sistema                               | Fichero                             |
| ------------------------------------- | ----------------------------------- |
| Linux x64                             | `buffetapp-print-agent-linux-x64`   |
| Linux ARM64 (Raspberry Pi OS 64 bits) | `buffetapp-print-agent-linux-arm64` |
| macOS Apple Silicon                   | `buffetapp-print-agent-macos-arm64` |
| macOS Intel                           | `buffetapp-print-agent-macos-x64`   |
| Windows x64                           | `buffetapp-print-agent-win-x64.exe` |

Para generarlos desde el monorepo: `pnpm --filter print-agent package` (salida en `apps/print-agent/bin/`). Alternativa con Node ≥ 20: `pnpm --filter print-agent build && node apps/print-agent/dist/cli.js run`.

> En macOS, si Gatekeeper bloquea el binario sin firmar: `xattr -d com.apple.quarantine buffetapp-print-agent`.

### 3.2 Raspberry Pi con Docker

```bash
docker build -t buffetapp-print-agent apps/print-agent     # o docker pull de la imagen publicada
docker volume create buffetapp-agent

# Emparejar (una vez)
docker run --rm -it --network host -v buffetapp-agent:/data buffetapp-print-agent pair K7F2QX

# Ejecutar como servicio
docker run -d --name buffetapp-print-agent --restart unless-stopped \
  --network host -v buffetapp-agent:/data buffetapp-print-agent
docker logs -f buffetapp-print-agent
```

`docker-compose.yml`:

```yaml
services:
  print-agent:
    image: buffetapp-print-agent
    network_mode: host # obligatorio: impresoras de la LAN y mDNS
    restart: unless-stopped
    volumes:
      - buffetapp-agent:/data
    # Impresora USB:
    # devices: ["/dev/usb/lp0:/dev/usb/lp0"]
    # group_add: ["lp"]
volumes:
  buffetapp-agent: {}
```

- **`network_mode: host` es necesario**: con la red _bridge_ de Docker el descubrimiento mDNS no funciona y el escaneo vería la subred interna de Docker.
- La configuración y el diario viven en el volumen (`/data`); se conservan al actualizar la imagen.

### 3.3 Linux (systemd)

Fichero: `apps/print-agent/service/buffetapp-print-agent.service`.

```bash
sudo useradd --system --home /var/lib/buffetapp-agent --shell /usr/sbin/nologin --groups lp buffetapp
sudo install -m 0755 buffetapp-print-agent-linux-arm64 /usr/local/bin/buffetapp-print-agent
sudo cp buffetapp-print-agent.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo mkdir -p /var/lib/buffetapp-agent && sudo chown buffetapp: /var/lib/buffetapp-agent
sudo -u buffetapp BUFFETAPP_AGENT_HOME=/var/lib/buffetapp-agent \
     /usr/local/bin/buffetapp-print-agent pair K7F2QX
sudo systemctl enable --now buffetapp-print-agent
journalctl -u buffetapp-print-agent -f
```

El usuario está en el grupo `lp` para poder escribir en `/dev/usb/lp*`.

### 3.4 macOS (launchd)

Fichero: `apps/print-agent/service/es.buffetapp.print-agent.plist` (demonio de sistema: arranca aunque nadie inicie sesión).

```bash
sudo install -m 0755 buffetapp-print-agent-macos-arm64 /usr/local/bin/buffetapp-print-agent
sudo mkdir -p "/Library/Application Support/BuffetApp/agent" /Library/Logs/BuffetApp
sudo BUFFETAPP_AGENT_HOME="/Library/Application Support/BuffetApp/agent" \
     /usr/local/bin/buffetapp-print-agent pair K7F2QX
sudo cp es.buffetapp.print-agent.plist /Library/LaunchDaemons/
sudo chown root:wheel /Library/LaunchDaemons/es.buffetapp.print-agent.plist
sudo launchctl bootstrap system /Library/LaunchDaemons/es.buffetapp.print-agent.plist
tail -f /Library/Logs/BuffetApp/print-agent.log
```

Para desinstalar: `sudo launchctl bootout system/es.buffetapp.print-agent`. Recuerda desactivar el reposo del Mac (_Ajustes → Batería/Energía → Evitar reposo automático_).

### 3.5 Windows (servicio con NSSM)

El ejecutable es una aplicación de consola, no un servicio nativo de Windows: si se registra directamente con `sc.exe create` el servicio no arranca (error 1053). Usa **[NSSM](https://nssm.cc/)** como envoltorio (en PowerShell como administrador):

```powershell
New-Item -ItemType Directory -Force "C:\Program Files\BuffetApp", "C:\ProgramData\BuffetApp\agent"
Copy-Item .\buffetapp-print-agent-win-x64.exe "C:\Program Files\BuffetApp\buffetapp-print-agent.exe"

# Emparejar con la MISMA carpeta de configuración que usará el servicio
$env:BUFFETAPP_AGENT_HOME = "C:\ProgramData\BuffetApp\agent"
& "C:\Program Files\BuffetApp\buffetapp-print-agent.exe" pair K7F2QX

nssm install BuffetAppPrintAgent "C:\Program Files\BuffetApp\buffetapp-print-agent.exe" run
nssm set BuffetAppPrintAgent DisplayName "BuffetApp Print Agent"
nssm set BuffetAppPrintAgent AppEnvironmentExtra BUFFETAPP_AGENT_HOME=C:\ProgramData\BuffetApp\agent
nssm set BuffetAppPrintAgent AppStdout C:\ProgramData\BuffetApp\agent\agent.log
nssm set BuffetAppPrintAgent AppStderr C:\ProgramData\BuffetApp\agent\agent.log
nssm set BuffetAppPrintAgent AppRotateFiles 1
nssm set BuffetAppPrintAgent AppRotateBytes 5000000
nssm set BuffetAppPrintAgent Start SERVICE_AUTO_START
nssm start BuffetAppPrintAgent
```

Si al emparejar el Firewall de Windows pregunta, permite el acceso en **redes privadas** (lo necesita el descubrimiento mDNS). Configura también el plan de energía para que el equipo no entre en suspensión.

### 3.6 Impresoras USB

- **Linux**: indica la ruta del dispositivo en la impresora (`/dev/usb/lp0`, o simplemente `lp0`). El usuario del agente debe pertenecer al grupo `lp`. Alternativa con CUPS: crea una cola _RAW_ y usa `cups:NOMBRE_COLA` (el agente ejecuta `lp -d NOMBRE_COLA -o raw`).
- **macOS**: no hay ruta de dispositivo para impresoras USB. Crea una cola en bruto en CUPS (`lpadmin -p Ticket -E -v usb://… -m raw`, o desde _Ajustes → Impresoras_ con el controlador «Genérico») y usa `cups:Ticket`.
- **Windows**: instala la impresora con el controlador **«Generic / Text Only»**, compártela (p. ej. como `Ticket`) y usa `\\localhost\Ticket` como identificador USB; también se aceptan `COM3`/`LPT1`. Es la opción menos robusta.
- **Recomendación general**: si la impresora tiene puerto Ethernet, úsalo. Si sólo tiene USB, la forma más fiable en Windows/macOS es conectarla a una Raspberry Pi con el agente o a un servidor de impresión que la exponga como **impresora de red RAW (puerto 9100)**.

Si el identificador no es utilizable, el trabajo falla con un mensaje explicativo visible en la cola de impresión.

---

## 4. Descubrimiento de impresoras

Desde la página _Impresión_ (botón **Buscar impresoras**, que envía el evento `discover` al agente) o en local con `buffetapp-print-agent discover`:

1. **Escaneo TCP**: para cada interfaz IPv4 del equipo se prueba el puerto **9100** en toda su subred **/24** (254 direcciones, 64 en paralelo, 400 ms de espera por dirección; tarda unos segundos).
2. **mDNS/Bonjour** durante 3 s: servicios `_pdl-datastream._tcp` (impresión RAW), `_printer._tcp` (LPD) e `_ipp._tcp` (IPP). Aportan el **nombre** del modelo; los anuncios IPP/LPD sólo se incluyen si la impresora acepta además RAW en el puerto 9100.

El resultado (`{ host, port, name?, source: "scan" | "mdns" }`) aparece en la web para crear la impresora con un clic. Consejo: **reserva la IP de cada impresora en el router (DHCP estático)**; si la IP cambia, los trabajos fallarán con «Conexión rechazada» o «No se alcanza».

---

## 5. Impresoras y rutas

Cada **impresora** (`Printer`) tiene: tipo de conexión, IP/puerto o USB, **ancho de papel** (58 mm = 32 columnas, 80 mm = 48 columnas), **juego de caracteres** (`CP858` por defecto), número de **copias**, **corte** automático, **pitido** al recibir un ticket y **números grandes** (el número de plato a doble tamaño).

Las **rutas** (`PrintRoute`) deciden qué se imprime dónde:

- Una ruta une un **tipo de documento** (`KITCHEN_TICKET`, `DRINKS`, `BILL`, `TEST`) con una impresora, opcionalmente filtrado por **estación KDS** (p. ej. «Cocina fría», «Plancha») o por **categoría** de la carta (p. ej. «Bebidas»).
- Al enviar una ronda, cada plato se dirige a la impresora de la ruta más específica: **categoría → estación → impresora por defecto** (`isDefault`). Cada impresora recibe un único ticket con sus platos, con el nombre de la estación en la cabecera.
- Las pre-cuentas (`BILL`) van a la impresora con ruta `BILL` (normalmente la de caja) o, en su defecto, a la predeterminada.

Ejemplo típico: «Barra» con ruta `DRINKS` por categoría _Bebidas_; «Cocina caliente» con ruta `KITCHEN_TICKET` para la estación _Plancha_; «Cocina» como predeterminada para todo lo demás; «Caja» con ruta `BILL`.

### Contenido de los tickets

- **Cocina**: restaurante, **MESA C4** a doble tamaño, «Ronda 3» y hora local, comensales («2 ad · 1 niño»), menú, quién abrió la mesa, estación, líneas `2 x 91  Ura sake salmón` con notas sangradas (`  > sin sésamo`), unidades y código corto `#K7F2` para cruzarlo con la pantalla. Las reimpresiones llevan la banda `*** REIMPRESIÓN ***`.
- **Pre-cuenta**: líneas con importe, subtotal, descuentos, total, desglose «IVA incluido» y la leyenda **«Documento no válido como factura»** (no es una factura simplificada).
- **Prueba**: acentos, ñ, €, reglas de 32 y 48 columnas y tamaños de letra; sirve para comprobar el ancho y el juego de caracteres.

---

## 6. Star CloudPRNT

Para impresoras Star con CloudPRNT (TSP100IV, mC-Print2, mC-Print3, TSP650II/TSP700II/TSP800II/SP700 con interfaz IFBD-HI01X/HI02X con firmware reciente…). La impresora **consulta** a BuffetApp periódicamente; no necesita agente.

1. En BuffetApp, _Impresión → Añadir impresora → Star CloudPRNT_. Se genera una **URL con clave de dispositivo**:
   `https://buffetapp.es/api/print/cloudprnt/{deviceKey}`
2. Averigua la IP de la impresora (mantén pulsado FEED al encenderla para imprimir la hoja de configuración).
3. Abre `http://<IP-impresora>/` en un navegador de la misma red e inicia sesión (por defecto **usuario `root`**, **contraseña `public`**; cámbiala).
4. En el menú **CloudPRNT** (en algunos modelos _Configuration → CloudPRNT_):
   - **CloudPRNT Service**: _Enable_.
   - **Server URL**: pega la URL del paso 1.
   - **Polling time**: 5 segundos (más bajo = tickets antes, más tráfico).
   - Deja usuario/contraseña de servidor vacíos (la clave va en la URL).
5. Pulsa **Submit** y después **Save → Configuration printing & Restart device** (o _Save & Restart_).
6. Tras reiniciar, la impresora aparece **En línea** en BuffetApp; imprime un ticket de prueba.

Notas: la impresora necesita **fecha y hora correctas** (configura SNTP en la misma web) para validar el certificado HTTPS; la clave de dispositivo es secreta: si se filtra, regénerala en BuffetApp y actualiza la URL.

## 7. Epson Server Direct Print

Para impresoras Epson con Server Direct Print (TM-m30II/TM-m30III, TM-m50, TM-T88VI/TM-T88VII, modelos TM-i…). La impresora consulta la URL, recibe el documento ePOS-Print y responde con el resultado.

1. En BuffetApp, _Impresión → Añadir impresora → Epson Server Direct Print_. Copia la URL:
   `https://buffetapp.es/api/print/epson-sdp/{deviceKey}`
2. Abre `http://<IP-impresora>/` (**EpsonNet Config / Web Config**). Usuario `epson`; la contraseña por defecto suele ser el **número de serie** de la impresora (modelos antiguos: `epson`).
3. Ve a **TM-Intelligent → Server Direct Print** (en algunos firmwares _Configuración avanzada → Server Direct Print_):
   - **Server Direct Print**: _Enable_.
   - **URL 1**: la URL del paso 1.
   - **Interval**: 5 s.
   - **ID / Password**: vacíos.
4. Pulsa **Send/Enviar** y reinicia la impresora si lo pide.
5. Configura **fecha/hora (SNTP)** en _Configuración de red_ para que el HTTPS funcione. En firmwares que validan el certificado, actualiza a la versión más reciente desde la misma web si aparece error de certificado.

Se puede activar también _Status Notification_ con la misma URL para que BuffetApp conozca el estado (tapa abierta, sin papel).

---

## 8. Cola, reintentos e idempotencia

Cada ticket es un `PrintJob` con estados **`QUEUED` → `SENT` → `PRINTED`** (o **`FAILED`**):

1. Al enviar una ronda se crea un trabajo por impresora con una **clave de idempotencia** (`dedupeKey`, p. ej. `order:<id>:printer:<id>`): aunque la petición se repita, **una ronda nunca genera dos trabajos**. Una reimpresión manual crea un trabajo nuevo con `reprintOfId` y la banda «REIMPRESIÓN».
2. Si el agente está conectado, el servidor le envía el trabajo por SSE y lo marca `SENT`. **En cada (re)conexión el servidor reenvía todos los trabajos `QUEUED`/`SENT`** de ese agente: nada se pierde si el agente estaba apagado o sin Internet.
3. El agente imprime y responde `POST /api/print-agent/jobs/{id}/ack` con `PRINTED` o `FAILED` (+ mensaje de error legible, p. ej. «Conexión rechazada por 192.168.1.50:9100 (¿impresora apagada…?)»).
4. Un `FAILED` vuelve a la cola con **espera creciente** (`attempts`, `nextAttemptAt`); tras varios intentos queda visible como fallido en la página _Impresión_ para reintentarlo o cambiar de impresora.

**Garantía de no duplicar en el agente.** El agente mantiene un **diario local** (`journal.json` en su carpeta de configuración, últimos ~2000 trabajos):

- El trabajo se anota en el diario **después** de enviar todos los bytes a la impresora y cerrar el socket, y **antes** de confirmar al servidor.
- Si llega un trabajo cuyo id ya está en el diario (porque la confirmación se perdió y el servidor lo reenvía), **no se vuelve a imprimir**: sólo se repite la confirmación.
- Un trabajo que llega dos veces mientras se está imprimiendo se ignora. Los trabajos a una misma impresora se imprimen en orden; impresoras distintas, en paralelo.
- Todas las copias de un trabajo se envían en una única conexión (un trabajo es atómico).
- Si la confirmación falla, se reintenta varias veces; si aun así no llega, se confirmará cuando el servidor reenvíe el trabajo.

> Detalle de protocolo: las plantillas ya incluyen las copias configuradas en la impresora (con corte entre ellas). El campo `copies` del evento `job` multiplica _además_ los bytes en el agente, así que el servidor debe enviar `copies: 1` cuando el ESC/POS ya contiene las copias.

---

## 9. Solución de problemas

| Síntoma                                          | Causa probable / solución                                                                                                                                                                                                           |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Acentos, ñ o € salen como símbolos raros         | Juego de caracteres incorrecto. Usa **CP858** (`ESC t 19`, incluye €). Si la impresora no lo tiene, prueba **CP1252** (`ESC t 16`) o **PC850** (`ESC t 2`, sin € → se imprime «EUR»). Imprime el ticket de prueba tras cada cambio. |
| Salen caracteres chinos o japoneses              | Impresora asiática con el **modo chino/Kanji** activado por defecto. Desactívalo con la utilidad del fabricante (p. ej. _Xprinter/POS Printer Utility → Code page / Chinese mode off_) y fija la página de códigos 19 (CP858).      |
| Líneas partidas o regla de guiones en dos líneas | Ancho de papel mal configurado: 58 mm = 32 columnas, 80 mm = 48. El ticket de prueba muestra ambas reglas.                                                                                                                          |
| «Conexión rechazada» / «No se alcanza»           | Impresora apagada, sin papel o **ha cambiado de IP**. Reserva la IP en el router y comprueba con `buffetapp-print-agent test-print <IP>`.                                                                                           |
| Agente «Fuera de línea»                          | `buffetapp-print-agent status`. Revisa que el equipo tenga Internet y que el cortafuegos/proxy permita HTTPS saliente a `buffetapp.es` sin almacenar en búfer las respuestas (SSE).                                                 |
| «Token rechazado… vuelve a emparejar»            | El agente fue revocado o se borró: genera un código nuevo y ejecuta `pair` de nuevo.                                                                                                                                                |
| USB: «Sin permiso para escribir en /dev/usb/lp0» | Añade el usuario del agente al grupo `lp` (`sudo usermod -aG lp buffetapp`) y reinicia el servicio.                                                                                                                                 |
| USB: «No existe el dispositivo»                  | Impresora desconectada/apagada o en otro nodo (`ls /dev/usb/`).                                                                                                                                                                     |
| No pita                                          | El pitido usa `ESC B n t`; no todas las impresoras tienen zumbador o lo soportan. Desactiva «Pitido» si imprime caracteres extra.                                                                                                   |
| No corta                                         | Desactiva «Corte» en impresoras sin cuchilla (se añade avance de papel en su lugar).                                                                                                                                                |
| Star/Epson cloud no recibe nada                  | Revisa URL y clave, intervalo de consulta, **fecha/hora (SNTP)** y que la red de la impresora tenga salida a Internet.                                                                                                              |
| Quiero ver qué se envía sin gastar papel         | `buffetapp-print-agent fake-printer --port 9100 --out ./tickets` en un PC y apunta la impresora de BuffetApp a la IP de ese PC: cada trabajo se guarda en `.bin` y se muestra en texto.                                             |

Registros: `journalctl -u buffetapp-print-agent` (Linux), `/Library/Logs/BuffetApp/print-agent.log` (macOS), `C:\ProgramData\BuffetApp\agent\agent.log` (Windows), `docker logs buffetapp-print-agent` (Docker).
