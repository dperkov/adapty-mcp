/**
 * Thin, shared HTTP client for the Adapty server-side API.
 *
 * Responsibilities:
 *  - Resolve & attach the secret API key (Authorization: Api-Key ...).
 *  - Attach profile-identification headers (adapty-customer-user-id / adapty-profile-id).
 *  - Normalise Adapty's various error envelopes into a single AdaptyError.
 */

import axios, { AxiosError, type AxiosRequestConfig, type Method } from "axios";
import { API_KEY_ENV_VARS, getApiBaseUrl, PUBLIC_API_KEY_ENV_VARS, REQUEST_TIMEOUT_MS } from "../constants.js";

/** Which Adapty credential a request authenticates with. */
export type AuthKind = "secret" | "public";

/** Identifies an Adapty profile. At least one of the two is required by most endpoints. */
export interface ProfileIdentity {
  customerUserId?: string;
  profileId?: string;
}

export interface AdaptyRequestOptions {
  method: Method;
  /** Path beginning with a slash, e.g. "/api/v2/server-side-api/profile/". */
  path: string;
  identity?: ProfileIdentity;
  /** When true, throws an actionable error if no identity was supplied. */
  requireIdentity?: boolean;
  body?: unknown;
  query?: Record<string, unknown>;
  /** Value for the optional adapty-platform header. */
  platform?: string;
  /** Override the Content-Type (e.g. Stripe uses application/vnd.api+json). */
  contentType?: string;
  /** Which credential to authenticate with. Defaults to "secret". */
  auth?: AuthKind;
  /** Override the base URL (e.g. the Analytics Export API uses api-admin.adapty.io). */
  baseUrl?: string;
  /** Override the Accept header (e.g. "text/csv" for analytics CSV exports). */
  accept?: string;
}

/** Normalised error raised for any non-2xx Adapty response or transport failure. */
export class AdaptyError extends Error {
  readonly status?: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(message: string, opts: { status?: number; code?: string; details?: unknown } = {}) {
    super(message);
    this.name = "AdaptyError";
    this.status = opts.status;
    this.code = opts.code;
    this.details = opts.details;
  }
}

function readEnv(names: readonly string[]): string | undefined {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return undefined;
}

/** Read the SECRET API key from the environment or throw a helpful error. */
export function getSecretApiKey(): string {
  const key = readEnv(API_KEY_ENV_VARS);
  if (key) return key;
  throw new AdaptyError(
    "Missing Adapty secret API key. Set the ADAPTY_SECRET_API_KEY environment variable. " +
      "Find it in the Adapty Dashboard -> App Settings -> General tab -> API keys (a 'secret_live_...' or 'secret_test_...' value).",
  );
}

/** Read the PUBLIC API key from the environment or throw a helpful error (web API only). */
export function getPublicApiKey(): string {
  const key = readEnv(PUBLIC_API_KEY_ENV_VARS);
  if (key) return key;
  throw new AdaptyError(
    "Missing Adapty public API key. The Web API tools require the ADAPTY_PUBLIC_API_KEY environment variable " +
      "(a 'public_live_...' value from Adapty Dashboard -> App Settings -> General tab -> API keys).",
  );
}

function getKeyForAuth(auth: AuthKind): string {
  return auth === "public" ? getPublicApiKey() : getSecretApiKey();
}

/** Build the identification headers, optionally enforcing that one is present. */
export function buildIdentityHeaders(identity: ProfileIdentity | undefined, require: boolean): Record<string, string> {
  const headers: Record<string, string> = {};
  const customerUserId = identity?.customerUserId?.trim();
  const profileId = identity?.profileId?.trim();
  if (customerUserId) headers["adapty-customer-user-id"] = customerUserId;
  if (profileId) headers["adapty-profile-id"] = profileId;
  if (require && !customerUserId && !profileId) {
    throw new AdaptyError(
      "You must identify the profile: provide either 'customer_user_id' (your internal user ID) or 'profile_id' (Adapty profile UUID).",
    );
  }
  return headers;
}

/** Turn an Adapty error response body + status into a normalised AdaptyError. */
function toAdaptyError(status: number, data: unknown): AdaptyError {
  const messages: string[] = [];
  let code: string | undefined;

  if (data && typeof data === "object") {
    const body = data as Record<string, unknown>;
    if (typeof body.error_code === "string") code = body.error_code;

    const errors = body.errors;
    if (Array.isArray(errors)) {
      for (const entry of errors) {
        if (typeof entry === "string") {
          messages.push(entry);
        } else if (entry && typeof entry === "object") {
          const e = entry as Record<string, unknown>;
          // Standard envelope: { source, errors: string[] }
          if (Array.isArray(e.errors)) {
            for (const m of e.errors) if (typeof m === "string") messages.push(m);
          }
          // Stripe JSON:API envelope: { detail, source: { pointer }, status }
          if (typeof e.detail === "string") messages.push(e.detail);
        }
      }
    } else if (typeof errors === "string") {
      messages.push(errors);
    }
  }

  const detail = messages.length > 0 ? messages.join("; ") : `HTTP ${status}`;
  const codeSuffix = code ? ` [${code}]` : "";
  return new AdaptyError(`Adapty API error ${status}${codeSuffix}: ${detail}`, {
    status,
    code,
    details: data,
  });
}

/**
 * Perform a request against the Adapty API and return the parsed JSON body.
 * Throws AdaptyError on any non-2xx status or transport failure.
 */
export async function adaptyRequest<T = unknown>(options: AdaptyRequestOptions): Promise<T> {
  const apiKey = getKeyForAuth(options.auth ?? "secret");

  const headers: Record<string, string> = {
    Authorization: `Api-Key ${apiKey}`,
    Accept: options.accept ?? "application/json",
    ...buildIdentityHeaders(options.identity, options.requireIdentity ?? false),
  };
  if (options.platform?.trim()) headers["adapty-platform"] = options.platform.trim();
  if (options.body !== undefined) headers["Content-Type"] = options.contentType ?? "application/json";

  const config: AxiosRequestConfig = {
    method: options.method,
    url: `${options.baseUrl ?? getApiBaseUrl()}${options.path}`,
    headers,
    timeout: REQUEST_TIMEOUT_MS,
    params: options.query,
    data: options.body,
    // We inspect every status ourselves so we can surface Adapty's error envelope.
    validateStatus: () => true,
  };

  let response;
  try {
    response = await axios(config);
  } catch (err) {
    const e = err as AxiosError;
    if (e.code === "ECONNABORTED") {
      throw new AdaptyError(`Request to Adapty timed out after ${REQUEST_TIMEOUT_MS}ms. Please try again.`);
    }
    throw new AdaptyError(`Network error contacting Adapty: ${e.message}`);
  }

  if (response.status >= 200 && response.status < 300) {
    return response.data as T;
  }
  throw toAdaptyError(response.status, response.data);
}
