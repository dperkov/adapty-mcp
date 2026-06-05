/**
 * Analytics Export API tools. These authenticate with the SECRET key but use a
 * DIFFERENT base URL (https://api-admin.adapty.io) and are rate limited to
 * 2 requests/second (handled by a client-side throttle).
 *
 * Endpoints:
 *   POST /api/v1/client-api/metrics/analytics/
 *   POST /api/v1/client-api/metrics/cohort/
 *   POST /api/v1/client-api/metrics/conversion/
 *   POST /api/v1/client-api/metrics/funnel/
 *   POST /api/v1/client-api/metrics/ltv/
 *   POST /api/v1/client-api/metrics/retention/
 *   POST /api/v1/client-api/exports/placements/
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { adaptyRequest } from "../services/client.js";
import { ANALYTICS_MIN_INTERVAL_MS, getAdminBaseUrl } from "../constants.js";
import { analyticsResult, errorResult } from "../utils/format.js";
import { compact } from "../utils/object.js";
import { throttle } from "../utils/rateLimit.js";

const periodUnit = z
  .enum(["day", "week", "month", "quarter", "year"])
  .describe("Time interval for aggregating data.");

const formatField = z
  .enum(["json", "csv"])
  .default("json")
  .describe("Export format: 'json' (default, returns structured data) or 'csv' (returns a CSV string).");

const stringArray = (desc: string) => z.array(z.string()).optional().describe(desc);

/** Shared metrics filters object. `date` (a [start, end] array) is required. */
const metricsFiltersSchema = z
  .object({
    date: z.array(z.string()).min(1).describe("Date range as a [start, end] array, e.g. ['2024-01-01','2024-12-31']."),
    compare_date: stringArray("Comparison date range as a [start, end] array."),
    store: stringArray("Filter by store, e.g. ['app_store']."),
    country: stringArray("Filter by 2-letter country code, e.g. ['us']."),
    store_product_id: stringArray("Filter by store product IDs."),
    duration: stringArray("Filter by subscription duration."),
    attribution_source: stringArray("Filter by attribution source integration."),
    attribution_status: stringArray("Filter by attribution status (organic / non_organic)."),
    attribution_channel: stringArray("Filter by marketing channel."),
    attribution_campaign: stringArray("Filter by marketing campaign."),
    attribution_adgroup: stringArray("Filter by ad group."),
    attribution_adset: stringArray("Filter by ad set."),
    attribution_creative: stringArray("Filter by creative."),
    offer_category: stringArray("Filter by offer category."),
    offer_type: stringArray("Filter by offer type."),
    offer_id: stringArray("Filter by specific offer IDs."),
  })
  .describe("Filters for the query. Only 'date' is required.");

async function runAnalytics(path: string, body: Record<string, unknown>, format: "json" | "csv") {
  await throttle(ANALYTICS_MIN_INTERVAL_MS);
  const data = await adaptyRequest({
    method: "POST",
    path,
    baseUrl: getAdminBaseUrl(),
    auth: "secret",
    accept: format === "csv" ? "text/csv" : "application/json",
    body,
  });
  return analyticsResult(data, format === "csv");
}

