/**
 * Shared constants for the Adapty MCP server.
 */

export const SERVER_NAME = "adapty-mcp-server";
export const SERVER_VERSION = "1.0.0";

/** Default Adapty production base URL (server-side + web API). Overridable via ADAPTY_API_BASE_URL. */
export const DEFAULT_API_BASE_URL = "https://api.adapty.io";

/** Default base URL for the Analytics Export API. Overridable via ADAPTY_ADMIN_BASE_URL. */
export const DEFAULT_ADMIN_BASE_URL = "https://api-admin.adapty.io";

/** Resolve the server-side / web API base URL from the environment, trimming any trailing slash. */
export function getApiBaseUrl(): string {
  const raw = process.env.ADAPTY_API_BASE_URL?.trim();
  return (raw && raw.length > 0 ? raw : DEFAULT_API_BASE_URL).replace(/\/+$/, "");
}

/** Resolve the Analytics Export API base URL from the environment, trimming any trailing slash. */
export function getAdminBaseUrl(): string {
  const raw = process.env.ADAPTY_ADMIN_BASE_URL?.trim();
  return (raw && raw.length > 0 ? raw : DEFAULT_ADMIN_BASE_URL).replace(/\/+$/, "");
}

/** Request timeout in milliseconds for all Adapty API calls. */
export const REQUEST_TIMEOUT_MS = 30000;

/**
 * Maximum size (in characters) of a single tool text response. Larger responses
 * are truncated with an explanatory message to avoid overwhelming the model.
 */
export const CHARACTER_LIMIT = 25000;

/** Environment variable names that may hold the Adapty SECRET API key (server-side + analytics). */
export const API_KEY_ENV_VARS = ["ADAPTY_SECRET_API_KEY", "ADAPTY_API_KEY"] as const;

/** Environment variable names that may hold the Adapty PUBLIC API key (web API only). */
export const PUBLIC_API_KEY_ENV_VARS = ["ADAPTY_PUBLIC_API_KEY"] as const;

/** Minimum spacing between Analytics Export API calls (rate limit: 2 req/s). */
export const ANALYTICS_MIN_INTERVAL_MS = 550;
