#!/usr/bin/env node
/**
 * Adapty MCP server.
 *
 * Exposes the Adapty server-side API (profiles, purchases, access levels,
 * refund saver, Stripe/Paddle validation, integration identifiers, paywalls)
 * as Model Context Protocol tools over stdio.
 *
 * Auth: set the ADAPTY_SECRET_API_KEY environment variable to your secret key.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { API_KEY_ENV_VARS, SERVER_NAME, SERVER_VERSION } from "./constants.js";
import { registerProfileTools } from "./tools/profile.js";
import { registerPurchaseTools } from "./tools/purchase.js";
import { registerRefundSaverTools } from "./tools/refundSaver.js";
import { registerIntegrationTools } from "./tools/integrations.js";
import { registerValidationTools } from "./tools/validation.js";
import { registerPaywallTools } from "./tools/paywalls.js";
import { registerWebTools } from "./tools/web.js";
import { registerAnalyticsTools } from "./tools/analytics.js";

const HELP_TEXT = `${SERVER_NAME} v${SERVER_VERSION}

A Model Context Protocol (MCP) server for the Adapty server-side API.

Usage:
  adapty-mcp-server            Run the MCP server over stdio (used by an MCP client).
  adapty-mcp-server --help     Show this help.
  adapty-mcp-server --version  Show the version.

Environment:
  ADAPTY_SECRET_API_KEY   (required) SECRET key for server-side + analytics APIs (secret_live_... / secret_test_...).
  ADAPTY_PUBLIC_API_KEY   (optional) PUBLIC key, required only for the Web API tools (public_live_...).
  ADAPTY_API_BASE_URL     (optional) Override server-side/web base URL (default: https://api.adapty.io).
  ADAPTY_ADMIN_BASE_URL   (optional) Override analytics base URL (default: https://api-admin.adapty.io).

Tools (26):
  Server-side: adapty_create_profile, adapty_get_profile, adapty_update_profile, adapty_delete_profile,
       adapty_set_transaction, adapty_grant_access_level, adapty_revoke_access_level,
       adapty_get_refund_saver_settings, adapty_set_refund_saver_settings,
       adapty_validate_stripe_purchase, adapty_validate_paddle_purchase,
       adapty_get_integration_identifiers, adapty_set_integration_identifiers,
       adapty_list_paywalls, adapty_get_paywall, adapty_update_paywall
  Web API: adapty_web_get_paywall, adapty_web_record_paywall_view, adapty_web_add_attribution
  Analytics: adapty_analytics_metrics, adapty_analytics_cohort, adapty_analytics_conversion,
       adapty_analytics_funnel, adapty_analytics_ltv, adapty_analytics_retention, adapty_analytics_placements`;

function hasApiKey(): boolean {
  return API_KEY_ENV_VARS.some((name) => {
    const value = process.env[name];
    return typeof value === "string" && value.trim().length > 0;
  });
}

function buildServer(): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  registerProfileTools(server);
  registerPurchaseTools(server);
  registerRefundSaverTools(server);
  registerIntegrationTools(server);
  registerValidationTools(server);
  registerPaywallTools(server);
  registerWebTools(server);
  registerAnalyticsTools(server);
  return server;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    process.stdout.write(HELP_TEXT + "\n");
    return;
  }
  if (args.includes("--version") || args.includes("-v")) {
    process.stdout.write(`${SERVER_VERSION}\n`);
    return;
  }

  if (!hasApiKey()) {
    // Log to stderr (stdout is reserved for the MCP protocol).
    console.error(
      `ERROR: no Adapty API key found. Set ${API_KEY_ENV_VARS[0]} to your secret key ` +
        "(Adapty Dashboard -> App Settings -> General -> API keys).",
    );
    process.exit(1);
  }

  const server = buildServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`${SERVER_NAME} v${SERVER_VERSION} running on stdio.`);
}

main().catch((error) => {
  console.error("Fatal error starting adapty-mcp-server:", error);
  process.exit(1);
});
