import { NextResponse } from "next/server";
import { validate, type Inquiry } from "@/lib/inquiry";

// Inquiries are forwarded to INQUIRY_WEBHOOK_URL (Zapier, Make, Formspree, a CRM
// endpoint...). Without it the form runs in demo mode and says nothing was sent.
export async function POST(req: Request) {
  let body: Partial<Inquiry> & { company?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  // honeypot: real people never fill this hidden field
  if (body.company) return NextResponse.json({ ok: true });

  const v: Inquiry = {
    name: String(body.name ?? ""),
    email: String(body.email ?? ""),
    phone: String(body.phone ?? ""),
    interest: String(body.interest ?? ""),
    reason: String(body.reason ?? ""),
    message: String(body.message ?? ""),
  };
  const errors = validate(v);
  if (Object.keys(errors).length) return NextResponse.json({ errors }, { status: 422 });

  const hook = process.env.INQUIRY_WEBHOOK_URL;
  if (!hook) return NextResponse.json({ ok: false, demo: true });

  try {
    const r = await fetch(hook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...v, source: "bm-fitness-website", receivedAt: new Date().toISOString() }),
    });
    if (!r.ok) throw new Error(`webhook ${r.status}`);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "We couldn't send your message. Please try again in a minute." }, { status: 502 });
  }
}
