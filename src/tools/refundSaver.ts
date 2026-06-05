/**
 * Refund Saver tools: read and set a profile's refund preference + data-sharing consent.
 *
 * Endpoints:
 *   GET  /api/v2/server-side-api/purchase/profile/refund-saver/settings/
 *   POST /api/v2/server-side-api/purchase/profile/refund-saver/settings/
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { AdaptyError, adaptyRequest } from "../services/client.js";
import { identityShape, responseFormatField, toIdentity } from "../schemas/common.js";
import { errorResult, refundSaverResult } from "../utils/format.js";
import { compact } from "../utils/object.js";
import type { RefundSaverSettingsResponse } from "../types.js";

const REFUND_SAVER_PATH = "/api/v2/server-side-api/purchase/profile/refund-saver/settings/";

export function registerRefundSaverTools(server: McpServer): void {
  server.registerTool(
    "adapty_get_refund_saver_settings",
    {
      title: "Get Adapty Refund Saver Settings",
      description: `Read the Refund Saver preference for a profile: whether Adapty should ask Apple to grant/decline refund requests, and whether the user consented to share their data with Apple.

Identify the profile with either customer_user_id or profile_id (one required).

Args:
  - customer_user_id / profile_id: profile identity (one required)
  - response_format: 'markdown' (default) or 'json'

Returns: { profile_id, settings: { consent, custom_preference } }.`,
      inputSchema: { ...identityShape, response_format: responseFormatField },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        const data = await adaptyRequest<RefundSaverSettingsResponse>({
          method: "GET",
          path: REFUND_SAVER_PATH,
          identity: toIdentity(args),
          requireIdentity: true,
        });
        return refundSaverResult(data, args.response_format);
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_set_refund_saver_settings",
    {
      title: "Set Adapty Refund Saver Settings",
      description: `Set the Refund Saver preference and/or record data-sharing consent for a profile. At least one of custom_preference or consent must be provided.

Identify the profile with either customer_user_id or profile_id (one required).

Args:
  - customer_user_id / profile_id: profile identity (one required)
  - custom_preference (optional): 'grant' (approve refunds), 'no_preference', or 'decline' (decline refunds)
  - consent (optional): true if the user consented to share their data with Apple
  - response_format: 'markdown' (default) or 'json'

Returns: the updated { profile_id, settings } object.`,
      inputSchema: {
        ...identityShape,
        custom_preference: z
          .enum(["grant", "no_preference", "decline"])
          .optional()
          .describe("Per-user refund preference: 'grant', 'no_preference', or 'decline'."),
        consent: z.boolean().optional().describe("Whether the user consented to share their data with Apple."),
        response_format: responseFormatField,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        if (args.custom_preference === undefined && args.consent === undefined) {
          throw new AdaptyError("Provide at least one of 'custom_preference' or 'consent'.");
        }
        const data = await adaptyRequest<RefundSaverSettingsResponse>({
          method: "POST",
          path: REFUND_SAVER_PATH,
          identity: toIdentity(args),
          requireIdentity: true,
          body: compact({ custom_preference: args.custom_preference, consent: args.consent }),
        });
        return refundSaverResult(data, args.response_format);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
