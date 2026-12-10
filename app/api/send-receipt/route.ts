import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { Resend } from "resend";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
const resend = new Resend(process.env.RESEND_API_KEY!);
const FIRESTORE_PROJECT_ID = "cetaksu-84639";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const sessionId = String(body.sessionId || "").trim();

    if (!sessionId) {
      return NextResponse.json({ error: "sessionId diperlukan." }, { status: 400 });
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== "paid") {
      return NextResponse.json({ ok: false, message: "Bayaran belum selesai." });
    }

    const customerEmail =
      session.customer_details?.email || session.customer_email || "";
    const customerName =
      session.customer_details?.name || session.metadata?.customerName || "Pelanggan";
    const amountTotal = Number(session.amount_total || 0) / 100;

    // Kemas kini status order dalam Firestore berdasarkan stripeSessionId
    const queryUrl = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/(default)/documents:runQuery`;
    const qRes = await fetch(queryUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "orders" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "stripeSessionId" },
              op: "EQUAL",
              value: { stringValue: sessionId },
            },
          },
          limit: 1,
        },
      }),
    });

    const qData = await qRes.json();
    const docObj = Array.isArray(qData) ? qData.find((d) => d.document)?.document : null;

    if (docObj?.name) {
      const alreadySent = Boolean(docObj.fields?.receiptSent?.booleanValue);
      if (alreadySent) {
        return NextResponse.json({ ok: true, alreadySent: true });
      }

      const patchUrl = `https://firestore.googleapis.com/v1/${docObj.name}?updateMask.fieldPaths=paymentStatus&updateMask.fieldPaths=receiptSent`;
      await fetch(patchUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: {
            paymentStatus: { stringValue: "paid" },
            receiptSent: { booleanValue: true },
          },
        }),
      });
    }

    const fromAddress = process.env.RECEIPT_FROM_EMAIL || "onboarding@resend.dev";
    const recipients = [customerEmail, process.env.STORE_ADMIN_EMAIL].filter(
      (v): v is string => Boolean(v && v.trim())
    );

    if (recipients.length > 0) {
      await resend.emails.send({
        from: fromAddress,
        to: recipients,
        subject: `Pengesahan Tempahan CETAKSU (${sessionId.slice(-8)})`,
        html: `
          <div style="font-family: sans-serif; line-height: 1.5;">
            <h2>Terima Kasih Atas Tempahan Anda — CETAKSU Gerik</h2>
            <p><strong>Nama:</strong> ${customerName}</p>
            <p><strong>E-mel:</strong> ${customerEmail || "-"}</p>
            <p><strong>Jumlah Bayaran:</strong> RM ${amountTotal.toFixed(2)}</p>
            <p><strong>Status Bayaran:</strong> Dibayar (PAID)</p>
            <p><strong>Rujukan Sesi:</strong> ${sessionId}</p>
          </div>
        `,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Ralat menghantar e-mel resit automatik.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}