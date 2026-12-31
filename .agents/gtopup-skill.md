---
name: gtopup-api
description: Integrate the GTOPUP external top-up API for automatic game top-ups, package discovery, balance checks, and order-status polling. Use when building or debugging a backend integration with api.gtopup.co.
---

# GTOPUP External Top-up API Skill

## Purpose

Use this skill when integrating the GTOPUP external API into an application. The API lets an authenticated client:

- Read the account balance and top-up availability.
- List currently available packages and their point costs.
- Create an automatic top-up order.
- Check the status of an existing order.

The API documentation screenshots supplied for this skill show the endpoints and examples below. Follow the live account's API documentation for any changes.

## Base URL

```text
https://api.gtopup.co
```

All endpoints in this skill are under:

```text
/api/v1/external
```

## Authentication and secrets

Every request must include the API key in the `x-api-key` header.

```http
x-api-key: YOUR_API_KEY
```

For JSON requests, also send:

```http
Content-Type: application/json
```

Security requirements:

- Never hardcode the API key in frontend code, a Telegram Mini App, a mobile app, or a public repository.
- Store it in a server-side environment variable, for example `GTOPUP_API_KEY`.
- Make API calls from a trusted backend route/server action.
- Never log, return, or expose the API key to the client.
- The screenshots state that previously issued keys were revoked after a key change. If authentication returns `401`, verify that the current key is being used and that the header name is exactly `x-api-key`.
- Do not use or reproduce a key visible in a screenshot. Use the key configured by the account owner.

## Endpoints

### 1. Get available packages

```http
GET /api/v1/external/packages
```

Full URL:

```text
https://api.gtopup.co/api/v1/external/packages
```

Returns the currently available top-up packages and their point costs.

Example response shown in the documentation:

```json
{
  "success": true,
  "packages": [
    {
      "id": 16,
      "name": "EXP: 110 Diamonds",
      "price": 9.3
    },
    {
      "id": 17,
      "name": "EXP: 231 Diamonds",
      "price": 18.6
    }
  ]
}
```

Important:

- Use the package `id` as `packageName` when creating an order, despite the parameter being named `packageName`.
- Package IDs can change. The screenshots explicitly warn that package IDs changed, so fetch this endpoint and use the current IDs instead of relying on old examples.
- The screenshot's current package table lists:
  - `16` — `EXP: 110 Diamonds` — `9.40` points
  - `17` — `EXP: 231 Diamonds` — `18.80` points
  - `18` — `EXP: 583 Diamonds` — `47.00` points
  - `19` — `EXP: 1188 Diamonds` — `94.00` points
  - `20` — `EXP: 2420 Diamonds` — `188.00` points
- Treat the live `/packages` response as authoritative if its values differ from this screenshot.
- The `RZR`, `S2G`, and `EXP` prefixes identify the server the package is sent to. The documentation says these prefixes are panel labels and are not returned as part of the package names by the endpoint.

### 2. Check balance and availability

```http
GET /api/v1/external/balance
```

Full URL:

```text
https://api.gtopup.co/api/v1/external/balance
```

Example successful response:

```json
{
  "success": true,
  "balance": 1478.8,
  "topupEnabled": true,
  "S2G": true,
  "RZR": true,
  "EXP": true,
  "disabledReason": null
}
```

The documentation also shows that:

- `topupEnabled` can remain `true` while an individual server is unavailable.
- A server flag such as `S2G`, `RZR`, or `EXP` can be `false` while other servers remain available.
- If all top-ups are disabled, `topupEnabled` is `false` and `disabledReason` explains why. One example is `"maintenance in progress (409 Bad Request)"`.

Before creating an order:

1. Fetch the balance/availability response.
2. Confirm `topupEnabled === true`.
3. Determine the package's server prefix and check the matching server flag (`S2G`, `RZR`, or `EXP`) when applicable.
4. If the relevant server is unavailable, do not submit the order; show a clear temporary-unavailability message.
5. Do not treat a positive balance alone as proof that top-ups are enabled.

### 3. Create a top-up order

```http
POST /api/v1/external/topup
```

Full URL:

```text
https://api.gtopup.co/api/v1/external/topup
```

