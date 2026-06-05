# adapty-mcp-server

A [Model Context Protocol](https://modelcontextprotocol.io) (MCP) server that exposes **all three
Adapty APIs** as tools an LLM agent can call:

- **[Server-side API v2](https://adapty.io/docs/api-adapty)** — profiles, purchases, access levels, paywalls, integrations.
- **[Web API](https://adapty.io/docs/api-web)** — web-app paywalls, view tracking, attribution.
- **[Analytics Export API](https://adapty.io/docs/api-export-analytics)** — revenue, MRR, cohorts, conversion, funnels, LTV, retention.

Built with the MCP TypeScript SDK, runs locally over **stdio**.

## Features

26 tools covering all three APIs:

| API | Domain | Tools |
| --- | --- | --- |
| Server-side | **Profiles** | `adapty_create_profile`, `adapty_get_profile`, `adapty_update_profile`, `adapty_delete_profile` |
| Server-side | **Purchases** | `adapty_set_transaction`, `adapty_grant_access_level`, `adapty_revoke_access_level` |
| Server-side | **Refund Saver** | `adapty_get_refund_saver_settings`, `adapty_set_refund_saver_settings` |
| Server-side | **Validation** | `adapty_validate_stripe_purchase`, `adapty_validate_paddle_purchase` |
| Server-side | **Integrations** | `adapty_get_integration_identifiers`, `adapty_set_integration_identifiers` |
| Server-side | **Paywalls** | `adapty_list_paywalls`, `adapty_get_paywall`, `adapty_update_paywall` |
| Web | **Web paywalls** | `adapty_web_get_paywall`, `adapty_web_record_paywall_view`, `adapty_web_add_attribution` |
| Analytics | **Metrics export** | `adapty_analytics_metrics`, `adapty_analytics_cohort`, `adapty_analytics_conversion`, `adapty_analytics_funnel`, `adapty_analytics_ltv`, `adapty_analytics_retention`, `adapty_analytics_placements` |

Server-side and Web tools accept `response_format: "markdown" | "json"` (default `markdown`) and return
`structuredContent`. Analytics tools accept `format: "json" | "csv"` (Adapty's native export formats).

### Which key does each API use?

| API | Base URL | Credential | Profile identity |
| --- | --- | --- | --- |
| Server-side v2 | `api.adapty.io` | **secret** key | request headers |
| Web API | `api.adapty.io` | **public** key | request body |
| Analytics Export | `api-admin.adapty.io` | **secret** key | n/a (account-level), max **2 req/s** |

## Requirements

- Node.js >= 18
- An Adapty **secret** API key (Adapty Dashboard → **App Settings** → **General** → **API keys**,
  a `secret_live_...` or `secret_test_...` value) — powers the server-side and analytics tools.
- An Adapty **public** API key (`public_live_...`) — only required if you use the 3 Web API tools.

## Install & build

```bash
cd adapty-mcp-server
npm install
npm run build
```

This produces `dist/index.js` (the executable entry point).

## Configuration

Environment variables:

| Variable | Required | Description |
| --- | --- | --- |
| `ADAPTY_SECRET_API_KEY` | yes | Your Adapty secret API key (server-side + analytics). (`ADAPTY_API_KEY` is also accepted.) |
| `ADAPTY_PUBLIC_API_KEY` | only for Web API tools | Your Adapty public API key (`public_live_...`). |
| `ADAPTY_API_BASE_URL` | no | Override server-side/web base URL (default `https://api.adapty.io`). |
| `ADAPTY_ADMIN_BASE_URL` | no | Override analytics base URL (default `https://api-admin.adapty.io`). |

Copy `.env.example` to `.env` for local reference. Quick sanity check:

```bash
node dist/index.js --help
node dist/index.js --version
```

## Use with Claude Code

```bash
claude mcp add adapty \
  --env ADAPTY_SECRET_API_KEY=secret_live_xxxxxxxx \
  --env ADAPTY_PUBLIC_API_KEY=public_live_xxxxxxxx \
  -- node /Users/dmytroperkov/Documents/adapty-mcp-server/dist/index.js
```

(The `ADAPTY_PUBLIC_API_KEY` line is only needed if you use the Web API tools.)

## Use with Claude Desktop

Add to `claude_desktop_config.json`
(`~/Library/Application Support/Claude/claude_desktop_config.json` on macOS):

```json
{
  "mcpServers": {
    "adapty": {
      "command": "node",
      "args": ["/Users/dmytroperkov/Documents/adapty-mcp-server/dist/index.js"],
      "env": {
        "ADAPTY_SECRET_API_KEY": "secret_live_xxxxxxxx",
        "ADAPTY_PUBLIC_API_KEY": "public_live_xxxxxxxx"
      }
    }
  }
}
```

Restart the client after editing the config.

## Tool reference

### Profile identity

Most tools target a single profile and accept **either** identifier (at least one is required):

- `customer_user_id` — your internal user ID (sent as the `adapty-customer-user-id` header).
- `profile_id` — the Adapty profile UUID (sent as the `adapty-profile-id` header), best for anonymous users.

### Notable tools

- **`adapty_set_transaction`** — records a purchase and grants the matching access level. Takes a
  `transaction` object with `purchase_type: "one_time_purchase"` or `"subscription"`. Subscriptions
  additionally require `originally_purchased_at`, `expires_at`, and `renew_status`.
- **`adapty_grant_access_level`** — grants an access level **without** a transaction (referral bonuses,
  promos). Not reflected in analytics; only sent to the webhook integration.
- **`adapty_update_paywall`** — **overwrites all** remote configs. To preserve existing ones, call
  `adapty_get_paywall` first, then send back the full, modified list.
- **`adapty_validate_stripe_purchase` / `adapty_validate_paddle_purchase`** — import purchase history
  from Stripe/Paddle by token; the profile is created if it doesn't exist. Requires the corresponding
  processor credentials configured in your Adapty app settings.
- **`adapty_web_get_paywall`** — returns a `variation_id`; pass it to `adapty_web_record_paywall_view`
  and when recording the resulting purchase so conversions are attributed to the right paywall.
- **`adapty_analytics_*`** — account-level analytics export. Each call accepts a `filters` object whose
  `date` (a `[start, end]` array) is required, plus `period_unit`, `segmentation`, and `format`
  (`json`/`csv`). Throttled client-side to respect Adapty's 2 req/s limit.

## Error handling

Non-2xx responses are surfaced as tool errors (`isError: true`) with Adapty's `error_code` / messages
and an actionable hint for common cases (401/403 → key, 404 → identifiers, 400 → validation, 429 → rate limit).

## Security

- The secret key is read only from the environment — never hard-code it or commit `.env`.
- `adapty_delete_profile` (destructive) and `adapty_revoke_access_level` / `adapty_update_paywall`
  (destructive updates) are annotated accordingly so clients can prompt before running them.

## Development

```bash
npm run dev     # tsx watch mode
npm run build   # type-check + emit dist/
npm start       # run the built server
```

Project layout:

```
src/
├── index.ts            # entry point: registers tools, connects stdio transport
├── constants.ts        # base URLs (api / api-admin), key env vars, timeouts, limits
├── types.ts            # Adapty data-model interfaces
├── services/client.ts  # multi-credential auth, base-URL/identity handling, error normalization
├── schemas/common.ts   # shared Zod fields (identity, response_format)
├── utils/              # formatting, object helpers, rate limiter
└── tools/              # one file per domain (profile, purchase, paywalls, web, analytics, ...)
```

## License

MIT
