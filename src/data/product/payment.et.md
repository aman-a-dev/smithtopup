Payo API — LLM Quick Reference

Base URL: https://checkout.payment.et/api/v1
Auth header: x-api-key: YOUR_API_KEY
Transport: HTTPS + JSON
SDK: none
Signature header: x-pygate-signature: sha256=HMAC_SHA256(rawBody, apiKey)
Callback URL (example project): https://smithshop.vercel.app/payment

Flow

1. POST /orders from backend.
2. Redirect customer to returned paymentUrl.
3. Payo OCR-verifies payment and POSTs to callback.
4. Verify signature; fulfil only when status === "APPROVED".

Create Order

```http
POST https://checkout.payment.et/api/v1/orders
x-api-key: YOUR_API_KEY
Content-Type: application/json
```

```json
{
  "amount": 250.00,
  "description": "Order #1042",
  "expiresInSeconds": 600,
  "items": [{"name": "Product", "qty": 1, "price": 250}],
  "metadata": {"userId": "u_123"}
}
```

Response:

```json
{ "orderId": "...", "paymentUrl": "https://checkout.payment.et/pay/..." }
```

Fields:

Field Type Notes
amount number decimals, e.g. 250.00
description string shown on checkout
expiresInSeconds number order expiry
items array {name, qty, price}
metadata object echoed back in callback

Callback Payload

```json
{
  "orderId": "...",
  "status": "APPROVED",
  "extractedData": { "senderName": "...", "transactionRef": "..." },
  "amount": 250.00,
  "metadata": { "userId": "u_123" }
}
```

· status: "APPROVED" or "REJECTED" (uppercase).
· extractedData: OCR fields from uploaded receipt.

Verify Signature — Node.js

```javascript
const crypto = require('crypto');
const express = require('express');
const app = express();

app.post('/payment',
  express.raw({ type: 'application/json' }),
  (req, res) => {
    const raw = req.body.toString('utf8');
    const sig = req.headers['x-pygate-signature'] || '';

    const expected = 'sha256=' + crypto
      .createHmac('sha256', process.env.PAYO_API_KEY)
      .update(raw)
      .digest('hex');

    const ok = sig.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
    if (!ok) return res.status(401).send('bad signature');

    const data = JSON.parse(raw);
    if (data.status === 'APPROVED') {
      // idempotent fulfil keyed on data.orderId
    }
    res.sendStatus(200);
  });
```

Verify Signature — Python Flask

```python
import hmac, hashlib, os
from flask import Flask, request, abort

app = Flask(__name__)

@app.route('/payment', methods=['POST'])
def payment():
    raw = request.get_data()
    sig = request.headers.get('x-pygate-signature', '')

    expected = 'sha256=' + hmac.new(
        os.environ['PAYO_API_KEY'].encode(),
        raw, hashlib.sha256
    ).hexdigest()

    if not hmac.compare_digest(sig, expected):
        abort(401)

    data = request.get_json()
    if data['status'] == 'APPROVED':
        pass  # fulfil
    return '', 200
```

Rules for LLMs

· Host is checkout.payment.et, not api.pygate.et.
· HMAC secret = API key; hash the raw body bytes, not re-serialized JSON.
· Compare signatures with timingSafeEqual / compare_digest.
· Fulfil only on status == "APPROVED".
· Idempotent fulfilment keyed on orderId (retries + duplicate callbacks).
· Return 200 quickly; do slow work asynchronously.
· Callback retries: exponential backoff, up to 24h.
· Log extractedData.transactionRef for reconciliation.