import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
const FIRESTORE_PROJECT_ID = "cetaksu-84639";

type CheckoutItemInput = {
  name: string;
  price: number;
  quantity: number;
  size?: string;
  note?: string;
};

async function saveOrderToFirestore(payload: {
  customerName: string;
  customerEmail: string;
  items: CheckoutItemInput[];
  totalAmount: number;
  stripeSessionId: string;
  createdAt: number;
}) {
  const url = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/(default)/documents/orders`;

  const firestoreItems = payload.items.map((it) => ({
    mapValue: {
      fields: {
        name: { stringValue: String(it.name || "Item") },
        size: { stringValue: String(it.size || "") },
        quantity: { integerValue: String(Math.max(1, Number(it.quantity) || 1)) },
        price: { doubleValue: Number(it.price) || 0 },
        note: { stringValue: String(it.note || "") },
      },
    },
  }));

  const body = {
    fields: {
      customerName: { stringValue: payload.customerName },
      customerEmail: { stringValue: payload.customerEmail },
      items: {
        arrayValue: {
          values: firestoreItems,
        },
      },
      totalAmount: { doubleValue: Number(payload.totalAmount) || 0 },
      paymentStatus: { stringValue: "checkout_created" },
      orderStatus: { stringValue: "Baru" },
      stripeSessionId: { stringValue: payload.stripeSessionId },
      createdAt: { integerValue: String(payload.createdAt) },
    },
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore REST error: ${errText}`);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const customerEmail = String(body.email || "").trim();
    const customerName = String(body.name || "").trim();
    const items = Array.isArray(body.items) ? (body.items as CheckoutItemInput[]) : [];

    if (!customerEmail) {
      return NextResponse.json(
        { error: "E-mel pelanggan diperlukan untuk resit." },
        { status: 400 }
      );
    }

    if (items.length === 0) {
      return NextResponse.json({ error: "Troli kosong." }, { status: 400 });
    }

    const origin = req.headers.get("origin") || "http://localhost:3000";

    const normalizedItems = items.map((item) => ({
      name: String(item.name || "Item"),
      size: item.size ? String(item.size) : "",
      quantity: Math.max(1, Number(item.quantity) || 1),
      price: Number(item.price) || 0,
      note: item.note ? String(item.note) : "",
    }));

    const totalAmount = normalizedItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: customerEmail,
      line_items: normalizedItems.map((item) => ({
        price_data: {
          currency: "myr",
          product_data: {
            name: item.size ? `${item.name} (${item.size})` : item.name,
            description: item.note || undefined,
          },
          unit_amount: Math.round(item.price * 100),
        },
        quantity: item.quantity,
      })),
      metadata: {
        customerName,
      },
      payment_intent_data: {
        receipt_email: customerEmail,
      },
      success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?checkout=cancel`,
    });

    try {
      await saveOrderToFirestore({
        customerName,
        customerEmail,
        items: normalizedItems,
        totalAmount,
        stripeSessionId: session.id,
        createdAt: Date.now(),
      });
    } catch (dbErr) {
      console.error("Gagal simpan order ke Firestore:", dbErr);
    }

    return NextResponse.json({ url: session.url });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Ralat mencipta sesi pembayaran Stripe.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}