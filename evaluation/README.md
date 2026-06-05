# Evaluations

These evaluations test whether an LLM can use `adapty-mcp-server` to answer realistic, read-only
questions about a real Adapty app.

## Why the answers are placeholders

Every meaningful question about Adapty data depends on **your account's live data** (your paywalls,
products, profiles, revenue). There is no shared public fixture to verify against, so the answers in
[`adapty_eval.xml`](./adapty_eval.xml) are **illustrative templates**. Before using them as a real
benchmark, point the server at your app (set `ADAPTY_SECRET_API_KEY`) and replace each `<answer>` with
the value you verify by hand.

## How to build a real evaluation

Follow the loop from the MCP evaluation guide:

1. **Explore (read-only).** Use `adapty_list_paywalls`, `adapty_get_paywall`, and
   `adapty_get_profile` (with a known `customer_user_id`) to discover stable facts.
2. **Write 10 questions** that each require one or more tool calls, have a single verifiable answer,
   and won't change over time (avoid "current" revenue or anything time-sensitive).
3. **Verify** each answer yourself via the tools, then record it in the XML.

Good question seeds for this API:

- How many paywalls are in the `live` state? (count from `adapty_list_paywalls`)
- For paywall named `X`, how many products does it contain, and what is the `product_set` of each?
- Does paywall `X` use the paywall builder?
- For profile `customer_user_id = X`, which `access_level_id`s are present?
- For profile `X`, what is the `store_product_id` of its active subscription?
- What is the locale of the first remote config on paywall `X`?

## Format

```xml
<evaluation>
  <qa_pair>
    <question>...</question>
    <answer>...</answer>
  </qa_pair>
</evaluation>
```

Answers should be a single token/string that can be checked by exact comparison.
