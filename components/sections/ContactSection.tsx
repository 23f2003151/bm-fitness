"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Check, Info, Loader2 } from "lucide-react";
import { products } from "@/data/products";
import { REASONS, validate, type Errors, type Inquiry } from "@/lib/inquiry";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";

const empty: Inquiry = { name: "", email: "", phone: "", interest: "", reason: REASONS[0], message: "" };
type Status = { kind: "idle" } | { kind: "sending" } | { kind: "sent" } | { kind: "demo" } | { kind: "error"; message: string };

export function ContactSection() {
  const [v, setV] = useState<Inquiry>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof Inquiry, boolean>>>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [flash, setFlash] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const honey = useRef<HTMLInputElement>(null);

  // other parts of the page preselect a product here
  useEffect(() => {
    const on = (e: Event) => {
      const slug = (e as CustomEvent<string>).detail;
      if (!products.some((p) => p.slug === slug)) return;
      setV((x) => ({ ...x, interest: slug }));
      setFlash(true);
      window.setTimeout(() => setFlash(false), 1400);
    };
    window.addEventListener("bm:enquire", on);
    // product pages link here with ?enquire=<slug>
    const q = new URLSearchParams(window.location.search).get("enquire");
    if (q) on(new CustomEvent("bm:enquire", { detail: q }));
    return () => window.removeEventListener("bm:enquire", on);
  }, []);

  const set = (k: keyof Inquiry) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const next = { ...v, [k]: e.target.value };
    setV(next);
    if (touched[k]) setErrors(validate(next));
  };
  const blur = (k: keyof Inquiry) => () => {
    setTouched((t) => ({ ...t, [k]: true }));
    setErrors(validate(v));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate(v);
    setErrors(errs);
    setTouched({ name: true, email: true, phone: true, reason: true, message: true });
    if (Object.keys(errs).length) {
      const first = Object.keys(errs)[0];
      form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setStatus({ kind: "sending" });
    try {
      const r = await fetch("/api/inquiry", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...v, company: honey.current?.value ?? "" }),
      });
      const data = await r.json().catch(() => ({}));
      if (data.demo) return setStatus({ kind: "demo" });
      if (r.status === 422 && data.errors) {
        setErrors(data.errors);
        return setStatus({ kind: "idle" });
      }
      if (!r.ok) return setStatus({ kind: "error", message: data.error ?? "Something went wrong. Please try again." });
      setStatus({ kind: "sent" });
      setV(empty);
      setTouched({});
    } catch {
      setStatus({ kind: "error", message: "You appear to be offline. Check your connection and try again." });
    }
  };

  const show = (k: keyof Inquiry) => (touched[k] ? errors[k] : undefined);

  return (
    <section id="contact" aria-labelledby="contact-title" className="bg-paper">
      <div className="mx-auto grid max-w-[1440px] gap-12 px-5 py-24 md:grid-cols-12 md:gap-8 md:px-10 md:py-36">
        <div className="md:col-span-5">
          <Reveal>
            <p className="label flex items-center gap-2 text-mute">
              <span className="size-1.5 rounded-full bg-signal" aria-hidden /> Contact <span className="text-line">·</span> Product inquiry
            </p>
          </Reveal>
          <h2 id="contact-title" className="display mt-6 whitespace-nowrap text-[clamp(46px,5.4vw,92px)]">
            <Reveal as="span" lines={["Train on it", "before you", "decide."]} mutedFrom={2} />
          </h2>
          <Reveal delay={0.15}>
            <p className="mt-8 max-w-[40ch] text-[16px] leading-relaxed text-mute">
              Ask about a station, request pricing, or book a private hour on the showroom floor. We reply by email.
            </p>
          </Reveal>
        </div>

        <div className="md:col-span-7">
          {status.kind === "sent" ? (
            <div role="status" className="rounded-[8px] bg-white p-8 shadow-[0_0_0_1px_var(--color-line)] md:p-10">
              <span className="grid size-10 place-items-center rounded-full bg-signal text-white">
                <Check className="size-5" strokeWidth={2} />
              </span>
              <h3 className="display mt-6 text-[44px]">Message received.</h3>
              <p className="mt-3 text-[15px] text-mute">Thank you. We&rsquo;ll reply to the email address you gave us.</p>
              <Button variant="outline" size="sm" icon={false} className="mt-8" onClick={() => setStatus({ kind: "idle" })}>
                Send another
              </Button>
            </div>
          ) : (
            <form ref={form} onSubmit={submit} noValidate className="rounded-[8px] bg-white p-6 shadow-[0_0_0_1px_var(--color-line)] md:p-10">
              <div className="grid gap-x-6 gap-y-7 md:grid-cols-2">
                <Field label="Name" error={show("name")} required>
                  {(p) => <input {...p} className={`${p.className} h-12`} name="name" autoComplete="name" value={v.name} onChange={set("name")} onBlur={blur("name")} />}
                </Field>
                <Field label="Email" error={show("email")} required>
                  {(p) => <input {...p} className={`${p.className} h-12`} name="email" type="email" autoComplete="email" inputMode="email" value={v.email} onChange={set("email")} onBlur={blur("email")} />}
                </Field>
                <Field label="Phone" hint="Optional" error={show("phone")}>
                  {(p) => <input {...p} className={`${p.className} h-12`} name="phone" type="tel" autoComplete="tel" value={v.phone} onChange={set("phone")} onBlur={blur("phone")} />}
                </Field>
                <Field label="Station" hint="Optional">
                  {(p) => (
                    <select
                      {...p}
                      name="interest"
                      value={v.interest}
                      onChange={set("interest")}
                      className={`${p.className} h-12 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23111%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[position:right_16px_center] bg-no-repeat pr-10 transition-shadow duration-500 ${flash ? "shadow-[0_0_0_2px_var(--color-signal)]" : ""}`}
                    >
                      <option value="">The whole floor</option>
                      {products.map((q) => (
                        <option key={q.slug} value={q.slug}>
                          {q.name}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              </div>

              <fieldset className="mt-8">
                <legend className="label mb-3 text-mute">I&rsquo;d like</legend>
                <div className="flex flex-wrap gap-2">
                  {REASONS.map((r) => (
                    <label
                      key={r}
                      className="cursor-pointer rounded-full px-4 py-2 text-[13px] font-medium shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors has-[:checked]:bg-ink has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-signal"
                    >
                      <input type="radio" name="reason" value={r} checked={v.reason === r} onChange={set("reason")} className="sr-only" />
                      {r}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="mt-8">
                <Field label="Message" error={show("message")} required>
                  {(p) => (
                    <textarea {...p} name="message" rows={5} value={v.message} onChange={set("message")} onBlur={blur("message")} className={`${p.className} resize-y py-3`} />
                  )}
                </Field>
              </div>

              <input ref={honey} name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

              {status.kind === "demo" && (
                <p role="status" className="mt-6 flex gap-3 rounded-[6px] bg-paper p-4 text-[14px] leading-relaxed text-ink">
                  <Info className="mt-0.5 size-4 shrink-0 text-signal" strokeWidth={2} />
                  <span>
                    <strong className="font-semibold">Demo mode: nothing was sent.</strong> This form isn&rsquo;t connected to an
                    inbox yet. Set <code className="font-mono text-[12px]">INQUIRY_WEBHOOK_URL</code> to start receiving
                    inquiries.
                  </span>
                </p>
              )}
              {status.kind === "error" && (
                <p role="alert" className="mt-6 rounded-[6px] bg-[#fff1ea] p-4 text-[14px] text-[#9a3200]">
                  {status.message}
                </p>
              )}

              <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
                <p className="text-[12px] text-mute">We only use your details to reply to this inquiry.</p>
                <Button type="submit" variant="signal" disabled={status.kind === "sending"} icon={status.kind === "sending" ? <Loader2 className="size-4 animate-spin" /> : undefined}>
                  {status.kind === "sending" ? "Sending" : "Send inquiry"}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

type FieldProps = { id: string; className: string; "aria-invalid"?: boolean; "aria-describedby"?: string; required?: boolean };

function Field({
  label,
  hint,
  error,
  required,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: (p: FieldProps) => React.ReactNode;
}) {
  const id = useId();
  const errId = `${id}-err`;
  return (
    <div>
      <label htmlFor={id} className="label flex justify-between text-mute">
        <span>
          {label}
          {required && <span className="text-signal"> *</span>}
        </span>
        {hint && <span className="text-[#a3a3a0]">{hint}</span>}
      </label>
      {children({
        id,
        required,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error ? errId : undefined,
        className: `mt-2 w-full rounded-[6px] bg-paper px-4 text-[15px] text-ink outline-none transition-shadow placeholder:text-[#a3a3a0] focus:shadow-[inset_0_0_0_1px_var(--color-ink)] ${
          error ? "shadow-[inset_0_0_0_1px_#d23c00]" : "shadow-[inset_0_0_0_1px_transparent]"
        }`,
      })}
      {error && (
        <p id={errId} className="mt-2 text-[13px] text-[#b33300]">
          {error}
        </p>
      )}
    </div>
  );
}
