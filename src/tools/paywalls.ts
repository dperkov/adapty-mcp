/**
 * Paywall tools: list, get, and update paywalls (remote configs).
 *
 * Endpoints:
 *   GET /api/v2/server-side-api/paywalls/
 *   GET /api/v2/server-side-api/paywalls/{paywall_id}/
 *   PUT /api/v2/server-side-api/paywalls/{paywall_id}/
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { adaptyRequest } from "../services/client.js";
import { responseFormatField } from "../schemas/common.js";
import { errorResult, paywallListResult, paywallResult } from "../utils/format.js";
import type { Paywall, PaywallListResponse } from "../types.js";

const PAYWALLS_PATH = "/api/v2/server-side-api/paywalls/";

const paywallIdField = z.string().uuid().describe("The paywall UUID.");

export function registerPaywallTools(server: McpServer): void {
  server.registerTool(
    "adapty_list_paywalls",
    {
      title: "List Adapty Paywalls",
      description: `List the paywalls configured in your Adapty app, with pagination.

Args:
  - page: page number, starting at 1 (default: 1)
  - page_size: items per page, 1-100 (default: 20)
  - response_format: 'markdown' (default) or 'json'

Returns: { data: Paywall[], meta: { pagination: { count, page, pages } } }. Use the 'page' argument to fetch further pages.`,
      inputSchema: {
        page: z.number().int().min(1).default(1).describe("Page number (>=1)."),
        page_size: z.number().int().min(1).max(100).default(20).describe("Items per page (1-100)."),
        response_format: responseFormatField,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        const data = await adaptyRequest<PaywallListResponse>({
          method: "GET",
          path: PAYWALLS_PATH,
          query: { "page[number]": args.page, "page[size]": args.page_size },
        });
        return paywallListResult(data, args.response_format);
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_get_paywall",
    {
      title: "Get Adapty Paywall",
      description: `Retrieve a single paywall by ID, including its products, remote configs (per locale) and main screenshot.

Args:
  - paywall_id: the paywall UUID
  - response_format: 'markdown' (default) or 'json'

Returns: the Paywall object. Returns status 404 if the paywall does not exist.`,
      inputSchema: { paywall_id: paywallIdField, response_format: responseFormatField },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        const data = await adaptyRequest<Paywall>({
          method: "GET",
          path: `${PAYWALLS_PATH}${encodeURIComponent(args.paywall_id)}/`,
        });
        return paywallResult(data, args.response_format);
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_update_paywall",
    {
      title: "Update Adapty Paywall",
      description: `Update a paywall's remote configs (the locale-specific JSON used to customise the paywall's appearance/behaviour).

IMPORTANT: this OVERWRITES all existing remote configs. To preserve others, first call adapty_get_paywall, copy its remote_configs, modify the ones you need, and send the full list here.

Args:
  - paywall_id: the paywall UUID
  - remote_configs: array of { locale, data } where 'data' is a JSON string (e.g. "{\\"title\\":\\"Premium\\"}")
  - response_format: 'markdown' (default) or 'json'

Returns: the updated Paywall object.`,
      inputSchema: {
        paywall_id: paywallIdField,
        remote_configs: z
          .array(
            z.object({
              locale: z.string().min(1).describe("Locale code, e.g. 'en', 'es', 'fr'."),
              data: z.string().describe("JSON string with the remote config payload."),
            }),
          )
          .min(1)
          .describe("Full list of remote configs to set (overwrites existing ones)."),
        response_format: responseFormatField,
      },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        const data = await adaptyRequest<Paywall>({
          method: "PUT",
          path: `${PAYWALLS_PATH}${encodeURIComponent(args.paywall_id)}/`,
          body: { remote_configs: args.remote_configs },
        });
        return paywallResult(data, args.response_format);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
