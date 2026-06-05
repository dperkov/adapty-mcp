/**
 * Response formatting helpers shared by all tools.
 *
 * Every data-returning tool supports two output modes:
 *  - "markdown": a compact, human-readable summary (default).
 *  - "json": the raw Adapty response, pretty-printed.
 *
 * Successful data responses also attach `structuredContent` (the raw object) so
 * MCP clients that consume structured output get machine-readable data for free.
 */

import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { CHARACTER_LIMIT } from "../constants.js";
import { AdaptyError } from "../services/client.js";
import type { ResponseFormat } from "../schemas/common.js";
import type {
  IntegrationIdentifiers,
  Paywall,
  PaywallListResponse,
  Profile,
  ProfileResponse,
  RefundSaverSettingsResponse,
  WebPaywallResponse,
} from "../types.js";

/** Pretty-print a value as JSON. */
export function pretty(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

/** Truncate a long text response, appending an explanatory note. */
export function truncate(text: string): string {
  if (text.length <= CHARACTER_LIMIT) return text;
  return (
    text.slice(0, CHARACTER_LIMIT) +
    `\n\n[Response truncated at ${CHARACTER_LIMIT} characters. Use response_format='json' on a more specific query, or narrow your request.]`
  );
}

/** Build a successful tool result with optional structured content. */
export function dataResult(text: string, structured?: Record<string, unknown>): CallToolResult {
  const result: CallToolResult = { content: [{ type: "text", text: truncate(text) }] };
  if (structured !== undefined) result.structuredContent = structured;
  return result;
}

/** Build a plain text tool result (no structured content). */
export function textResult(text: string): CallToolResult {
  return { content: [{ type: "text", text: truncate(text) }] };
}

/** Build an error tool result from any thrown value. */
export function errorResult(error: unknown): CallToolResult {
  let text: string;
  if (error instanceof AdaptyError) {
    text = formatAdaptyError(error);
  } else if (error instanceof Error) {
    text = `Error: ${error.message}`;
  } else {
    text = `Error: ${String(error)}`;
  }
  return { isError: true, content: [{ type: "text", text }] };
}

/** Add an actionable hint to common Adapty error statuses. */
function formatAdaptyError(error: AdaptyError): string {
  const lines = [`Error: ${error.message}`];
  switch (error.status) {
    case 401:
    case 403:
      lines.push(
        "Hint: authentication failed. Check that ADAPTY_SECRET_API_KEY holds a valid SECRET key (secret_live_... / secret_test_...), not a public SDK key, and that it belongs to this app.",
      );
      break;
    case 404:
      lines.push("Hint: the profile or resource was not found. Verify the customer_user_id / profile_id / paywall_id.");
      break;
    case 400:
      lines.push("Hint: a field failed validation. Review the parameters against the tool description.");
      break;
    case 429:
      lines.push("Hint: rate limited by Adapty. Wait a moment before retrying.");
      break;
    default:
      break;
  }
  return lines.join("\n");
}

/** Render data either as raw JSON or via a markdown builder, based on the format. */
export function render(
  format: ResponseFormat,
  raw: unknown,
  markdownBuilder: () => string,
  structured?: Record<string, unknown>,
): CallToolResult {
  if (format === "json") {
    return dataResult(pretty(raw), structured);
  }
  return dataResult(markdownBuilder(), structured);
}

// ----------------------------------------------------------------------------
// Domain-specific markdown builders
// ----------------------------------------------------------------------------

function fmtExpiry(value: string | null | undefined): string {
  if (value === null || value === undefined) return "lifetime / no expiry";
  return value;
}

export function profileMarkdown(profile: Profile): string {
  const lines: string[] = ["# Adapty Profile", ""];
  lines.push(`- **Profile ID**: ${profile.profile_id ?? "(unknown)"}`);
  lines.push(`- **Customer User ID**: ${profile.customer_user_id ?? "(anonymous)"}`);
  if (profile.app_id) lines.push(`- **App ID**: ${profile.app_id}`);
  lines.push(`- **Total revenue (USD)**: ${profile.total_revenue_usd ?? 0}`);

  const attrs = profile.custom_attributes ?? [];
  if (attrs.length) {
    lines.push(`- **Custom attributes**: ${attrs.map((a) => `${a.key}=${a.value}`).join(", ")}`);
  }

  const levels = profile.access_levels ?? [];
  lines.push("", `## Access levels (${levels.length})`);
  if (!levels.length) {
    lines.push("_None — this user has no active or past access levels._");
  } else {
    for (const lvl of levels) {
      const flags: string[] = [];
      if (lvl.is_in_grace_period) flags.push("grace period");
      if (lvl.billing_issue_detected_at) flags.push("billing issue");
      if (lvl.renewal_cancelled_at) flags.push("renewal cancelled");
      const suffix = flags.length ? ` [${flags.join(", ")}]` : "";
      lines.push(
        `- **${lvl.access_level_id ?? "?"}** — store ${lvl.store ?? "?"}, product ${lvl.store_product_id ?? "?"}, expires ${fmtExpiry(lvl.expires_at)}${suffix}`,
      );
    }
  }

  const subs = profile.subscriptions ?? [];
  lines.push("", `## Subscriptions (${subs.length})`);
  if (!subs.length) {
    lines.push("_None._");
  } else {
    for (const s of subs) {
      lines.push(
        `- ${s.store ?? "?"} / ${s.store_product_id ?? "?"} — env ${s.environment ?? "?"}, expires ${fmtExpiry(s.expires_at)}`,
      );
    }
  }

  const nonSubs = profile.non_subscriptions ?? [];
  lines.push("", `## Non-subscriptions (${nonSubs.length})`);
  if (!nonSubs.length) {
    lines.push("_None._");
  } else {
    for (const n of nonSubs) {
      const refund = n.is_refund ? " [refunded]" : "";
      lines.push(`- ${n.store ?? "?"} / ${n.store_product_id ?? "?"} — purchased ${n.purchased_at ?? "?"}${refund}`);
    }
  }

  return lines.join("\n");
}

export function profileResult(resp: ProfileResponse, format: ResponseFormat): CallToolResult {
  return render(format, resp, () => profileMarkdown(resp.data), resp as unknown as Record<string, unknown>);
}

export function paywallMarkdown(paywall: Paywall): string {
  const lines: string[] = [`# Paywall: ${paywall.title ?? "(untitled)"}`, ""];
  lines.push(`- **Paywall ID**: ${paywall.paywall_id ?? "?"}`);
  lines.push(`- **State**: ${paywall.state ?? "?"}${paywall.is_deleted ? " (deleted)" : ""}`);
  lines.push(`- **Builder**: ${paywall.use_paywall_builder ? "yes" : paywall.use_paywall_builder_legacy ? "legacy" : "no"}`);
  if (paywall.web_purchase_url) lines.push(`- **Web purchase URL**: ${paywall.web_purchase_url}`);
  if (paywall.updated_at) lines.push(`- **Updated at**: ${paywall.updated_at}`);

  const products = paywall.products ?? [];
  lines.push("", `## Products (${products.length})`);
  for (const p of products) {
    const offer = p.offer ? ` — offer: ${p.offer.title ?? p.offer.product_offer_id}` : "";
    lines.push(`- ${p.title ?? "?"} (${p.product_set ?? "uncategorised"})${offer}`);
  }

  const configs = paywall.remote_configs ?? [];
  if (configs.length) {
    lines.push("", `## Remote configs (${configs.length})`);
    for (const c of configs) lines.push(`- **${c.locale}**: ${c.data}`);
  }

  return lines.join("\n");
}

export function paywallResult(paywall: Paywall, format: ResponseFormat): CallToolResult {
  return render(format, paywall, () => paywallMarkdown(paywall), paywall as unknown as Record<string, unknown>);
}

export function paywallListResult(resp: PaywallListResponse, format: ResponseFormat): CallToolResult {
  return render(
    format,
    resp,
    () => {
      const { data, meta } = resp;
      const p = meta?.pagination;
      const lines: string[] = ["# Paywalls", ""];
      if (p) lines.push(`Showing page ${p.page} of ${p.pages} (${p.count} total).`, "");
      for (const pw of data ?? []) {
        const builder = pw.use_paywall_builder ? "builder" : pw.use_paywall_builder_legacy ? "legacy-builder" : "no-builder";
        lines.push(`- **${pw.title ?? "(untitled)"}** \`${pw.paywall_id}\` — ${pw.state ?? "?"}, ${builder}, ${(pw.products ?? []).length} product(s)`);
      }
      if (p && p.page < p.pages) lines.push("", `_More paywalls available. Request page ${p.page + 1}._`);
      return lines.join("\n");
    },
    resp as unknown as Record<string, unknown>,
  );
}

export function integrationIdentifiersResult(data: IntegrationIdentifiers, format: ResponseFormat): CallToolResult {
  return render(
    format,
    data,
    () => {
      const entries = Object.entries(data ?? {}).filter(([, v]) => v !== null && v !== undefined);
      const lines: string[] = ["# Integration identifiers", ""];
      if (!entries.length) {
        lines.push("_No integration identifiers are set for this profile._");
      } else {
        for (const [k, v] of entries) lines.push(`- **${k}**: ${v}`);
      }
      return lines.join("\n");
    },
    data as Record<string, unknown>,
  );
}

export function webPaywallResult(resp: WebPaywallResponse, format: ResponseFormat): CallToolResult {
  return render(
    format,
    resp,
    () => {
      const lines: string[] = [`# Web paywall: ${resp.paywall_name ?? "(untitled)"}`, ""];
      lines.push(`- **Placement**: ${resp.placement_id ?? "?"}`);
      lines.push(`- **Variation ID**: ${resp.variation_id ?? "?"}  _(use this for record-view / transactions)_`);
      lines.push(`- **Paywall ID**: ${resp.paywall_id ?? "?"}`);
      if (resp.ab_test_name) lines.push(`- **A/B test**: ${resp.ab_test_name}`);
      const products = resp.products ?? [];
      lines.push("", `## Products (${products.length})`);
      for (const p of products) {
        const elig: string[] = [];
        if (p.introductory_offer_eligibility) elig.push("intro-eligible");
        if (p.promotional_offer_eligibility) elig.push("promo-eligible");
        const suffix = elig.length ? ` [${elig.join(", ")}]` : "";
        lines.push(`- ${p.title ?? "?"} (\`${p.vendor_product_id ?? "?"}\`)${suffix}`);
      }
      if (resp.remote_config) lines.push("", `## Remote config (${resp.remote_config.lang ?? "?"})`, resp.remote_config.data ?? "");
      return lines.join("\n");
    },
    resp as unknown as Record<string, unknown>,
  );
}

/** Render an analytics export response: pretty JSON (+ structured) or a fenced CSV block. */
export function analyticsResult(raw: unknown, asCsv: boolean): CallToolResult {
  if (asCsv) {
    const csv = typeof raw === "string" ? raw : pretty(raw);
    return textResult("```csv\n" + csv + "\n```");
  }
  const structured = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : undefined;
  return dataResult(pretty(raw), structured);
}

export function refundSaverResult(resp: RefundSaverSettingsResponse, format: ResponseFormat): CallToolResult {
  return render(
    format,
    resp,
    () => {
      const lines: string[] = ["# Refund Saver settings", ""];
      if (resp.profile_id) lines.push(`- **Profile ID**: ${resp.profile_id}`);
      lines.push(`- **Custom preference**: ${resp.settings?.custom_preference ?? "(not set)"}`);
      lines.push(`- **Data-sharing consent**: ${resp.settings?.consent ?? "(not set)"}`);
      return lines.join("\n");
    },
    resp as unknown as Record<string, unknown>,
  );
}
