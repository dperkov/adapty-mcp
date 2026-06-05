/**
 * Profile tools: create, get, update, delete an Adapty end-user profile.
 *
 * Endpoints:
 *   POST   /api/v2/server-side-api/profile/
 *   GET    /api/v2/server-side-api/profile/
 *   PATCH  /api/v2/server-side-api/profile/
 *   DELETE /api/v2/server-side-api/profile/
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { adaptyRequest } from "../services/client.js";
import { identityShape, responseFormatField, toIdentity } from "../schemas/common.js";
import { errorResult, profileResult, textResult } from "../utils/format.js";
import { compact } from "../utils/object.js";
import type { ProfileResponse } from "../types.js";

const PROFILE_PATH = "/api/v2/server-side-api/profile/";

const customAttributesField = z
  .array(
    z.object({
      key: z.string().max(30).describe("Attribute key (<=30 chars: letters, numbers, dashes, dots, underscores)."),
      value: z.union([z.string().max(50), z.number()]).describe("Attribute value (string <=50 chars, or a number)."),
    }),
  )
  .max(30)
  .optional()
  .describe("Up to 30 custom attributes attached to the profile.");

const installationMetaSchema = z
  .object({
    device_id: z.string().min(1).describe("Unique device identifier (UUID). Required."),
    device: z.string().optional().describe("Device model, e.g. 'iPhone 15 Pro'."),
    locale: z.string().optional().describe("Device locale, e.g. 'en'."),
    os: z.string().optional().describe("OS string, e.g. 'iOS 17.1'."),
    platform: z.enum(["iOS", "macOS", "iPadOS", "Android", "visionOS", "web"]).optional(),
    timezone: z.string().optional().describe("IANA timezone, e.g. 'Europe/Rome'."),
    user_agent: z.string().optional(),
    app_build: z.string().optional(),
    app_version: z.string().optional(),
    adapty_sdk_version: z.string().optional(),
    idfa: z.string().optional().describe("iOS Identifier for Advertisers."),
    idfv: z.string().optional().describe("iOS Identifier for Vendor."),
    advertising_id: z.string().optional().describe("Android advertising ID."),
    android_id: z.string().optional(),
    android_app_set_id: z.string().optional(),
  })
  .describe("Device/installation metadata.");

/** Shared attribute fields for both create and update. */
const profileAttributeShape = {
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  gender: z.enum(["f", "m", "o"]).optional().describe("'f', 'm', or 'o'."),
  email: z.string().email().optional(),
  phone_number: z.string().optional().describe("E.164 format, e.g. '+1234567890'."),
  birthday: z.string().optional().describe("Date of birth in 'YYYY-MM-DD' format."),
  ip_country: z.string().optional().describe("ISO 3166 country code of the user's IP."),
  ip_v4_address: z.string().optional(),
  store_country: z.string().optional().describe("Country of the user's app store."),
  store: z.enum(["app_store", "play_store", "stripe", "adapty", "paddle"]).optional(),
  store_account_token: z.string().optional(),
  att_status: z
    .number()
    .int()
    .min(0)
    .max(3)
    .optional()
    .describe("Apple ATT status: 0=not determined, 1=restricted, 2=denied, 3=authorized."),
  analytics_disabled: z.boolean().optional().describe("Opt the profile out of external analytics integrations."),
  custom_attributes: customAttributesField,
} as const;

type ProfileAttributeArgs = {
  [K in keyof typeof profileAttributeShape]?: z.infer<(typeof profileAttributeShape)[K]>;
};

function buildAttributeBody(args: ProfileAttributeArgs): Record<string, unknown> {
  return compact({
    first_name: args.first_name,
    last_name: args.last_name,
    gender: args.gender,
    email: args.email,
    phone_number: args.phone_number,
    birthday: args.birthday,
    ip_country: args.ip_country,
    ip_v4_address: args.ip_v4_address,
    store_country: args.store_country,
    store: args.store,
    store_account_token: args.store_account_token,
    att_status: args.att_status,
    analytics_disabled: args.analytics_disabled,
    custom_attributes: args.custom_attributes,
  });
}

