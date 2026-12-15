
interface ConnectorEnv {
  SHOPIFY_CLIENT_ID: string;
  SHOPIFY_CLIENT_SECRET: string;
  SHOPIFY_STORE: string;
  CONNECTOR_API_KEY: string;
}

async function getShopifyToken(
  env: ConnectorEnv
): Promise<string> {

  const response = await fetch(
    `https://${env.SHOPIFY_STORE}/admin/oauth/access_token`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: env.SHOPIFY_CLIENT_ID,
        client_secret: env.SHOPIFY_CLIENT_SECRET
      })
    }
  );

  if (!response.ok) {
    throw new Error(
      `Shopify authentication failed: HTTP ${response.status}`
    );
  }

  const data = await response.json() as {
    access_token: string;
    expires_in: number;
  };

  if (!data.access_token) {
    throw new Error("Access token not received");
  }

  return data.access_token;
}

async function shopifyGraphQL(
  env: ConnectorEnv,
  query: string
) {

  const token = await getShopifyToken(env);

  const response = await fetch(
    `https://${env.SHOPIFY_STORE}/admin/api/2026-10/graphql.json`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": token
      },
      body: JSON.stringify({ query })
    }
  );

  if (!response.ok) {
    throw new Error(
      `Shopify API failed: HTTP ${response.status}`
    );
  }

  const result = await response.json() as {
    data?: unknown;
    errors?: unknown[];
  };

  if (result.errors?.length) {
    throw new Error("Shopify GraphQL query failed");
  }

  return result.data;
}

export default {
  async fetch(request, env, ctx): Promise<Response> {

    const url = new URL(request.url);

    // Allow GET requests only
    if (request.method !== "GET") {
      return Response.json(
        { error: "Method not allowed" },
        { status: 405 }
      );
    }

    // Home Page
    if (url.pathname === "/") {
      return new Response(
        "Shopify - Odoo Connector is running!"
      );
    }

    // Health Check
    if (url.pathname === "/api/health") {
      return Response.json({
        application: "Shopify - Odoo Connector",
        version: "1.1.0",
        status: "running",
        odoo: "not_connected",
        shopify: "not_tested",
        timestamp: new Date().toISOString()
      });
    }

    // API Security
    if (
      !env.CONNECTOR_API_KEY ||
      request.headers.get("Authorization") !==
      `Bearer ${env.CONNECTOR_API_KEY}`
    ) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    try {

      // Test Shopify Connection
      if (url.pathname === "/api/shopify/test") {

        const data = await shopifyGraphQL(env, `
          query {
            shop {
              id
              name
              myshopifyDomain
              currencyCode
            }
          }
        `);

        return Response.json({
          status: "success",
          shopify: "connected",
          data
        });
      }

      // Get Shopify Products
      if (url.pathname === "/api/shopify/products") {

        const data = await shopifyGraphQL(env, `
          query {
            products(first: 20) {
              nodes {
                id
                title
                handle
                status
                totalInventory
                variants(first: 20) {
                  nodes {
                    id
                    title
                    sku
                    price
                    inventoryQuantity
                  }
                }
              }
            }
          }
        `);

        return Response.json({
          status: "success",
          data
        });
      }

      // Get Shopify Orders
      if (url.pathname === "/api/shopify/orders") {

        const data = await shopifyGraphQL(env, `
          query {
            orders(first: 20, reverse: true) {
              nodes {
                id
                name
                createdAt
                displayFinancialStatus
                displayFulfillmentStatus
                totalPriceSet {
                  shopMoney {
                    amount
                    currencyCode
                  }
                }
                lineItems(first: 20) {
                  nodes {
                    title
                    sku
                    quantity
                  }
                }
              }
            }
          }
        `);

        return Response.json({
          status: "success",
          data
        });
      }

      return Response.json(
        { error: "Route not found" },
        { status: 404 }
      );

    } catch (error) {

      return Response.json(
        {
          status: "error",
          message: error instanceof Error
            ? error.message
            : "Unexpected error"
        },
        { status: 502 }
      );

    }
  },
} satisfies ExportedHandler<ConnectorEnv>;
