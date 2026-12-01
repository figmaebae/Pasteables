import "server-only";
import { endEntitlements, grantEntitlement, LIVE_SUBSCRIPTION } from "./access";
import { dodo, lifetimeProductId, monthlyProductId } from "./dodo";

/**
 * What Dodo's notices mean for access. A notice is only a nudge: the payment or subscription it names is read again from
 * Dodo and that answer decides, so a notice that arrives late, twice or out of order cannot give or take the wrong thing.
 */
export interface DodoEvent {
  type: string;
  data: { payment_id?: string | null; subscription_id?: string | null };
}

interface Buyer {
  metadata?: Record<string, string>;
  customer?: { email?: string };
}
interface Payment extends Buyer {
  status?: string;
  created_at?: string;
  refund_status?: string | null;
  subscription_id?: string | null;
  product_cart?: { product_id: string }[] | null;
}
interface Subscription extends Buyer {
  status?: string;
  product_id?: string;
}

/** The account to unlock: the one our checkout stamped on the purchase, else the checkout email. */
function buyer(b: Buyer) {
  const email = (b.metadata?.email ?? b.customer?.email ?? "").toLowerCase();
  return email ? { uid: b.metadata?.uid ?? "", email } : null;
}

const payment = async (id: string) => (await dodo().payments.retrieve(id)) as unknown as Payment;
const subscription = async (id: string) => (await dodo().subscriptions.retrieve(id)) as unknown as Subscription;

/** Brings a monthly plan in line with Dodo. `paid` is a charge that just succeeded on it, if that is why we are here. */
async function syncSubscription(id: string, paid?: Payment) {
  const sub = await subscription(id);
  if (!monthlyProductId() || sub.product_id !== monthlyProductId()) return "ignored: not our plan";
  if (!LIVE_SUBSCRIPTION.includes(sub.status ?? "")) {
    if (sub.status === "pending") return "waiting: subscription pending";
    await endEntitlements("subscriptionId", id, false);
    return `ended: subscription ${sub.status}`;
  }
  const who = buyer(sub);
  if (!who) return "ignored: no buyer email";
  await grantEntitlement(who, "monthly", id, id, paid?.created_at ? Date.parse(paid.created_at) : undefined);
  return "granted: monthly";
}

export async function handleDodoEvent(event: DodoEvent): Promise<string> {
  const paymentId = event.data?.payment_id ?? undefined;
  const subscriptionId = event.data?.subscription_id ?? undefined;

  if (event.type === "payment.succeeded" && paymentId) {
    const pay = await payment(paymentId);
    if (pay.status !== "succeeded") return `ignored: payment ${pay.status}`;
    if (pay.refund_status === "full") return "ignored: already refunded";
    if (pay.subscription_id) return syncSubscription(pay.subscription_id, pay);
    if (!(pay.product_cart ?? []).some((p) => p.product_id === lifetimeProductId() && p.product_id)) return "ignored: not our product";
    const who = buyer(pay);
    if (!who) return "ignored: no buyer email";
    await grantEntitlement(who, "lifetime", paymentId);
    return "granted: lifetime";
  }

  // Money returned in full, or a dispute lost: access ends. A partial refund changes nothing.
  if ((event.type === "refund.succeeded" || event.type === "dispute.lost" || event.type === "dispute.accepted") && paymentId) {
    const pay = await payment(paymentId);
    if (event.type === "refund.succeeded" && pay.refund_status !== "full") return "ignored: not fully refunded";
    const n = pay.subscription_id ? await endEntitlements("subscriptionId", pay.subscription_id, true) : await endEntitlements("paymentId", paymentId, true);
    return `revoked: ${n}`;
  }

  if (event.type.startsWith("subscription.") && subscriptionId) return syncSubscription(subscriptionId);

  return "ignored: event not used";
}
