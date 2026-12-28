import Stripe from "stripe";
import { env } from "@/lib/env";

// null until both Stripe variables are set, so pages can offer another way to
// pay. The webhook secret counts too: without it a client could pay, but the
// invoice would never be marked paid. The SDK pins its own API version.
export const stripe =
  env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET
    ? new Stripe(env.STRIPE_SECRET_KEY)
    : null;
