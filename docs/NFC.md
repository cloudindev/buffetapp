# Etiquetas NFC en las mesas

BuffetApp permite que el comensal abra la carta/pedido de su mesa acercando el móvil a una etiqueta NFC pegada en la mesa. Este documento explica los modos disponibles y cómo programar una etiqueta **NTAG 424 DNA** en modo SUN.

> Implementación del servidor: `apps/web/src/server/nfc/` (`sun.ts`, `cmac.ts`, `keys.ts`), basada en la nota de aplicación NXP **AN12196**.

## 1. Modos de mesa

| Modo | Etiqueta | Qué contiene | ¿Pide PIN? | Seguridad |
|------|----------|--------------|-----------|-----------|
| **NONE** | Ninguna | Solo QR / acceso manual | Sí | La del PIN |
| **STATIC** | NTAG213 / NTAG215 / NTAG216 (baratas) | URL fija, idéntica en cada lectura (equivale a un QR) | **Sí** | Cualquiera puede copiar la URL y abrirla desde casa, por eso se exige el PIN de mesa |
| **SUN** | **NTAG 424 DNA** | URL que cambia en cada lectura: `picc_data` (UID + contador cifrados) y `cmac` (firma) | **No** | El servidor comprueba la firma y que el contador sea estrictamente mayor que el último visto: una URL copiada o reenviada no vuelve a funcionar |

En modo SUN, cada toque produce una URL como:

```
https://buffetapp.es/n/la-tasca?picc_data=EF963FF7828658A599F3041510671E88&cmac=94EED9EE65337086
```

El servidor:
1. Descifra `picc_data` con la **clave SDM Meta Read** (AES‑128‑CBC, IV cero) → byte `C7`, UID de 7 bytes y contador de lecturas (3 bytes, little endian).
2. Deriva la clave de sesión `KSesSDMFileReadMAC = CMAC(clave SDM File Read, 3CC3 0001 0080 || UID || contador)`.
3. Calcula el CMAC sobre la entrada configurada (vacía en nuestra configuración), se queda con los bytes impares (8 bytes) y lo compara en tiempo constante con `cmac`.
4. Comprueba que el contador sea mayor que el último guardado para esa etiqueta (anti‑replay).

### Importante: tipo de etiqueta

- Los móviles **solo leen NFC de 13,56 MHz** (ISO 14443 / NFC Forum). **No leen RFID de 125 kHz** (llaveros de acceso EM4100, T5577, etc.). Una etiqueta de 125 kHz no sirve para BuffetApp.
- Para modo SUN la etiqueta debe ser **NTAG 424 DNA** (o NTAG 424 DNA TagTamper). Las NTAG213/215/216 no pueden generar SUN y solo valen para el modo STATIC.
- Para pegar sobre mesas metálicas, usar etiquetas **on‑metal / anti‑metal** (con ferrita).

## 2. Asignación de claves (fija en BuffetApp)

Una NTAG 424 DNA tiene 5 claves AES‑128 (Key 0 … Key 4), todas a `00000000000000000000000000000000` de fábrica.

| Clave | Uso en BuffetApp | Valor |
|-------|------------------|-------|
| **Key 0** | Clave maestra de la aplicación (autenticación para cambiar ajustes/claves) | Elegida por el restaurante/instalador. **Cámbiala** y guárdala en lugar seguro (no la necesita BuffetApp) |
| **Key 1** | **SDM Meta Read** (cifra `picc_data`) | "Clave Meta (Key 1)" de la pantalla **Alta de etiqueta** |
| **Key 2** | **SDM File Read** (firma `cmac`) | "Clave File (Key 2)" de la pantalla **Alta de etiqueta** |
| Key 3, Key 4 | Sin uso | Se pueden dejar o cambiar a valores aleatorios |

Las claves de cada etiqueta se generan en el servidor y se guardan cifradas (AES‑256‑GCM con `NFC_MASTER_KEY`). Cada etiqueta debe tener **sus propias** claves: no reutilices las de otra mesa.

## 3. Plantilla de URL y cálculo de offsets

### 3.1 Plantilla

En la pantalla **Alta de etiqueta** aparece la URL a grabar. Tiene esta forma (con el slug de tu restaurante):

```
https://buffetapp.es/n/{slug}?picc_data=00000000000000000000000000000000&cmac=0000000000000000
```

- `picc_data=` va seguido de **32** ceros (16 bytes en hexadecimal).
- `cmac=` va seguido de **16** ceros (8 bytes en hexadecimal).
- No añadas nada después del `cmac`.
- La etiqueta sobrescribe esos ceros en cada lectura; el resto de la URL no cambia.

### 3.2 Cómo calcular los offsets

Los offsets se cuentan en bytes **desde el inicio del fichero NDEF (File 02)**. Con un registro URI corto (lo normal) el fichero empieza así:

