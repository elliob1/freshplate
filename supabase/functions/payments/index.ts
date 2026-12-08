// Supabase Edge Function "payments": Stripe Checkout + webhook that records purchases.
// Deploy:  supabase functions deploy payments --no-verify-jwt
import Stripe from "https://esm.sh/stripe@16?target=denonext";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!);
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const SITE = Deno.env.get("SITE_URL")!; // e.g. https://username.github.io/repo/  (keep the trailing slash)
const CURRENCY = Deno.env.get("CURRENCY") ?? "usd";
const cors = {
  "Access-Control-Allow-Origin": new URL(SITE).origin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);

  // Stripe webhook: the ONLY place purchases are written.
  if (url.pathname.endsWith("/webhook")) {
    const sig = req.headers.get("stripe-signature")!;
    let ev;
    try {
      ev = await stripe.webhooks.constructEventAsync(await req.text(), sig, Deno.env.get("STRIPE_WEBHOOK_SECRET")!);
    } catch { return new Response("bad signature", { status: 400 }); }
    if (ev.type === "checkout.session.completed") {
      const s = ev.data.object as Stripe.Checkout.Session;
      if (s.payment_status === "paid" && s.client_reference_id && s.metadata?.collection_id) {
        await db.from("purchases").upsert(
          { user_id: s.client_reference_id, collection_id: s.metadata.collection_id, stripe_session: s.id },
          { onConflict: "user_id,collection_id" },
        );
      }
    }
    return new Response("ok");
  }

  // Create a checkout session for the signed-in user.
  const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: { user } } = await db.auth.getUser(jwt);
  if (!user) return json({ error: "not signed in" }, 401);
  const { collection_id } = await req.json();
  // The price comes from the published catalog, never from the browser.
  const cat = await (await fetch(`${SITE}data/catalog.json?${Date.now()}`)).json();
  const c = cat.collections.find((x: any) => x.id === collection_id && !x.free && x.price > 0);
  if (!c) return json({ error: "unknown collection" }, 400);
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    client_reference_id: user.id,
    customer_email: user.email,
    metadata: { collection_id },
    line_items: [{ quantity: 1, price_data: { currency: CURRENCY, unit_amount: Math.round(c.price * 100), product_data: { name: c.name } } }],
    success_url: `${SITE}?paid=1#account`,
    cancel_url: `${SITE}#collection-${collection_id}`,
  });
  return json({ url: session.url });
});
