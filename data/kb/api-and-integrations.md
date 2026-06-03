# API keys and integrations

**Article ID:** KB-006
**Category:** Developer

## Creating an API key
1. Go to **Settings → Developer → API keys**.
2. Click **Create key**, name it, and choose a scope (read-only or read-write).
3. Copy the key immediately — it's shown **only once**. Store it in a secret manager.

## Rate limits
The default limit is **600 requests/minute** per key. Exceeding it returns HTTP `429` with a
`Retry-After` header. Contact support to raise limits for production workloads.

## Rotating and revoking keys
- Rotate keys at least every 90 days. Create the new key, deploy it, then revoke the old one.
- Revoking a key is immediate and cannot be undone. Revoked keys return HTTP `401`.

## Webhooks
Configure webhooks under **Settings → Developer → Webhooks**. We sign every payload with an
`X-Signature` header (HMAC-SHA256 of the body using your signing secret) — verify it before
trusting a payload. Failed deliveries are retried with exponential backoff for up to 24 hours.

## Common errors
- **401 Unauthorized:** missing/invalid/revoked key.
- **403 Forbidden:** key scope too narrow for the endpoint.
- **429 Too Many Requests:** back off per `Retry-After`.
