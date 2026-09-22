import { mkdir } from "node:fs/promises";
import { createAndEmailReport } from "../src/report_service.js";

const to = process.env.DEMO_EMAIL_TO;
if (!to) throw new Error("Set DEMO_EMAIL_TO before running the demo");
await mkdir("reports", { recursive: true });
const result = await createAndEmailReport({ orderId: "ORDER-1007", customerEmail: to, customerName: "Storefront shopper", fulfillmentStatus: "processing", items: [{ name: "Running shoes", quantity: 1, unitCents: 8900 }] });
console.log(result);