export function registerProfileTools(server: McpServer): void {
  server.registerTool(
    "adapty_create_profile",
    {
      title: "Create Adapty Profile",
      description: `Create a new end-user profile in Adapty.

Identify the profile with either customer_user_id (your internal ID) or profile_id (for anonymous users) — at least one is required. 'installation_meta' (with device_id) is required.

Args:
  - customer_user_id / profile_id: profile identity (one required)
  - installation_meta: object with required device_id and optional device/locale/os/platform/...
  - Optional attributes: first_name, last_name, gender, email, phone_number, birthday, ip_country, store, custom_attributes, etc.
  - response_format: 'markdown' (default) or 'json'

Returns: the created Profile (profile_id, customer_user_id, access_levels, subscriptions, non_subscriptions, ...).`,
      inputSchema: {
        ...identityShape,
        ...profileAttributeShape,
        installation_meta: installationMetaSchema,
        response_format: responseFormatField,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (args) => {
      try {
        const body = {
          ...buildAttributeBody(args),
          installation_meta: args.installation_meta,
        };
        const data = await adaptyRequest<ProfileResponse>({
          method: "POST",
          path: PROFILE_PATH,
          identity: toIdentity(args),
          requireIdentity: true,
          body,
        });
        return profileResult(data, args.response_format);
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_get_profile",
    {
      title: "Get Adapty Profile",
      description: `Retrieve an existing Adapty profile, including access levels, subscriptions, non-subscriptions, total revenue and custom attributes.

Identify the profile with either customer_user_id or profile_id (one required).

Args:
  - customer_user_id / profile_id: profile identity (one required)
  - response_format: 'markdown' (default) or 'json'

Returns: the Profile object. Returns an error with status 404 if the profile does not exist.`,
      inputSchema: { ...identityShape, response_format: responseFormatField },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        const data = await adaptyRequest<ProfileResponse>({
          method: "GET",
          path: PROFILE_PATH,
          identity: toIdentity(args),
          requireIdentity: true,
        });
        return profileResult(data, args.response_format);
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_update_profile",
    {
      title: "Update Adapty Profile",
      description: `Update attributes of an existing Adapty profile (partial update). Only the fields you provide are changed.

Identify the profile with either customer_user_id or profile_id (one required).

Args:
  - customer_user_id / profile_id: profile identity (one required)
  - Any of: first_name, last_name, gender, email, phone_number, birthday, ip_country, store, custom_attributes, analytics_disabled, att_status, ...
  - installation_meta: optional device metadata
  - response_format: 'markdown' (default) or 'json'

Returns: the updated Profile object.`,
      inputSchema: {
        ...identityShape,
        ...profileAttributeShape,
        installation_meta: installationMetaSchema.optional(),
        response_format: responseFormatField,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        const body = compact({
          ...buildAttributeBody(args),
          installation_meta: args.installation_meta,
        });
        const data = await adaptyRequest<ProfileResponse>({
          method: "PATCH",
          path: PROFILE_PATH,
          identity: toIdentity(args),
          requireIdentity: true,
          body,
        });
        return profileResult(data, args.response_format);
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_delete_profile",
    {
      title: "Delete Adapty Profile",
      description: `Permanently delete an Adapty profile and its data. This is destructive and cannot be undone.

Identify the profile with either customer_user_id or profile_id (one required).

Args:
  - customer_user_id / profile_id: profile identity (one required)

Returns: a confirmation message on success (HTTP 204).`,
      inputSchema: { ...identityShape },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        await adaptyRequest<void>({
          method: "DELETE",
          path: PROFILE_PATH,
          identity: toIdentity(args),
          requireIdentity: true,
        });
        const who = args.customer_user_id ?? args.profile_id;
        return textResult(`Profile '${who}' was deleted successfully.`);
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
