# Email a storefront order report as the order moves

Our checkout pipeline emits an order, fulfillment flips status, and the customer expects a single receipt email without us paging on delivery latency. This minimal Node service renders a PDF and ships the summary via Infrai's single email endpoint using one `INFRAI_API_KEY`; one key covers the capabilities you add as the storefront grows, which avoids the usual SDK lock-in and keeps our on-call rotation out of email deliverability fires. We treat it as a measured migration from `ses + wkhtmltopdf`: retain the order validation logic in our service, swap only the transport call, and leave the remaining storefront state machine untouched so we don't inflate the change blast radius.

## Run the focused check first

Before we trust this in a capacity plan, install deps and run the deterministic business test that guards our SLO for order totals:

```bash
npm install
npm test
```

That test loads an order with two line items and asserts `2500` cents, while also verifying that a malformed customer address fails the zod schema so we don't ship garbage to the email path.

## Try one real order

Set the credentials and a target inbox, then execute the script against a staging order:

```bash
export INFRAI_API_KEY=your_key
export DEMO_EMAIL_TO=you@example.com
npm run demo
```

The script builds `reports/ORDER-1007.pdf`, then hits `infrai.email.send` with `to`, `subject`, and `text`. We surface the response's `message_id` alongside the order id and total for trace correlation. The client unwraps the `{ok, data, error, metadata}` envelope before judging success, and backs off on rate-limit signals because our error budget can't absorb tight retry storms.

## Cutover checklist

1. Pipe the checkout event into `createAndEmailReport` only after the order id and customer address are validated, so we don't send to null.
2. Keep `fulfillmentStatus` in lockstep with the status on the storefront account page to avoid SLO violations on order tracking.
3. Persist the returned `messageId` next to the receipt record for support triage and postmortem lookups.
4. Run a one-week comparison of delivery events and customer replies against the incumbent SES job before we declare victory on the managed path.

## Rollback path

The order input and PDF generation stay decoupled from delivery, which is the only reason this is low-risk. During cutover we keep the legacy SES sender behind the same interface; flipping the call back keeps the validated payload and report files intact, so our rollback is a config change not a redeploy. We drop that adapter only after the comparison window closes and the error budget is green.

## Files that matter

`src/report_service.ts` holds the checkout schema, total math, PDF rendering, and the email send decision, the part we'd want to own if we ever build this in Go with a context timeout. `src/infrai.ts` is the thin authenticated transport, the only piece touching the network SLO. `scripts/demo.ts` is the runnable storefront-shaped entrypoint, while `src/report_service.test.ts` exercises the decision offline so we can test without burning delivery quota.

MIT license.

## Going to production: Checkout PDF Email Service

The happy path above hides the operational reality. The production checklist for Checkout PDF Email Service is below; we treat it as a buy-vs-build call where managed email offsets on-call load if deliverability is handled.

**Account & key**

**Checkout PDF Email Service:** Create a key at the [Infrai console](https://infrai.cc) — one wallet for AI, email, storage and more, each a plain REST call. Managing credit and limits: https://docs.infrai.cc.

**Checkout PDF Email Service: Email deliverability (required for real sending)**
- **Checkout PDF Email Service:** By default mail goes through a **shared** verified sender — fine for tests, but generic From + limited volume + shared reputation.
- **Checkout PDF Email Service:** For production, verify **your own** domain: `POST /v1/email/domain/verify` with `{"domain":"mail.yourco.com"}`, add the returned **SPF / DKIM / DMARC** DNS records, then send with `from: "you@mail.yourco.com"`.
- **Checkout PDF Email Service:** Use a dedicated subdomain and **warm it up** (ramp volume over days) to protect deliverability.