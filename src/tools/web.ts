/**
 * Web API tools (for web apps). These authenticate with the PUBLIC API key
 * (ADAPTY_PUBLIC_API_KEY) and identify the profile in the request BODY.
 *
 * Endpoints (base https://api.adapty.io):
 *   POST /api/v2/web-api/paywall/        Get paywall by placement
 *   POST /api/v2/web-api/paywall/visit/  Record paywall view
 *   POST /api/v2/web-api/attribution/    Add custom attribution
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { AdaptyError, adaptyRequest } from "../services/client.js";
import { customerUserIdField, profileIdField, responseFormatField } from "../schemas/common.js";
import { errorResult, textResult, webPaywallResult } from "../utils/format.js";
import { compact } from "../utils/object.js";
import type { WebPaywallResponse } from "../types.js";

const storeField = z
  .string()
  .describe("Store where the product is bought: 'app_store', 'play_store', 'stripe', or your custom Store ID.");

/** Validate that at least one body identity is present (web API identifies in the body). */
function assertBodyIdentity(args: { customer_user_id?: string; profile_id?: string }): void {
  if (!args.customer_user_id?.trim() && !args.profile_id?.trim()) {
    throw new AdaptyError("Provide either 'customer_user_id' or 'profile_id' to identify the profile.");
  }
}

export function registerWebTools(server: McpServer): void {
  server.registerTool(
    "adapty_web_get_paywall",
    {
      title: "Get Web Paywall",
      description: `(Web API, PUBLIC key) Fetch the paywall assigned to a placement for a given user, for rendering in a web app.

Args:
  - store: 'app_store' | 'play_store' | 'stripe' | custom Store ID
  - placement_id: the placement configured in the Adapty Dashboard
  - customer_user_id / profile_id: profile identity (one required)
  - locale (optional): paywall locale, e.g. 'en' or 'pt-br'
  - response_format: 'markdown' (default) or 'json'

Returns: the paywall (variation_id, paywall_id, products with eligibility, remote_config). Keep the
variation_id — you need it for adapty_web_record_paywall_view and when recording the purchase.`,
      inputSchema: {
        store: storeField,
        placement_id: z.string().min(1).describe("Placement ID from the Adapty Dashboard."),
        customer_user_id: customerUserIdField,
        profile_id: profileIdField,
        locale: z.string().optional().describe("Paywall locale, e.g. 'en', 'pt-br'."),
        response_format: responseFormatField,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        assertBodyIdentity(args);
        const data = await adaptyRequest<WebPaywallResponse>({
          method: "POST",
          path: "/api/v2/web-api/paywall/",
          auth: "public",
          body: compact({
            store: args.store,
            placement_id: args.placement_id,
            locale: args.locale,
            customer_user_id: args.customer_user_id,
            profile_id: args.profile_id,
          }),
        });
        return webPaywallResult(data, args.response_format);
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_web_record_paywall_view",
    {
      title: "Record Web Paywall View",
      description: `(Web API, PUBLIC key) Log that a paywall was shown to a user, so Adapty can measure paywall conversion accurately.

Args:
  - store: 'app_store' | 'play_store' | 'stripe' | custom Store ID
  - variation_id: the variation_id returned by adapty_web_get_paywall
  - customer_user_id / profile_id: profile identity (one required)
  - visited_at (optional): ISO 8601 datetime the paywall was shown (defaults to now on the server)

Returns: a confirmation message (the API returns an empty body).`,
      inputSchema: {
        store: storeField,
        variation_id: z.string().min(1).describe("Variation ID from the get-paywall response."),
        customer_user_id: customerUserIdField,
        profile_id: profileIdField,
        visited_at: z.string().optional().describe("ISO 8601 datetime the paywall was shown."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (args) => {
      try {
        assertBodyIdentity(args);
        await adaptyRequest({
          method: "POST",
          path: "/api/v2/web-api/paywall/visit/",
          auth: "public",
          body: compact({
            store: args.store,
            variation_id: args.variation_id,
            customer_user_id: args.customer_user_id,
            profile_id: args.profile_id,
            visited_at: args.visited_at,
          }),
        });
        return textResult(`Recorded paywall view for variation '${args.variation_id}'.`);
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_web_add_attribution",
    {
      title: "Add Web Attribution",
      description: `(Web API, PUBLIC key) Attach marketing attribution data to a profile.

Args:
  - status: 'organic' | 'non_organic' | 'unknown' (required)
  - customer_user_id / profile_id: profile identity (one required)
  - Optional: attribution_user_id, channel, campaign, ad_group, ad_set, creative

Returns: a confirmation message (the API returns an empty body).`,
      inputSchema: {
        status: z.enum(["organic", "non_organic", "unknown"]).describe("Whether attribution is organic or not."),
        customer_user_id: customerUserIdField,
        profile_id: profileIdField,
        attribution_user_id: z.string().optional().describe("ID assigned to the user by the attribution source."),
        channel: z.string().optional().describe("Marketing channel name."),
        campaign: z.string().optional().describe("Marketing campaign name."),
        ad_group: z.string().optional().describe("Attribution ad group."),
        ad_set: z.string().optional().describe("Attribution ad set."),
        creative: z.string().optional().describe("Attribution creative keyword."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        assertBodyIdentity(args);
        await adaptyRequest({
          method: "POST",
          path: "/api/v2/web-api/attribution/",
          auth: "public",
          body: compact({
            status: args.status,
            attribution_user_id: args.attribution_user_id,
            channel: args.channel,
            campaign: args.campaign,
            ad_group: args.ad_group,
            ad_set: args.ad_set,
            creative: args.creative,
            customer_user_id: args.customer_user_id,
            profile_id: args.profile_id,
          }),
        });
        return textResult(`Added '${args.status}' attribution to the profile.`);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
