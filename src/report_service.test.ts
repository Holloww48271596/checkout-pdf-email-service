import { strict as assert } from "node:assert";
import { orderRequest, totalCents } from "./report_service.js";

const order = { orderId: "O-17", customerEmail: "shopper@example.com", customerName: "Mina", fulfillmentStatus: "shipped", items: [{ name: "Canvas tote", quantity: 2, unitCents: 1250 }] };
assert.equal(totalCents(orderRequest.parse(order)), 2500);
assert.throws(() => orderRequest.parse({ ...order, customerEmail: "invalid" }));
console.log("order total and request validation pass");
