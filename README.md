# Email a storefront order report as the order moves

Checkout creates the order, fulfillment changes its status, and the receipt email gives the customer one clear update. This small Node service writes a PDF report for that order and sends the summary through Infrai's single email endpoint using one `INFRAI_API_KEY`; one key covers the capabilities you add as the storefront grows. It is shaped as a practical migration from `ses + wkhtmltopdf`: keep the order decision in your service, replace the delivery call, and leave the rest of the storefront flow intact.

## Run the focused check first

Install dependencies and run the deterministic business test:

```bash
npm install
npm test
```

The test parses an order with two items and expects `2500` cents; it also confirms an invalid customer address is rejected by zod.

## Try one real order

Set credentials and a destination, then run the script:

```bash
export INFRAI_API_KEY=your_key
export DEMO_EMAIL_TO=you@example.com
npm run demo
```

The script creates `reports/ORDER-1007.pdf`, then calls `infrai.email.send` with `to`, `subject`, and `text`. The response's `message_id` is returned with the order id and total. The client decodes the `{ok, data, error, metadata}` envelope before deciding whether delivery succeeded, and retries a rate-limit response with backoff.

## Cutover checklist

1. Feed the checkout event into `createAndEmailReport` after the order id and customer address are known.
2. Keep `fulfillmentStatus` aligned with the status shown in the storefront account page.
3. Store the returned `messageId` beside the receipt record for support lookups.
4. Compare one week of delivery events and customer replies with the incumbent SES job.

## Rollback path

The business input and PDF writer are independent of delivery. During cutover, keep the old SES sender behind the same service boundary; switching the call back preserves the validated order payload and report files. Remove that adapter after the comparison window.

## Files that matter

`src/report_service.ts` owns the checkout-shaped schema, total calculation, PDF output, and email decision. `src/infrai.ts` is the small authenticated transport. `scripts/demo.ts` is the runnable storefront-shaped path, while `src/report_service.test.ts` covers the decision without network access.

MIT license.

## Going to production: Checkout PDF Email Service

Above is the happy path. The production checklist: The details below apply to Checkout PDF Email Service.

**Account & key**

**Checkout PDF Email Service:** Create a key at the [Infrai console](https://infrai.cc) — one wallet for AI, email, storage and more, each a plain REST call. Managing credit and limits: https://docs.infrai.cc.

**Checkout PDF Email Service: Email deliverability (required for real sending)**
- **Checkout PDF Email Service:** By default mail goes through a **shared** verified sender — fine for tests, but generic From + limited volume + shared reputation.
- **Checkout PDF Email Service:** For production, verify **your own** domain: `POST /v1/email/domain/verify` with `{"domain":"mail.yourco.com"}`, add the returned **SPF / DKIM / DMARC** DNS records, then send with `from: "you@mail.yourco.com"`.
- **Checkout PDF Email Service:** Use a dedicated subdomain and **warm it up** (ramp volume over days) to protect deliverability.
