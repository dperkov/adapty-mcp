/**
 * Payment-processor validation tools: import purchases from Stripe and Paddle.
 *
 * Endpoints:
 *   POST /api/v1/sdk/purchase/stripe/token/validate/        (Content-Type: application/vnd.api+json)
 *   POST /api/v2/server-side-api/purchase/paddle/token/validate/
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { adaptyRequest } from "../services/client.js";
import { responseFormatField } from "../schemas/common.js";
import { errorResult, profileResult, textResult } from "../utils/format.js";
import type { ProfileResponse } from "../types.js";

export function registerValidationTools(server: McpServer): void {
  server.registerTool(
    "adapty_validate_stripe_purchase",
    {
      title: "Validate Stripe Purchase",
      description: `Validate a Stripe purchase by token and import its transaction history into the Adapty profile with the given customer_user_id (the profile is created if it does not exist). Requires Stripe credentials configured in your Adapty app settings.

Args:
  - customer_user_id: your internal user ID to attach the imported purchases to
  - stripe_token: a Stripe Subscription id ('sub_...') or Payment Intent id ('pi_...')

Returns: a confirmation message on success (the API returns an empty/null data payload).`,
      inputSchema: {
        customer_user_id: z.string().min(1).describe("Your internal user ID to attach the purchase to."),
        stripe_token: z.string().min(1).describe("Stripe Subscription id ('sub_...') or Payment Intent id ('pi_...')."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        await adaptyRequest({
          method: "POST",
          path: "/api/v1/sdk/purchase/stripe/token/validate/",
          contentType: "application/vnd.api+json",
          body: {
            data: {
              type: "stripe_receipt_validation_result",
              attributes: { customer_user_id: args.customer_user_id, stripe_token: args.stripe_token },
            },
          },
        });
        return textResult(`Stripe purchase validated and imported for customer_user_id '${args.customer_user_id}'.`);
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_validate_paddle_purchase",
    {
      title: "Validate Paddle Purchase",
      description: `Validate a Paddle purchase by token and import its transaction history into the Adapty profile with the given customer_user_id (the profile is created if it does not exist). Requires Paddle credentials configured in your Adapty app settings.

Args:
  - customer_user_id: your internal user ID to attach the imported purchases to
  - paddle_token: a Paddle transaction id ('txn_...') or subscription id ('sub_...')
  - response_format: 'markdown' (default) or 'json'

Returns: the resulting Profile object with the imported subscriptions/purchases.`,
      inputSchema: {
        customer_user_id: z.string().min(1).describe("Your internal user ID to attach the purchase to."),
        paddle_token: z.string().min(1).describe("Paddle transaction id ('txn_...') or subscription id ('sub_...')."),
        response_format: responseFormatField,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        const data = await adaptyRequest<ProfileResponse>({
          method: "POST",
          path: "/api/v2/server-side-api/purchase/paddle/token/validate/",
          body: { customer_user_id: args.customer_user_id, paddle_token: args.paddle_token },
        });
        return profileResult(data, args.response_format);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
