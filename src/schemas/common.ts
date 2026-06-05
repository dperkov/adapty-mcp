/**
 * Shared Zod field definitions reused across tool input schemas.
 *
 * Tools pass a "raw shape" (a plain object of Zod fields) to registerTool, so
 * these are exported as individual fields and partial shapes that can be spread
 * into each tool's inputSchema.
 */

import { z } from "zod";

/** Supported output formats for tools that return data. */
export const RESPONSE_FORMATS = ["markdown", "json"] as const;
export type ResponseFormat = (typeof RESPONSE_FORMATS)[number];

export const responseFormatField = z
  .enum(RESPONSE_FORMATS)
  .default("markdown")
  .describe("Output format: 'markdown' for a human-readable summary (default) or 'json' for the raw Adapty API response.");

export const customerUserIdField = z
  .string()
  .min(1)
  .optional()
  .describe("Your internal user ID (sent as the adapty-customer-user-id header). Provide this OR profile_id.");

export const profileIdField = z
  .string()
  .min(1)
  .optional()
  .describe("The Adapty profile UUID (sent as the adapty-profile-id header). Best for anonymous users. Provide this OR customer_user_id.");

/** Identity fields spread into every tool that targets a specific profile. */
export const identityShape = {
  customer_user_id: customerUserIdField,
  profile_id: profileIdField,
} as const;

/** Helper to map the snake_case identity inputs to the client's ProfileIdentity. */
export function toIdentity(args: { customer_user_id?: string; profile_id?: string }): {
  customerUserId?: string;
  profileId?: string;
} {
  return { customerUserId: args.customer_user_id, profileId: args.profile_id };
}