| Byte(s) | Contenido |
|---------|-----------|
| 0–1 | NLEN (longitud del mensaje NDEF, 2 bytes) |
| 2 | `D1` (cabecera del registro: MB, ME, SR, TNF=1) |
| 3 | `01` (longitud del tipo) |
| 4 | Longitud del payload |
| 5 | `55` (tipo `U` = URI) |
| 6 | `04` (prefijo URI = `https://`) |
| 7… | Resto de la URL **sin** `https://` |

Por tanto, con prefijo `04`:

```
PICCDataOffset    = 7 + longitud("buffetapp.es/n/{slug}?picc_data=")
SDMMACOffset      = PICCDataOffset + 32 + longitud("&cmac=")  =  PICCDataOffset + 38
SDMMACInputOffset = SDMMACOffset          (entrada del MAC vacía)
```

**Ejemplo** con slug `la-tasca`:

- `buffetapp.es/n/la-tasca?picc_data=` tiene 12 + 3 + 8 + 11 = **34** caracteres.
- PICCDataOffset = 7 + 34 = **41** = `0x29`
- SDMMACOffset = 41 + 38 = **79** = `0x4F`
- SDMMACInputOffset = **79** = `0x4F`

> Si tu herramienta graba la URL **sin** prefijo abreviado (identificador `00` y la URL completa con `https://`), suma 8 a todos los offsets. En caso de duda, lee el fichero 02 en hexadecimal y busca la posición del primer `30` (carácter `0`) de los ceros de `picc_data`: ese índice es el PICCDataOffset.

> **SDMMACInputOffset == SDMMACOffset** significa que el MAC se calcula sobre una entrada vacía; es la configuración que espera BuffetApp por defecto. (El servidor admite también un `macInput` si en el futuro se firma parte de la URL, pero entonces hay que configurarlo en la etiqueta del restaurante.)

### 3.3 Ajustes del fichero (ChangeFileSettings, File 02)

| Campo | Valor | Significado |
|-------|-------|-------------|
| FileOption | `40` | SDM activado, comunicación plain |
| AccessRights | `00 E0` | RW = Key 0, Change = Key 0, **Read = libre (E)**, **Write = Key 0** (¡importante! de fábrica la escritura es libre) |
| SDMOptions | `C1` | Mirror de UID + mirror de contador, codificación ASCII |
| SDMAccessRights | `FF 12` | SDMCtrRet = F (sin acceso), **SDMMetaRead = Key 1**, **SDMFileRead = Key 2** |
| PICCDataOffset | 3 bytes LE | p. ej. `29 00 00` |
| SDMMACInputOffset | 3 bytes LE | p. ej. `4F 00 00` |
| SDMMACOffset | 3 bytes LE | p. ej. `4F 00 00` |

Comando completo del ejemplo `la-tasca` (lo que la herramienta envía tras autenticarse con Key 0, en modo Full):

```
ChangeFileSettings  File=02  Data = 40 00E0 C1 FF12 290000 4F0000 4F0000
```

No actives "SDMENCFileData" ni "SDMReadCtrLimit".

## 4. Programar con NXP TagXplorer (escritorio + lector PC/SC)

Necesitas: PC con Java, **NXP TagXplorer**, un lector USB PC/SC compatible con ISO 14443 (p. ej. ACR1252U, Identiv uTrust 3700F), la etiqueta NTAG 424 DNA nueva y la pantalla **Alta de etiqueta** abierta en BuffetApp. Los nombres exactos de los menús pueden variar ligeramente entre versiones de TagXplorer.

1. **Conectar**: abre TagXplorer → *Connect* → elige el lector → coloca la etiqueta encima. Debe aparecer como *NTAG 424 DNA*.
2. **Autenticar con Key 0**: en la sección *NTAG 424 DNA* → *Security Management* → *Authenticate* (AuthenticateEV2First), Key No `0`, clave `00000000000000000000000000000000` (fábrica).
3. **Escribir la URL NDEF**: *NDEF Operations* → *Write NDEF* → tipo **URI** → pega la URL de la plantilla (con los ceros) → *Write*. Comprueba con *Read NDEF* que se grabó entera.
4. **Calcular offsets**: lee el File 02 en hexadecimal (*File Operations* → *Read Data*, File 02) y verifica la posición de los ceros de `picc_data` y `cmac` (apartado 3.2).
5. **Cambiar ajustes del fichero**: vuelve a autenticarte con Key 0 si hace falta → *Security Management* → *Change File Settings* → File **02**:
   - Communication mode: **Plain**
   - Access rights: Read = **E (free)**, Write = **0**, Read&Write = **0**, Change = **0**
   - **SDM enabled** ✔
   - UID mirror ✔, SDMReadCtr mirror ✔, ASCII encoding ✔, SDMReadCtrLimit ✘, SDMENCFileData ✘
   - SDM Meta Read access = **Key 1**; SDM File Read access = **Key 2**; SDM Ctr Ret access = **F**
   - PICCDataOffset, SDMMACInputOffset, SDMMACOffset = los calculados (en el ejemplo `41`, `79`, `79`; algunas versiones piden hexadecimal: `29`, `4F`, `4F`)
   - Aplica (*Change File Settings*).
