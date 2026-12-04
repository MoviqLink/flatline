export function agentCard(origin: string, local: boolean, history: boolean, bearer = false) {
  return {
    protocolVersion: "0.3.0",
    name: "Flatline",
    version: "1.0.0",
    description:
      "Read a published electricity and connectivity assessment with its observation time.",
    url: new URL("/a2a", origin).href,
    ...(bearer
      ? {
          securitySchemes: { field: { type: "http", scheme: "bearer" } },
          security: [{ field: [] }],
        }
      : {}),
    preferredTransport: "JSONRPC",
    capabilities: { streaming: false, pushNotifications: false },
    defaultInputModes: ["text/plain", "application/json"],
    defaultOutputModes: ["text/plain", "application/json"],
    skills: [
      {
        id: "zone-status",
        name: "Regional status",
        description: "Send a two-letter country code or zones to list coverage.",
        tags: ["electricity", "observations"],
        examples: ["FR", "zones"],
      },
      ...(local
        ? [
            {
              id: "node-status",
              name: "Local UPS status",
              description: "Send node to read the power source at this installation.",
              tags: ["local", "power"],
              examples: ["node"],
            },
          ]
        : []),
      ...(history
        ? [
            {
              id: "node-events",
              name: "Local UPS journal",
              description: "Send node-events for known local UPS transfer times.",
              tags: ["local", "power"],
              examples: ["node-events"],
            },
          ]
        : []),
    ],
  };
}
