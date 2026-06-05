/**
 * Integration tools: read and set third-party integration identifiers on a profile.
 *
 * Endpoints:
 *   GET  /api/v2/server-side-api/integration/profile/set/integration-identifiers/
 *   POST /api/v2/server-side-api/integration/profile/set/integration-identifiers/
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { AdaptyError, adaptyRequest } from "../services/client.js";
import { identityShape, responseFormatField, toIdentity } from "../schemas/common.js";
import { errorResult, integrationIdentifiersResult, textResult } from "../utils/format.js";
import { compact, isEmpty } from "../utils/object.js";
import type { IntegrationIdentifiers } from "../types.js";

const INTEGRATION_PATH = "/api/v2/server-side-api/integration/profile/set/integration-identifiers/";

/** The set of supported integration identifier keys. */
const IDENTIFIER_KEYS = [
  "adjust_device_id",
  "airbridge_device_id",
  "amplitude_device_id",
  "amplitude_user_id",
  "appmetrica_device_id",
  "appmetrica_profile_id",
  "appsflyer_id",
  "branch_id",
  "facebook_anonymous_id",
  "firebase_app_instance_id",
  "mixpanel_user_id",
  "one_signal_player_id",
  "one_signal_subscription_id",
  "posthog_distinct_user_id",
  "pushwoosh_hwid",
  "tenjin_analytics_installation_id",
] as const;

/** Build a Zod raw shape with one optional string field per identifier key. */
const identifierShape = Object.fromEntries(
  IDENTIFIER_KEYS.map((key) => [key, z.string().optional().describe(`Identifier for the ${key.split("_")[0]} integration.`)]),
) as Record<(typeof IDENTIFIER_KEYS)[number], z.ZodOptional<z.ZodString>>;

export function registerIntegrationTools(server: McpServer): void {
  server.registerTool(
    "adapty_get_integration_identifiers",
    {
      title: "Get Adapty Integration Identifiers",
      description: `Retrieve the third-party integration identifiers stored on a profile (Adjust, AppsFlyer, Amplitude, Mixpanel, OneSignal, Firebase, Branch, PostHog, Pushwoosh, etc.).

Identify the profile with either customer_user_id or profile_id (one required).

Args:
  - customer_user_id / profile_id: profile identity (one required)
  - response_format: 'markdown' (default) or 'json'

Returns: an object mapping integration keys to identifier values (null where unset).`,
      inputSchema: { ...identityShape, response_format: responseFormatField },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        const data = await adaptyRequest<IntegrationIdentifiers>({
          method: "GET",
          path: INTEGRATION_PATH,
          identity: toIdentity(args),
          requireIdentity: true,
        });
        return integrationIdentifiersResult(data, args.response_format);
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_set_integration_identifiers",
    {
      title: "Set Adapty Integration Identifiers",
      description: `Attach one or more third-party integration identifiers to a profile. At least one identifier must be provided.

Identify the profile with either customer_user_id or profile_id (one required).

Args:
  - customer_user_id / profile_id: profile identity (one required)
  - One or more of: adjust_device_id, airbridge_device_id, amplitude_device_id, amplitude_user_id, appmetrica_device_id, appmetrica_profile_id, appsflyer_id, branch_id, facebook_anonymous_id, firebase_app_instance_id, mixpanel_user_id, one_signal_player_id, one_signal_subscription_id, posthog_distinct_user_id, pushwoosh_hwid, tenjin_analytics_installation_id

Returns: a confirmation message listing the identifiers that were set (the API responds with an empty body).`,
      inputSchema: { ...identityShape, ...identifierShape },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        const body = compact(Object.fromEntries(IDENTIFIER_KEYS.map((k) => [k, args[k]])) as Record<string, unknown>);
        if (isEmpty(body)) {
          throw new AdaptyError("Provide at least one integration identifier to set.");
        }
        await adaptyRequest<void>({
          method: "POST",
          path: INTEGRATION_PATH,
          identity: toIdentity(args),
          requireIdentity: true,
          body,
        });
        return textResult(`Set ${Object.keys(body).length} integration identifier(s): ${Object.keys(body).join(", ")}.`);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
