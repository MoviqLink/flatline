# Local UPS / SAI local

[English and Spanish setup and verification guide](../apps/web/public/guides/ups.html)

## English

Install Network UPS Tools (NUT) for the operating system and configure its driver for the UPS model. The node only calls the independently installed, read-only client and requests `ups.status` from the local NUT server at the loopback address. Use the local UPS name configured in NUT, without a host or port.

From `apps/node`, start the local observation with a dedicated, private output path.

```sh
node src/main.ts --power-nut ups --nut-status-file ./flatline-nut-status.json
```

The observation is replaced atomically after each query. Its fields are `source` (`"nut"`), `state` (`"utility"`, `"battery"` or `"unknown"`), and `observedAt` (UTC seconds since the Unix epoch). The optional `reason` is one of `"self-test"`, `"voltage-regulation"`, `"ambiguous"` or `"unavailable"`. The node waits ten seconds after each poll before the next query. A local NUT query has a three-second timeout. Reporting to a receiver can lengthen the interval. Use the observation timestamp to detect stale readings.

With only those two flags, the process writes the local file. Adding `--zone` and `--deliver` enables the existing report queue and its delivery. Those reports carry the normal node ID, coarse zone, timestamp and supply flag. NUT can report that it sees mains present. Battery operation is available in the local file and does not send a mains-loss report. Use the local mode for the field gateway's observation file.

The published NUT status codes describe what one UPS reports. An `OB` observation can reflect a supply outside the device's accepted range. Some drivers fail to mark self-tests. Check your model's actual indications before treating a transfer as evidence about the local input. A site observation alone cannot establish a regional outage.

With the example path, the node also keeps `./flatline-nut-status.json.events.json`. This file is a JSON array with the same fields as the latest observation. The journal keeps the first known state and subsequent changes between utility and battery, with their original timestamps and a maximum of 200 entries. It survives a restart and works with the internet disconnected. Unknown reads stay in the latest observation. Configure the local field gateway to read the journal and use `GET /api/v1/node-events.json` after the link returns. Run one node writer per output path.

## Español

Instala Network UPS Tools (NUT) para tu sistema operativo y configura su controlador para el modelo de SAI. El nodo solo ejecuta el cliente de lectura ya instalado y solicita `ups.status` al servidor NUT en la dirección local de bucle. Usa el nombre local del SAI configurado en NUT, sin servidor ni puerto.

Desde `apps/node`, inicia la observación con una ruta privada reservada para este archivo.

```sh
node src/main.ts --power-nut ups --nut-status-file ./flatline-nut-status.json
```

La observación se sustituye de forma atómica después de cada consulta. Sus campos son `source` (`"nut"`), `state` (`"utility"`, `"battery"` o `"unknown"`) y `observedAt` (segundos UTC desde la época Unix). El campo opcional `reason` puede ser `"self-test"`, `"voltage-regulation"`, `"ambiguous"` o `"unavailable"`. El nodo espera diez segundos después de cada sondeo. Cada consulta a NUT tiene un límite de tres segundos. Los envíos a un receptor pueden alargar el intervalo. Usa la marca de tiempo de la observación para detectar datos caducados.

Con solo esos dos parámetros, el proceso escribe el archivo local. Añadir `--zone` y `--deliver` activa la cola y la entrega existentes. Esos avisos llevan el identificador de nodo, la zona aproximada, la hora y el estado de alimentación del formato habitual. NUT puede informar de que detecta suministro. El funcionamiento a batería queda en el archivo local y no genera avisos de pérdida de suministro. Usa el modo local para el archivo de observación de la pasarela de campo.

Los códigos de estado NUT describen la indicación de un solo SAI. Una lectura `OB` puede deberse a una alimentación fuera del rango aceptado por el equipo. Algunos controladores omiten la marca de autoprueba. Comprueba las indicaciones reales de tu modelo antes de interpretar una transferencia como evidencia sobre la alimentación local. Este dato de una instalación es insuficiente para establecer un apagón regional.

Con la ruta del ejemplo, el nodo también guarda `./flatline-nut-status.json.events.json`. El archivo contiene un array JSON con los mismos campos que la última observación. El diario conserva el primer estado conocido y los cambios posteriores entre red y batería con sus marcas de tiempo originales y un máximo de 200 entradas. Sobrevive a reinicios y funciona con internet desconectado. Las lecturas desconocidas quedan en la última observación. Configura la pasarela de campo local para leer el diario y consulta `GET /api/v1/node-events.json` al recuperar el enlace. Ejecuta un solo nodo escritor por ruta de salida.

## Sources / Fuentes

- [Network UPS Tools, read-only `upsc` client / cliente de lectura `upsc`](https://networkupstools.org/docs/man/upsc.html)
- [Network UPS Tools Developer Guide, UPS status flags / estados del SAI](https://networkupstools.org/docs/developer-guide.chunked/new-drivers.html#_status_data)