export function registerAnalyticsTools(server: McpServer): void {
  server.registerTool(
    "adapty_analytics_metrics",
    {
      title: "Adapty Analytics: Metrics",
      description: `(Analytics Export API) Retrieve a single analytics chart's data (revenue, MRR, ARR, subscriptions, trials, installs, refunds, etc.) over a date range.

Args:
  - chart_id: which chart (one only), e.g. 'revenue', 'mrr', 'arr', 'subscriptions_active', 'trials_new', 'installs'
  - filters: object; 'date' [start,end] required; optional country/store/attribution_* filters
  - period_unit (optional): day | week | month (default) | quarter | year
  - date_type (optional): 'purchase_date' (default) | 'profile_install_date'
  - segmentation (optional): field to segment by, e.g. 'country', 'attribution_campaign'
  - format: 'json' (default) | 'csv'

Returns: per-metric data objects (value, time series, unit, description).`,
      inputSchema: {
        chart_id: z.enum([
          "revenue",
          "mrr",
          "arr",
          "arppu",
          "subscriptions_active",
          "subscriptions_new",
          "subscriptions_renewal_cancelled",
          "subscriptions_expired",
          "trials_active",
          "trials_new",
          "trials_renewal_cancelled",
          "trials_expired",
          "grace_period",
          "billing_issue",
          "refund_events",
          "refund_money",
          "non_subscriptions",
          "arpu",
          "installs",
        ]),
        filters: metricsFiltersSchema,
        period_unit: periodUnit.optional(),
        date_type: z.enum(["purchase_date", "profile_install_date"]).optional(),
        segmentation: z.string().optional(),
        format: formatField,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        return await runAnalytics(
          "/api/v1/client-api/metrics/analytics/",
          compact({
            chart_id: args.chart_id,
            filters: args.filters,
            period_unit: args.period_unit,
            date_type: args.date_type,
            segmentation: args.segmentation,
            format: args.format,
          }),
          args.format,
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_analytics_cohort",
    {
      title: "Adapty Analytics: Cohorts",
      description: `(Analytics Export API) Retrieve cohort analysis data — track groups of users over time (revenue, ARPPU, subscribers, etc.).

Args:
  - filters: object; 'date' [start,end] required
  - period_unit (optional): day | week | month (default) | quarter | year
  - period_type (optional): 'renewals' (default) | 'days'
  - value_type (optional): 'absolute' (default) | 'relative'
  - value_field (optional): revenue (default) | arppu | arpu | arpas | subscribers | subscriptions
  - accounting_type (optional): revenue (default) | proceeds | net_revenue
  - renewal_days (optional): integer array (when period_type='days')
  - prediction_months (optional): 3 | 6 | 9 | 12 (default) | 18 | 24
  - format: 'json' (default) | 'csv'`,
      inputSchema: {
        filters: metricsFiltersSchema,
        period_unit: periodUnit.optional(),
        period_type: z.enum(["renewals", "days"]).optional(),
        value_type: z.enum(["absolute", "relative"]).optional(),
        value_field: z.enum(["revenue", "arppu", "arpu", "arpas", "subscribers", "subscriptions"]).optional(),
        accounting_type: z.enum(["revenue", "proceeds", "net_revenue"]).optional(),
        renewal_days: z.array(z.number().int()).optional(),
        prediction_months: z
          .union([z.literal(3), z.literal(6), z.literal(9), z.literal(12), z.literal(18), z.literal(24)])
          .optional(),
        format: formatField,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        return await runAnalytics(
          "/api/v1/client-api/metrics/cohort/",
          compact({
            filters: args.filters,
            period_unit: args.period_unit,
            period_type: args.period_type,
            value_type: args.value_type,
            value_field: args.value_field,
            accounting_type: args.accounting_type,
            renewal_days: args.renewal_days,
            prediction_months: args.prediction_months,
            format: args.format,
          }),
          args.format,
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_analytics_conversion",
    {
      title: "Adapty Analytics: Conversion",
      description: `(Analytics Export API) Retrieve conversion data between subscription states over time.

Args:
  - filters: object; 'date' [start,end] required
  - from_period: starting state (string/number or null), e.g. 1 or 'paid'
  - to_period: target state (string/number), e.g. '6+'
  - period_unit (optional): day | week | month (default) | quarter | year
  - date_type (optional): 'purchase_date' (default) | 'profile_install_date'
  - segmentation (optional): field to segment by
  - format: 'json' (default) | 'csv'`,
      inputSchema: {
        filters: metricsFiltersSchema,
        from_period: z.union([z.string(), z.number(), z.null()]).describe("Starting subscription state, or null."),
        to_period: z.union([z.string(), z.number()]).describe("Target subscription state, e.g. '6+'."),
        period_unit: periodUnit.optional(),
        date_type: z.enum(["purchase_date", "profile_install_date"]).optional(),
        segmentation: z.string().optional(),
        format: formatField,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        return await runAnalytics(
          "/api/v1/client-api/metrics/conversion/",
          compact({
            filters: args.filters,
            from_period: args.from_period,
            to_period: args.to_period,
            period_unit: args.period_unit,
            date_type: args.date_type,
            segmentation: args.segmentation,
            format: args.format,
          }),
          args.format,
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_analytics_funnel",
    {
      title: "Adapty Analytics: Funnel",
      description: `(Analytics Export API) Retrieve funnel data tracking user progression through conversion stages (install -> paywall -> trial -> paid ...).

Args:
  - filters: object; 'date' [start,end] required
  - period_unit (optional): day | week | month | quarter | year
  - show_value_as (optional): 'absolute' | 'relative' | 'both'
  - segmentation (optional): field to segment by
  - format: 'json' (default) | 'csv'`,
      inputSchema: {
        filters: metricsFiltersSchema,
        period_unit: periodUnit.optional(),
        show_value_as: z.enum(["absolute", "relative", "both"]).optional(),
        segmentation: z.string().optional(),
        format: formatField,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        return await runAnalytics(
          "/api/v1/client-api/metrics/funnel/",
          compact({
            filters: args.filters,
            period_unit: args.period_unit,
            show_value_as: args.show_value_as,
            segmentation: args.segmentation,
            format: args.format,
          }),
          args.format,
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_analytics_ltv",
    {
      title: "Adapty Analytics: LTV",
      description: `(Analytics Export API) Retrieve Lifetime Value (LTV) data (revenue / proceeds / net revenue per cohort).

Args:
  - filters: object; 'date' [start,end] required
  - period_unit (optional): day | week | month | quarter | year
  - period_type (optional): 'renewals' | 'days'
  - segmentation (optional): field to segment by, e.g. 'store_product_id'
  - format: 'json' (default) | 'csv'`,
      inputSchema: {
        filters: metricsFiltersSchema,
        period_unit: periodUnit.optional(),
        period_type: z.enum(["renewals", "days"]).optional(),
        segmentation: z.string().optional(),
        format: formatField,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        return await runAnalytics(
          "/api/v1/client-api/metrics/ltv/",
          compact({
            filters: args.filters,
            period_unit: args.period_unit,
            period_type: args.period_type,
            segmentation: args.segmentation,
            format: args.format,
          }),
          args.format,
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_analytics_retention",
    {
      title: "Adapty Analytics: Retention",
      description: `(Analytics Export API) Retrieve retention data showing how well a product keeps users engaged over time.

Args:
  - filters: object; 'date' [start,end] required
  - period_unit (optional): day | week | month | quarter | year
  - segmentation (optional): field to segment by
  - use_trial (optional): boolean (default false)
  - format: 'json' (default) | 'csv'`,
      inputSchema: {
        filters: metricsFiltersSchema,
        period_unit: periodUnit.optional(),
        segmentation: z.string().optional(),
        use_trial: z.boolean().optional(),
        format: formatField,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        return await runAnalytics(
          "/api/v1/client-api/metrics/retention/",
          compact({
            filters: args.filters,
            period_unit: args.period_unit,
            segmentation: args.segmentation,
            use_trial: args.use_trial,
            format: args.format,
          }),
          args.format,
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "adapty_analytics_placements",
    {
      title: "Adapty Analytics: Placements",
      description: `(Analytics Export API) List placement configuration — paywalls/onboardings with their segments, audiences and A/B tests — so you can verify setup at a glance.

Args:
  - placement_type: 'paywall' or 'onboarding'
  - format: 'json' (default) | 'csv'

Returns: an array of placements with developer_id, placement_name, audience/segment, ab_test_name, and paywall_name / onboarding_name.`,
      inputSchema: {
        placement_type: z.enum(["paywall", "onboarding"]).describe("Which placements to list."),
        format: formatField,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        return await runAnalytics(
          "/api/v1/client-api/exports/placements/",
          { filters: { placement_type: args.placement_type } },
          args.format,
        );
      } catch (error) {
        return errorResult(error);
      }
    },
  );
}
