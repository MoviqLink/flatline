import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";

/** Discovery and a usable same-origin example for clients on a field network. */
export function FieldAccess(): ReactElement {
  const es = useLanguage().language === "es";
  return (
    <section className="card">
      <h3>{es ? "Consultar durante una emergencia" : "Emergency access"}</h3>
      <p>
        {es
          ? "La API, MCP y A2A consultan la misma lectura. Comprueba siempre la hora UTC y el indicador de caducidad."
          : "The API, MCP and A2A share one reading. Check its UTC timestamp and freshness before using it."}
      </p>
      <dl>
        <dt>API</dt>
        <dd>
          <a href="/api/v1/status/FR.json">GET /api/v1/status/FR.json</a> ·{" "}
          <a href="/api/v1/status.json">{es ? "Zonas" : "Zones"}</a>
        </dd>
        <dt>MCP</dt>
        <dd>
          <code>POST /mcp · get_zone</code>
        </dd>
        <dt>A2A 0.3</dt>
        <dd>
          <a href="/.well-known/agent-card.json">{es ? "Ficha del agente" : "Agent card"}</a> ·{" "}
          <code>POST /a2a · message/send</code>
        </dd>
      </dl>
      <p>
        {es
          ? "En un nodo con pasarela local, la red de la instalación puede consultar la última copia aunque falle Starlink. El estado y el diario del SAI corresponden a esa instalación."
          : "A field gateway serves its saved reading on the local network during a Starlink interruption. Its UPS reading and transfer journal apply to that installation."}
      </p>
      <details className="fold">
        <summary>{es ? "Ejemplo de mensaje A2A" : "Example A2A message"}</summary>
        <pre className="mono desk-line">
          {JSON.stringify(
            {
              jsonrpc: "2.0",
              id: 1,
              method: "message/send",
              params: {
                message: {
                  kind: "message",
                  role: "user",
                  messageId: "field-example",
                  parts: [{ kind: "text", text: "FR" }],
                },
              },
            },
            null,
            2,
          )}
        </pre>
      </details>
    </section>
  );
}
