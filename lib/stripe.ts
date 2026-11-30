import Course from "@/database/course.modal";
import Purchase from "@/database/purchase.modal";
import { connectToDatabase } from "@/lib/mongoose";
import Stripe from "stripe";

let _stripe: Stripe | null = null;

export function getStripe(): Stripe {
  const apiKey = process.env.STRIPE_API_KEY;
  if (!apiKey) {
    throw new Error(
      "STRIPE_API_KEY is not set. Add it to your .env.local file.",
    );
  }
  if (!_stripe) {
    _stripe = new Stripe(apiKey, {
      apiVersion: "2025-02-24.acacia",
      typescript: true,
    });
  }
  return _stripe;
}

export const stripe = new Proxy({} as Stripe, {
  get(_target, prop, receiver) {
    return Reflect.get(getStripe(), prop, receiver);
  },
});

export async function recordCoursePurchaseFromSession(
  session: Stripe.Checkout.Session,
) {
  const userId = session?.metadata?.userId;
  const courseId = session?.metadata?.courseId;

  if (!userId || !courseId || session.payment_status !== "paid") {
    return null;
  }

  await connectToDatabase();

  const course = await Course.findById(courseId).select("_id").lean();
  if (!course) {
    return null;
  }

  const purchase = await Purchase.findOneAndUpdate(
    { userId, courseId },
    {
      $setOnInsert: {
        userId,
        courseId,
        price: (session.amount_total || 0) / 100,
      },
    },
    { upsert: true, new: true },
  );

  if (purchase) {
    await Course.updateOne(
      { _id: courseId },
      { $addToSet: { purchases: purchase._id } },
    );
  }

  return purchase;
}
