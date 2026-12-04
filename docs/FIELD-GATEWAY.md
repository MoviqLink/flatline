# Flatline field gateway / Pasarela de campo Flatline

[English](#english) · [Español](#español)

## English

The gateway serves one saved Flatline reading on the local network. If Starlink or another internet link fails, the local network and the machine running the gateway need to remain powered. An optional UPS reports this installation's power source and retains transfer times locally.

### Run locally

Use Node 24 or newer. Install the project dependencies before travelling. From the repository root, copy a valid Flatline `api/v1/state.json` into a private directory as `state.json`, then run:

```sh
npm run node:serve -- --snapshot ./state.json
```

The default listener is `127.0.0.1:5340`. Use `--port` to change the port. To reach it from the site network, pass its IP address with `--host`. A listener outside loopback also requires `--token-file` pointing to a private file containing one bearer token. Use a private network or TLS termination for clients off the host. Pass `--public-url` with that HTTP(S) origin when the client-facing origin differs from the listen address. The A2A card advertises the configured origin. Cross-origin browser requests to the local gateway are refused.

Leave `--upstream` unset for local-only use. Set it to the full HTTP(S) URL of an authorized public Flatline state file for automatic refresh. It checks at startup and then after each fifteen-minute wait. Failed requests, malformed responses, future timestamps and older replacement snapshots leave the last valid file in place. The gateway preserves the original publication time. Check `GET /api/v1/gateway.json` for `sync`, `lastAttempt`, `lastSuccess` and `snapshotAt`. A fresh retrieval can still contain an old observation.

### Read the same assessment

| Scope                | API GET                    | MCP POST `/mcp`, `tools/call`   | A2A POST `/a2a`, `message/send`                      |
| -------------------- | -------------------------- | ------------------------------- | ---------------------------------------------------- |
| Country              | `/api/v1/status/FR.json`   | `get_zone` with `{"zone":"FR"}` | Text `FR` or data `{"zone":"FR"}`                    |
| Coverage             | `/api/v1/status.json`      | `list_zones` with `{}`          | Text `zones` or data `{"query":"zones"}`             |
| Latest UPS reading   | `/api/v1/node.json`        | `get_node` with `{}`            | Text `node` or data `{"query":"node"}`               |
| UPS transfer journal | `/api/v1/node-events.json` | `get_node_events` with `{}`     | Text `node-events` or data `{"query":"node-events"}` |

For protected routes send `Authorization: Bearer …`. The A2A discovery card at `/.well-known/agent-card.json` remains readable and describes the bearer scheme. For shell use, a private curl header file can carry the token without putting it in the command line (`--header @./private-gateway-client.headers`).

For a country, REST returns the compact result body, MCP puts it in `result.structuredContent`, and A2A puts it in the response message's data part. The coverage list uses the corresponding compact result across the same three interfaces. MCP `get_zone` also accepts `"full":true` for the whole zone and grid entries. MCP `list_zones` with `"full":true` adds zone name, probability and kind. MCP `get_line` takes `zone` and an optional `size` of `long` or `short`. The gateway serves those lines through `/api/v1/line/FR.txt` and `/api/v1/line/FR.short.txt`. It also serves the full saved state at `/api/v1/state.json`.

A2A 0.3 uses JSON-RPC with one user message and one text or data part per call. MCP uses a single JSON-RPC object per POST. Both respond directly to read-only queries. Check `generatedAt`, `stale` and `staleAfterSeconds` on regional responses. Treat an absent reading or stale snapshot as insufficient for current decisions.

```sh
gateway=http://127.0.0.1:5340
curl -fsS "$gateway/api/v1/status/FR.json"
curl -fsS --json '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_zone","arguments":{"zone":"FR"}}}' "$gateway/mcp"
curl -fsS --json '{"jsonrpc":"2.0","id":1,"method":"message/send","params":{"message":{"kind":"message","role":"user","messageId":"field-example","parts":[{"kind":"text","text":"FR"}]}}}' "$gateway/a2a"
```

### Recover the UPS journal

Start the local UPS observer as described in [NUT.md](NUT.md). Pass its latest-observation path as `--ups`; for the guide's filename, use `--ups ./apps/node/flatline-nut-status.json` from the repository root. The gateway also opens the adjacent `.events.json` journal. It serves the original UTC epoch timestamps when the network returns, including battery transfers that finished while the internet was down. A latest UPS sample older than 60 seconds is shown as unknown. These UPS outputs describe one installation and omit device identifiers, names, locations and raw sensor strings.

## Español

La pasarela sirve una lectura de Flatline guardada en la red local. Si se corta Starlink u otro enlace de internet, la red local y el equipo que ejecuta la pasarela deben seguir alimentados. Un SAI opcional informa del origen de la alimentación en esa instalación y guarda las horas de transferencia localmente.

### Ejecutar en local

Usa Node 24 o posterior. Instala las dependencias antes de salir. Desde la raíz del repositorio, copia un `api/v1/state.json` válido de Flatline en un directorio privado con el nombre `state.json` y ejecuta:

```sh
npm run node:serve -- --snapshot ./state.json
```

La dirección predeterminada es `127.0.0.1:5340`. Usa `--port` para cambiar el puerto. Para consultar la pasarela desde la red de la instalación, indica su IP con `--host`. Si escucha fuera de la interfaz de bucle local, `--token-file` debe apuntar a un archivo privado que contenga un token de acceso. Usa una red privada o terminación TLS para clientes de otros equipos. Si el origen que ven los clientes es distinto de la dirección de escucha, indica ese origen HTTP(S) con `--public-url`. La ficha A2A anuncia el origen configurado. La pasarela local rechaza peticiones de navegadores desde otros orígenes.

Deja `--upstream` sin configurar para el modo local. Para actualizar automáticamente, indica la URL HTTP(S) completa del archivo público de estado de Flatline cuyo uso esté autorizado. La pasarela consulta al arrancar y tras cada espera de quince minutos. Si falla la petición, la respuesta es inválida, la fecha es futura o la lectura es anterior, conserva el último archivo válido y su hora original. Consulta `GET /api/v1/gateway.json` para ver `sync`, `lastAttempt`, `lastSuccess` y `snapshotAt`. Una descarga reciente puede contener una observación antigua.

### Consultar la misma lectura

| Ámbito                 | API GET                    | MCP POST `/mcp`, `tools/call`  | A2A POST `/a2a`, `message/send`                       |
| ---------------------- | -------------------------- | ------------------------------ | ----------------------------------------------------- |
| País                   | `/api/v1/status/FR.json`   | `get_zone` con `{"zone":"FR"}` | Texto `FR` o datos `{"zone":"FR"}`                    |
| Cobertura              | `/api/v1/status.json`      | `list_zones` con `{}`          | Texto `zones` o datos `{"query":"zones"}`             |
| Última lectura del SAI | `/api/v1/node.json`        | `get_node` con `{}`            | Texto `node` o datos `{"query":"node"}`               |
| Diario del SAI         | `/api/v1/node-events.json` | `get_node_events` con `{}`     | Texto `node-events` o datos `{"query":"node-events"}` |

En las rutas protegidas, envía `Authorization: Bearer …`. La ficha pública `/.well-known/agent-card.json` sigue accesible y describe la autenticación. En terminal puedes guardar la cabecera en un archivo privado y pasar `--header @./private-gateway-client.headers` a curl.

Para un país, la API devuelve el cuerpo compacto, MCP usa `result.structuredContent` y A2A lo incluye en la parte de datos del mensaje de respuesta. La forma compacta de la lista de cobertura también coincide. En MCP, `get_zone` admite `"full":true` para recuperar las entradas completas de la zona y su red eléctrica. `list_zones` admite `"full":true` para añadir nombre, probabilidad y tipo. `get_line` recibe `zone` y admite `size` con `long` o `short`. Esas líneas también están en `/api/v1/line/FR.txt` y `/api/v1/line/FR.short.txt`. El estado completo guardado está en `/api/v1/state.json`.

A2A 0.3 recibe un mensaje JSON-RPC de usuario con una sola parte de texto o datos. MCP recibe un objeto JSON-RPC por POST. Ambos contestan a consultas de lectura. Para valorar la vigencia de la información regional, comprueba `generatedAt`, `stale` y `staleAfterSeconds`. Una lectura ausente o antigua no permite valorar el estado actual.

```sh
gateway=http://127.0.0.1:5340
curl -fsS "$gateway/api/v1/status/FR.json"
curl -fsS --json '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_zone","arguments":{"zone":"FR"}}}' "$gateway/mcp"
curl -fsS --json '{"jsonrpc":"2.0","id":1,"method":"message/send","params":{"message":{"kind":"message","role":"user","messageId":"ejemplo","parts":[{"kind":"text","text":"FR"}]}}}' "$gateway/a2a"
```

### Recuperar el diario del SAI

Arranca el observador local del SAI según [NUT.md](NUT.md). Pasa la ruta del archivo de última lectura en `--ups`. Para el ejemplo de la guía, desde la raíz del repositorio usa `--ups ./apps/node/flatline-nut-status.json`. La pasarela abre también el diario `.events.json` contiguo. Al volver la red sirve las horas originales UTC en segundos desde la época Unix, incluidas las transferencias a batería que acabaron durante el corte de internet. Si la última lectura tiene más de 60 segundos se muestra como desconocida. Los datos del SAI describen una sola instalación y omiten identificadores, nombres, ubicaciones y lecturas sin procesar.
