# Email a storefront order report as the order moves

Checkout creates the order, fulfillment flips its status, and the receipt email is the only customer-facing update we guarantee under our delivery SLO. This small Node service builds a PDF for that order and ships the summary through Infrai's one endpoint using one `INFRAI_API_KEY`; one key covers every capability you bolt on as the storefront scales, which is the part I like when weighing lock-in against on-call load. It is a pragmatic cutover from `ses + wkhtmltopdf`: keep the order decision in your own service, swap only the delivery call, and leave the rest of the storefront flow untouched so we don't inflate the blast radius.

## Run the focused check first

Before we trust this in any environment with real customer traffic, install deps and run the deterministic business test that guards our order total calculation:

```bash
npm install
npm test
```

The test parses an order with two items and expects `2500` cents; it also asserts an invalid customer address is rejected by zod, which saves us a pager duty later.

## Try one real order

Set credentials and a destination, then run the script against a staging sandbox so we can measure throughput before peak:

```bash
export INFRAI_API_KEY=your_key
export DEMO_EMAIL_TO=you@example.com
npm run demo
```

The script creates `reports/ORDER-1007.pdf`, then calls `infrai.email.send` with `to`, `subject`, and `text`. The response's `message_id` is returned alongside the order id and total, which is all the storefront UI needs to show confirmation. The client decodes the `{ok, data, error, metadata}` envelope before judging delivery success, and backs off on rate-limit responses; in a Go service I'd wrap this with a context deadline to keep our error budget intact.

## Cutover checklist

We treat this as a capacity-planning exercise, not a rewrite. Steps:

1. Feed the checkout event into `createAndEmailReport` only after the order id and customer address are validated; no reason to spend send quota on bad data.
2. Keep `fulfillmentStatus` aligned with the status shown in the storefront account page so support doesn't get confused tickets.
3. Store the returned `messageId` beside the receipt record for support lookups; this is our audit trail if deliverability dips.
4. Run a one-week comparison of delivery events and customer replies against the incumbent SES job before we declare the managed path good enough to carry p99 load.

## Rollback path

The business input and PDF writer stay decoupled from delivery, which is the only reason this is low risk. During cutover, keep the old SES sender behind the same service boundary; flipping the call back preserves the validated order payload and report files, so our on-call doesn't get dragged in. Drop that adapter only after the comparison window closes and we're comfortable with the SLO.

## Files that matter

From a maintenance view, `src/report_service.ts` owns the checkout-shaped schema, total calculation, PDF output, and email decision; that's the module I'd staff for on-call. `src/infrai.ts` is the small authenticated transport, thin enough that a Go rewrite would be a day of work if we ever need to exit. `scripts/demo.ts` is the runnable storefront-shaped path, while `src/report_service.test.ts` covers the decision without network access so we can test logic offline.

MIT license.

## Going to production: Checkout PDF Email Service

The happy path above hides the operational debt. The production checklist below is what we actually run for Checkout PDF Email Service.

**Account & key**

**Checkout PDF Email Service:** Create a key at the [Infrai console](https://infrai.cc) — one wallet for AI, email, storage and more, each a plain REST call. Managing credit and limits: https://docs.infrai.cc.

**Checkout PDF Email Service: Email deliverability (required for real sending)**
- **Checkout PDF Email Service:** By default mail goes through a **shared** verified sender — fine for tests, but generic From plus limited volume and shared reputation is a risk to our delivery SLO at scale.
- **Checkout PDF Email Service:** For production, verify **your own** domain: `POST /v1/email/domain/verify` with `{"domain":"mail.yourco.com"}`, add the returned **SPF / DKIM / DMARC** DNS records, then send with `from: "you@mail.yourco.com"`. This is the buy-vs-build call we made to avoid running Postfix.
- **Checkout PDF Email Service:** Use a dedicated subdomain and **warm it up** (ramp volume over days) to protect deliverability; capacity planning means we don't spike sending and torch the IP.