6. **Cambiar Key 1**: *Security Management* → *Change Key* → Key No **1**, clave antigua `000…0`, clave nueva = **Clave Meta (Key 1)** de BuffetApp, versión `01`.
7. **Cambiar Key 2**: igual, Key No **2**, clave nueva = **Clave File (Key 2)** de BuffetApp, versión `01`.
8. **Cambiar Key 0 (bloqueo)**: *Change Key* → Key No **0** → nueva clave maestra secreta (aleatoria, guárdala en el gestor de contraseñas del restaurante). Tras esto, nadie sin esa clave podrá reescribir la URL, cambiar ajustes ni claves. La sesión se cierra: re‑autentícate con la nueva Key 0 si necesitas seguir.
   - Opcional e **irreversible**: en *Change File Settings* poner `Change = F` congela para siempre la configuración del File 02. Solo si estás seguro.
9. **Probar** (apartado 6).

## 5. Programar con NXP TagWriter (Android)

TagWriter (app gratuita de NXP) puede escribir la URL y configurar SDM directamente desde el móvil.

1. Abre **TagWriter** → *Write tags* → *New dataset* → **Link** (URL).
2. Pega la URL de la plantilla de BuffetApp (con los ceros).
3. Activa **Configure mirroring options / SDM** (opción disponible para NTAG 424 DNA):
   - Marca **Enable SUN message** / *SDM*.
   - Elige **Encrypted PICC data** (UID + contador cifrados), con **UID** y **Read counter** marcados.
   - Marca **SUN message (CMAC)**.
   - Selecciona en el texto de la URL el bloque de 32 ceros como posición del *PICC data* y el bloque de 16 ceros como posición del *CMAC*. TagWriter calcula los offsets por ti; la entrada del MAC debe quedar **vacía** (CMAC input offset = CMAC offset).
   - Claves SDM: **Meta Read = Key 1**, **File Read = Key 2**; Counter retrieval = sin acceso.
   - Protección de escritura del fichero con **Key 0**.
4. *Save & write* → acerca la etiqueta. TagWriter pedirá la clave actual de Key 0 (de fábrica `000…0`).
5. **Claves**: si tu versión de TagWriter permite cambiar claves (*Settings / Key management* para NTAG 424 DNA), cambia Key 1 y Key 2 por las de la pantalla **Alta de etiqueta** y Key 0 por una clave maestra secreta. Si tu versión no lo permite, haz los pasos 6–8 del apartado 4 con TagXplorer. **Mientras Key 1 y Key 2 sigan a ceros, BuffetApp rechazará la etiqueta.**

## 6. Prueba y alta definitiva

1. Con la pantalla de bloqueo desbloqueada, acerca un móvil (Android o iPhone XS o posterior) a la etiqueta.
2. Debe abrirse `https://buffetapp.es/n/{slug}?picc_data=…&cmac=…` con valores **distintos de cero**, y BuffetApp debe abrir la mesa **sin pedir PIN**.
3. Vuelve a acercar el móvil: `picc_data` y `cmac` deben cambiar (el contador sube).
4. Copia una URL ya usada y ábrela otra vez: BuffetApp debe rechazarla (contador repetido).

### Problemas frecuentes

| Síntoma | Causa probable |
|---------|----------------|
| La URL sale con todos los ceros | SDM no activado o offsets mal (apuntan fuera de los ceros) |
| La URL sale con parte del texto machacado | Offsets desplazados (¿prefijo `https://` sin abreviar? suma/resta 8) |
| BuffetApp: "etiqueta no válida" (MALFORMED) | Key 1 distinta de la registrada, o SDMOptions sin UID/contador |
| BuffetApp: firma incorrecta (BAD_CMAC) | Key 2 distinta de la registrada, o SDMMACInputOffset ≠ SDMMACOffset |
| BuffetApp: "enlace ya usado" | Normal si se reabre una URL antigua; si pasa en un toque nuevo, la etiqueta se registró con un contador mayor (p. ej. se reprogramó otra etiqueta con las mismas claves) |
| El móvil no reacciona | Etiqueta de 125 kHz, NFC del móvil desactivado, o etiqueta sobre metal sin protección anti‑metal |

## Referencias

- NXP AN12196 — *NTAG 424 DNA and NTAG 424 DNA TagTamper features and hints*.
- NXP NT4H2421Gx — hoja de datos de NTAG 424 DNA.
- RFC 4493 — *The AES-CMAC Algorithm*.