Required JSON body:

```json
{
  "playerId": "PLAYER_ID_HERE",
  "packageName": 16
}
```

Parameters:

- `playerId` — string; the game/player ID to receive the top-up.
- `packageName` — integer; the current package ID returned by `/packages`.

Example JavaScript request:

```js
const response = await fetch(
  "https://api.gtopup.co/api/v1/external/topup",
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": process.env.GTOPUP_API_KEY
    },
    body: JSON.stringify({
      playerId: "PLAYER_ID_HERE",
      packageName: 16
    })
  }
);

const data = await response.json();

if (!response.ok || data.success !== true) {
  throw new Error(data.message || `GTOPUP request failed (${response.status})`);
}

console.log(data);
```

Example success response from the documentation:

```json
{
  "success": true,
  "message": "Topup order created. Processing...",
  "orderId": "681c8c388fd1b55128b1016a",
  "playerId": "freefire player id here",
  "packageName": "1",
  "points": 9.4,
  "status": "pending",
  "remainingPoints": 90.9
}
```

The example response uses an older package ID. Do not copy that ID blindly; use a current ID from `/packages`.

A successful order-creation response means the order was created, not that the top-up has been delivered. Persist the returned `orderId` and initially treat the order as `pending`.

### 4. Check an order

```http
GET /api/v1/external/check-order/:orderId
```

Full URL pattern:

```text
https://api.gtopup.co/api/v1/external/check-order/ORDER_ID_HERE
```

Example JavaScript request:

```js
const response = await fetch(
  `https://api.gtopup.co/api/v1/external/check-order/${encodeURIComponent(orderId)}`,
  {
    method: "GET",
    headers: {
      "x-api-key": process.env.GTOPUP_API_KEY
    }
  }
);

const data = await response.json();

if (!response.ok || data.success !== true) {
  throw new Error(data.message || `GTOPUP status check failed (${response.status})`);
}

console.log(data.order);
```

Example response:

```json
{
  "success": true,
  "order": {
    "id": "681c8c388fd1b55128b1016a",
    "playerId": "freefire player id here",
    "packageName": "1",
    "points": 9.4,
    "status": "completed",
    "source": "api",
    "createdAt": "2024-12-18T10:30:00.000Z",
    "completedAt": "2024-12-18T10:35:00.000Z",
    "failReason": null
  }
}
```

The response example is illustrative. Use the actual `orderId` returned by the create-order call.

## Order lifecycle

The documentation defines these statuses:

| Status | Meaning | Application behavior |
|---|---|---|
| `pending` | Order created and processing automatically. | Keep the order pending and poll its status. |
| `completed` | Top-up processed and diamonds delivered. | Mark the order completed. |
| `failed` | Top-up failed; points are returned to the API balance automatically. | Mark the order failed and show the failure reason if available. |

Polling guidance:

- Poll `GET /check-order/:orderId` after order creation until the status becomes `completed` or `failed`.
- Use a reasonable interval and a maximum polling window; do not poll continuously or aggressively.
- Keep the order pending if a status check fails temporarily. Do not mark it failed just because the status endpoint is temporarily unreachable.
- Store `failReason` when present.
- Do not issue a second top-up merely because the first request timed out. First reconcile the original order if an `orderId` was received or can otherwise be recovered, to avoid duplicate fulfillment.

## Error responses shown in the documentation

| HTTP status | Meaning / message | Handling |
|---|---|---|
| `400` | Missing required fields, invalid package, or insufficient points. | Validate input and package ID; show a useful error. |
| `401` | `"API key is required"` / unauthorized. | Check server-side key configuration and `x-api-key` header. |
| `404` | `"No orders found"`. | Confirm the order ID and account. |
| `409` | Package out of stock, or top-ups unavailable/disabled. | Do not retry rapidly; report temporary unavailability. |

Other documented examples:

Insufficient points:

```json
{
  "success": false,
  "message": "Insufficient points",
  "required": 9.4,
  "available": 5.0
}
```

Package out of stock:

```json
{
  "success": false,
  "message": "This package is out of stock right now"
}
```

Missing fields:

```json
{
  "success": false,
  "message": "playerId and packageName are required"
}
```

Invalid package:

```json
{
  "success": false,
  "message": "Invalid package name"
}
```

No matching order:

```json
{
  "success": false,
  "message": "No orders found"
}
```

Authentication failure:

```json
{
  "success": false,
  "message": "API key is required"
}
```

The documentation screenshot also shows a `409` insufficient-points example in one section, while another section labels insufficient points as `400`. Handle errors using both the HTTP status and the response `message`; do not rely on status code alone.

## Recommended backend integration flow

1. Read the API key from a server-only environment variable.
2. Fetch `/packages` and store or cache the current package catalogue for a short period.
3. Fetch `/balance` before accepting an order and verify the overall and relevant server availability.
4. Validate the player ID and selected package on the backend.
5. Create a local order with an internal ID and a state such as `creating`.
6. Call `POST /topup` from the backend.
7. If the API confirms creation, save the returned `orderId`, points, package ID, player ID, and `pending` status.
8. Poll `/check-order/:orderId` from a backend worker or controlled server process.
9. Update the local order to `completed` or `failed` based on the provider response.
10. If failed, record `failReason`. The provider documentation says points are returned automatically after a failed order.
11. Make order creation idempotent in your own application so repeated button presses or client retries cannot create duplicate purchases.

## Suggested environment variable

```env
GTOPUP_API_KEY=replace_with_your_current_api_key
```

Never prefix this variable with `NEXT_PUBLIC_` in Next.js.

## Suggested TypeScript types

```ts
export type GTopupPackage = {
  id: number;
  name: string;
  price: number;
};

