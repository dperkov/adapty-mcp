/**
 * Purchase tools: record a transaction and grant/revoke access levels.
 *
 * Endpoints:
 *   POST /api/v2/server-side-api/purchase/set/transaction/
 *   POST /api/v2/server-side-api/purchase/profile/grant/access-level/
 *   POST /api/v2/server-side-api/purchase/profile/revoke/access-level/
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { adaptyRequest } from "../services/client.js";
import { identityShape, responseFormatField, toIdentity } from "../schemas/common.js";
import { errorResult, profileResult } from "../utils/format.js";
import { compact } from "../utils/object.js";
import type { ProfileResponse } from "../types.js";

const priceSchema = z
  .object({
    country: z.string().describe("ISO country code, e.g. 'US'."),
    currency: z.string().describe("ISO currency code, e.g. 'USD'."),
    value: z.number().describe("Price value, e.g. 9.99."),
  })
  .describe("Localized price of the purchase.");

const offerSchema = z
  .object({
    category: z.enum(["introductory", "promotional", "offer_code", "win_back"]),
    type: z.enum(["free_trial", "pay_as_you_go", "pay_up_front"]),
    id: z.string().nullable().optional().describe("Store offer identifier, if any."),
  })
  .describe("Promotional/introductory offer applied to the purchase.");

const cancellationReason = z
  .enum([
    "billing_error",
    "cancelled_by_developer",
    "new_subscription_replace",
    "price_increase",
    "product_was_not_available",
    "refund",
    "unknown",
    "upgraded",
    "voluntarily_cancelled",
    "adapty_revoked",
  ])
  .describe("Reason the purchase was cancelled/refunded.");

const sharedTxnFields = {
  store: z.string().describe("Store identifier, e.g. 'app_store', 'play_store', 'stripe', 'paddle'."),
  environment: z.enum(["Production", "Sandbox"]).default("Production"),
  store_product_id: z.string().describe("Product ID in the store."),
  store_transaction_id: z.string().describe("Transaction ID in the store."),
  store_original_transaction_id: z.string().describe("Original transaction ID in the store."),
  is_family_shared: z.boolean().default(false),
  price: priceSchema,
  purchased_at: z.string().describe("ISO 8601 datetime of the purchase."),
  variation_id: z.string().nullable().optional().describe("A/B test variation ID."),
  offer: offerSchema.nullable().optional(),
  refunded_at: z.string().nullable().optional().describe("ISO 8601 datetime if refunded."),
  cancellation_reason: cancellationReason.nullable().optional(),
};

const oneTimePurchaseSchema = z.object({
  purchase_type: z.literal("one_time_purchase"),
  ...sharedTxnFields,
});

const subscriptionTxnSchema = z.object({
  purchase_type: z.literal("subscription"),
  ...sharedTxnFields,
  originally_purchased_at: z.string().describe("ISO 8601 datetime of the original purchase."),
  expires_at: z.string().describe("ISO 8601 datetime when the subscription expires."),
  renew_status: z.boolean().describe("Whether the subscription is set to auto-renew."),
  renew_status_changed_at: z.string().nullable().optional(),
  billing_issue_detected_at: z.string().nullable().optional(),
  grace_period_expires_at: z.string().nullable().optional(),
});

const transactionSchema = z
  .discriminatedUnion("purchase_type", [oneTimePurchaseSchema, subscriptionTxnSchema])
  .describe(
    "The transaction to record. Set purchase_type='one_time_purchase' or 'subscription'. Subscriptions additionally require originally_purchased_at, expires_at and renew_status.",
  );

export function registerPurchaseTools(server: McpServer): void {
  server.registerTool(
    "adapty_set_transaction",
    {
      title: "Set Adapty Transaction",
      description: `Record a purchase transaction for a profile and grant the matching access level. The transaction appears in analytics, the Event Feed, and is forwarded to all integrations.

Identify the profile with either customer_user_id or profile_id (one required).

Args:
  - customer_user_id / profile_id: profile identity (one required)
  - transaction: object describing the purchase (see purchase_type variants)
  - response_format: 'markdown' (default) or 'json'

Returns: the updated Profile object reflecting the new transaction/access level.`,
      inputSchema: { ...identityShape, transaction: transactionSchema, response_format: responseFormatField },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (args) => {
      try {
        const data = await adaptyRequest<ProfileResponse>({
          method: "POST",
          path: "/api/v2/server-side-api/purchase/set/transaction/",
          identity: toIdentity(args),
          requireIdentity: true,
          body: args.transaction,
        });
        return profileResult(data, args.response_format);
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_grant_access_level",
    {
      title: "Grant Adapty Access Level",
      description: `Grant a paid access level to a profile WITHOUT a transaction (e.g. referral bonuses, promos). This is NOT reflected in analytics; it is sent only to the webhook integration.

Identify the profile with either customer_user_id or profile_id (one required).

Args:
  - customer_user_id / profile_id: profile identity (one required)
  - access_level_id: the access level configured on the Access Levels page (e.g. 'premium')
  - starts_at (optional): ISO 8601 datetime the access becomes active (may be in the future)
  - expires_at (optional): ISO 8601 datetime the access expires; omit/null for lifetime
  - response_format: 'markdown' (default) or 'json'

Returns: the updated Profile object.`,
      inputSchema: {
        ...identityShape,
        access_level_id: z.string().min(1).describe("Paid access level ID, e.g. 'premium'."),
        starts_at: z.string().nullable().optional().describe("ISO 8601 datetime the access starts."),
        expires_at: z.string().nullable().optional().describe("ISO 8601 datetime the access expires (null = lifetime)."),
        response_format: responseFormatField,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        const data = await adaptyRequest<ProfileResponse>({
          method: "POST",
          path: "/api/v2/server-side-api/purchase/profile/grant/access-level/",
          identity: toIdentity(args),
          requireIdentity: true,
          body: compact({
            access_level_id: args.access_level_id,
            starts_at: args.starts_at,
            expires_at: args.expires_at,
          }),
        });
        return profileResult(data, args.response_format);
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_revoke_access_level",
    {
      title: "Revoke Adapty Access Level",
      description: `Remove an access level from a profile, immediately or at a scheduled time.

Identify the profile with either customer_user_id or profile_id (one required).

Args:
  - customer_user_id / profile_id: profile identity (one required)
  - access_level_id: the access level to revoke (e.g. 'premium')
  - revoke_at (optional): ISO 8601 datetime to schedule revocation; omit/null to revoke immediately
  - response_format: 'markdown' (default) or 'json'

Returns: the updated Profile object.`,
      inputSchema: {
        ...identityShape,
        access_level_id: z.string().min(1).describe("Paid access level ID to revoke, e.g. 'premium'."),
        revoke_at: z.string().nullable().optional().describe("ISO 8601 datetime to revoke (null = immediately)."),
        response_format: responseFormatField,
      },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        const data = await adaptyRequest<ProfileResponse>({
          method: "POST",
          path: "/api/v2/server-side-api/purchase/profile/revoke/access-level/",
          identity: toIdentity(args),
          requireIdentity: true,
          body: compact({ access_level_id: args.access_level_id, revoke_at: args.revoke_at }),
        });
        return profileResult(data, args.response_format);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
