# Keenable docs notes

Condensed from:
- Time Machine: https://docs.keenable.ai/api-reference/time-machine
- Monitors: https://docs.keenable.ai/products/monitors

This is a summary, not a verbatim copy. Check the original pages for full request/response schemas and code samples.

---

## Time Machine API (Early Access)

Searches and reads the web as Keenable captured it at a past moment (`as_of`). Results never include content captured after that time. Use cases: backtesting, historical research, training datasets without future information.

### Endpoints (all `POST`, JSON body)

| Endpoint | Purpose |
|---|---|
| `/v1/time-machine/search` | Search the web as of a given time |
| `/v1/time-machine/fetch` | Read up to 10 URLs as they were at that time |
| `/v1/time-machine/versions` | List capture times for one page in a range (then read one with fetch) |

The older `/v1/time_machine/*` paths are deprecated.

### Access and billing

- Auth: `X-API-Key` header.
- Feature must be enabled for your organization, otherwise `403`.
- Search: $4 / 1,000 searches. Fetch: $4 / 1,000 pages read. Versions: $0.
- Default rate limit: 20 requests/second.
- Responses include a `usage` object (per-item quantities, prices, total).

### Time format

RFC 3339 with a time zone offset. Times without an offset, date-only values and future times return `400`. Times are returned in UTC. If `as_of` is omitted, the latest copy is used.

### Search parameters

| Param | Notes |
|---|---|
| `query` | Required. URLs and date operators are rejected |
| `as_of` | Point in time |
| `include_domains` | One domain |
| `published_after`, `published_before` | Date filters |
| `max_results` | 1-50, default 10 |
| `snippet_max_length` | 180-10,000 |
| `session_id` | Optional |

### Fetch parameters

| Param | Notes |
|---|---|
| `urls` | Required. 1-10 unique http(s) URLs |
| `as_of` | Point in time |
| `content.max_chars` | Default 50,000 |
| `session_id` | Optional |

Each result has `status`: `ok`, `not_captured`, `no_content` or `failed`. Failures include an `error` object with `code`, `fix`, `retryable`.

### Versions parameters

`url` (required), `from`, `to`, `collapse` (`hour`, `day`, `week`, `month`, `year`, `none`), `limit` (1-1000), `cursor`. Response: `versions`, `has_more`, `next_cursor`.

### Errors

Body has `error`, `code`, `fix`.

| Status | Meaning |
|---|---|
| 400 | Invalid or missing parameters |
| 401 | Missing or invalid key |
| 402 | Insufficient credits |
| 403 | Feature not enabled, or private URL |
| 405 | Wrong HTTP method |
| 429 | Rate limited (honor `Retry-After`) |
| 5xx | Transient, retry with backoff |

---

## Monitors

Watches the web and reports only what is new.

- **Search monitors** (default): track a topic described in plain words; keep pages reporting something new.
- **Page monitors**: watch one public page (e.g. a pricing page) and report meaningful changes.

### Getting results

MCP agent tool, webhook events (fastest for apps), scheduled runs for digests, or polling the results endpoint.

### Setup

- API key required (no keyless tier).
- Create via CLI, SDKs (TypeScript, Python, Go, Rust), REST API or an MCP client.
- `Idempotency-Key` header makes retried creates safe.
- Only matches pages published after creation (no backfill).

### Webhooks

- Signed with the monitor's secret (Standard Webhooks scheme). Verify the raw body before parsing.
- Return any 2xx within 15 seconds. Failed deliveries retry with backoff for ~15 hours.
- Deduplicate by event `id`.

### Schedules

Cron (at most every 10 minutes), interval (10 minutes to 90 days), or one-time run.

### Structured output

`output_schema` (restricted JSON Schema subset) makes runs return structured data instead of plain text.

### Statuses

`active`, `paused`, `completed`, `disabled`. Keenable may disable a monitor after repeated failures, unreachable webhooks, or a zero-data-retention policy.

### Limits

- 100 active monitors per organization
- 120 API requests/minute (10 of them creates)
- 500 stored results/versions per monitor
