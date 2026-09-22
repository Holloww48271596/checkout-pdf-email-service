import { z } from "zod";
import { writeFile } from "node:fs/promises";
import { infrai } from "./infrai.js";

export const orderRequest = z.object({
  orderId: z.string().min(1), customerEmail: z.string().email(), customerName: z.string().min(1),
  items: z.array(z.object({ name: z.string(), quantity: z.number().int().positive(), unitCents: z.number().int().nonnegative() })).min(1),
  fulfillmentStatus: z.enum(["processing", "shipped", "delivered"])
});
export type OrderRequest = z.infer<typeof orderRequest>;

function pdfFor(order: OrderRequest, totalCents: number): string {
  const line = `Order ${order.orderId} | ${order.customerName} | total ${(totalCents / 100).toFixed(2)}`;
  return `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 0>>endobj\n% ${line}\n%%EOF\n`;
}

export function totalCents(order: OrderRequest): number {
  return order.items.reduce((sum, item) => sum + item.quantity * item.unitCents, 0);
}

export async function createAndEmailReport(input: unknown, outputDir = "reports") {
  const order = orderRequest.parse(input);
  const total = totalCents(order);
  const pdfPath = `${outputDir}/${order.orderId}.pdf`;
  await writeFile(pdfPath, pdfFor(order, total), "utf8");
  const email = await infrai.email.send({
    to: order.customerEmail,
    subject: `Receipt and ${order.fulfillmentStatus} update for order ${order.orderId}`,
    html: `<p>Hi ${order.customerName}, your order <b>${order.orderId}</b> is ${order.fulfillmentStatus}.</p><p>Total: ${(total / 100).toFixed(2)}. The generated PDF report is ${pdfPath}.</p>`
  }, `order-report-${order.orderId}`);
  return { orderId: order.orderId, totalCents: total, pdfPath, messageId: email.message_id };
}
