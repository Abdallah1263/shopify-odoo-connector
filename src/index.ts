
export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);

    // Home Page
    if (url.pathname === "/") {
      return new Response("Shopify - Odoo Connector is running!");
    }

    // Health Check API
    if (url.pathname === "/api/health") {
      return Response.json({
        application: "Shopify - Odoo Connector",
        version: "1.0.0",
        status: "running",
        odoo: "not_connected",
        shopify: "not_connected",
        timestamp: new Date().toISOString()
      });
    }

    return Response.json(
      { error: "Route not found" },
      { status: 404 }
    );
  },
} satisfies ExportedHandler<Env>;
