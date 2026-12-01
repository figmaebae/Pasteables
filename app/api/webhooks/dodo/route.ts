import { dodo } from "@/lib/server/dodo";
import { json } from "@/lib/server/http";
import { handleDodoEvent } from "@/lib/server/webhook";
import type { DodoEvent } from "@/lib/server/webhook";

export const runtime = "nodejs";

/**
 * Dodo's automatic payment notices: unlocks buyers who never come back to the site, and ends access after a refund,
 * a lost dispute or a cancelled plan. Only requests signed with our webhook secret are accepted. An error answers 500 so
 * Dodo sends the notice again.
 */
export async function POST(req: Request) {
  const key = process.env.DODO_PAYMENTS_WEBHOOK_KEY;
  if (!key) {
    console.error("[webhook] DODO_PAYMENTS_WEBHOOK_KEY is not set");
    return json({ error: "Webhooks aren't set up." }, { status: 503 });
  }
  const raw = await req.text(); // the signature covers the exact bytes sent
  let event: DodoEvent;
  try {
    event = dodo().webhooks.unwrap(raw, {
      key,
      headers: {
        "webhook-id": req.headers.get("webhook-id") ?? "",
        "webhook-signature": req.headers.get("webhook-signature") ?? "",
        "webhook-timestamp": req.headers.get("webhook-timestamp") ?? "",
      },
    }) as unknown as DodoEvent;
  } catch {
    return json({ error: "Bad signature." }, { status: 401 });
  }
  try {
    const result = await handleDodoEvent(event);
    console.log(`[webhook] ${event.type}: ${result}`);
    return json({ received: true });
  } catch (e) {
    console.error(`[webhook] ${event.type} failed:`, e instanceof Error ? e.message : e);
    return json({ error: "Try again." }, { status: 500 });
  }
}