export type GTopupPackagesResponse = {
  success: boolean;
  packages?: GTopupPackage[];
  message?: string;
};

export type GTopupBalanceResponse = {
  success: boolean;
  balance?: number;
  topupEnabled?: boolean;
  S2G?: boolean;
  RZR?: boolean;
  EXP?: boolean;
  disabledReason?: string | null;
  message?: string;
};

export type GTopupOrderStatus = "pending" | "completed" | "failed";

export type GTopupCreateOrderResponse = {
  success: boolean;
  message?: string;
  orderId?: string;
  playerId?: string;
  packageName?: string;
  points?: number;
  status?: GTopupOrderStatus;
  remainingPoints?: number;
};

export type GTopupOrder = {
  id: string;
  playerId: string;
  packageName: string;
  points: number;
  status: GTopupOrderStatus;
  source: string;
  createdAt: string;
  completedAt: string | null;
  failReason: string | null;
};

export type GTopupCheckOrderResponse = {
  success: boolean;
  order?: GTopupOrder;
  message?: string;
};
```

## Implementation rules for an AI coding agent

When implementing this API in an existing project:

- Inspect the project's framework, existing API routes, database schema, authentication, and order/payment flow before editing files.
- Keep all GTOPUP calls on the server.
- Reuse the project's existing HTTP client, validation library, logging conventions, and database patterns where practical.
- Do not invent endpoints, request fields, response fields, package IDs, or provider capabilities not shown in this skill.
- Do not assume that `packageName` is a textual package name; the documented request requires an integer package ID.
- Refresh package IDs from `/packages`; do not hardcode the old ID `1` from the example.
- Treat order creation and order completion as separate events.
- Do not tell a customer that diamonds were delivered until the provider returns `completed`.
- Preserve provider response details safely for troubleshooting, but redact credentials and sensitive user data from logs.
- Add timeouts, bounded retries for safe read requests, and graceful handling for network failures.
- Avoid automatically retrying a `POST /topup` after an ambiguous timeout because it may create a duplicate order.
- Add tests for successful creation, pending-to-completed transition, failed orders, insufficient points, unavailable server, invalid package, missing API key, and temporary network errors.

## Documentation limits

This skill is based on the supplied GTOPUP API screenshots. They do not establish:

- A player-ID validation endpoint.
- A webhook or callback endpoint.
- Refund endpoints beyond the documented automatic return of points after a failed order.
- Rate limits, exact timeout limits, or guaranteed polling intervals.
- Any API endpoint or field not listed above.

Do not invent these capabilities. Confirm them with the provider before relying on them.
