"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Check, Info, Loader2 } from "lucide-react";
import { products } from "@/data/products";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  LIMITS,
  type Category,
  type EnquiryFields,
  type EnquiryResponse,
  type FieldErrors,
  type FieldName,
  type PublicEnquiryConfig,
} from "@/lib/enquiries/contract";
import { normalise, validateFields } from "@/lib/enquiries/validation";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";

const empty: EnquiryFields = { name: "", email: "", phone: "", equipment: "", category: "showroom_visit", message: "" };
const FIELD_ORDER: FieldName[] = ["name", "email", "phone", "equipment", "category", "message"];

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "saved"; reference: string; duplicate: boolean; demo: boolean; email: string }
  | { kind: "disabled"; message: string }
  | { kind: "error"; message: string };

/** A v4 UUID. crypto.randomUUID only exists on https and localhost; a phone on the local network has neither. */
function uuid() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const toCategory = (x: string): Category | null =>
  (CATEGORIES as readonly string[]).includes(x) ? (x as Category) : (CATEGORIES.find((c) => CATEGORY_LABELS[c] === x) ?? null);

export function ContactSection({ config }: { config: PublicEnquiryConfig }) {
  const [v, setV] = useState<EnquiryFields>(empty);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [flash, setFlash] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const honey = useRef<HTMLInputElement>(null);
  const savedTitle = useRef<HTMLHeadingElement>(null);
  const sending = useRef(false);
  // one key per enquiry: a retry of the same text reuses it, so the server can't save it twice
  const attempt = useRef<{ key: string; signature: string } | null>(null);

  // other parts of the page preselect a station or a request here
  useEffect(() => {
    const on = (e: Event) => {
      const slug = (e as CustomEvent<string>).detail;
      if (!products.some((p) => p.slug === slug)) return;
      setV((x) => ({ ...x, equipment: slug }));
      setFlash(true);
      window.setTimeout(() => setFlash(false), 1400);
    };
    window.addEventListener("bm:enquire", on);
    const onReason = (e: Event) => {
      const c = toCategory((e as CustomEvent<string>).detail);
      if (c) setV((x) => ({ ...x, category: c }));
    };
    window.addEventListener("bm:reason", onReason);
    // product pages link here with ?enquire=<slug>
    const q = new URLSearchParams(window.location.search).get("enquire");
    if (q) on(new CustomEvent("bm:enquire", { detail: q }));
    return () => {
      window.removeEventListener("bm:enquire", on);
      window.removeEventListener("bm:reason", onReason);
    };
  }, []);

  useEffect(() => {
    if (status.kind === "saved") savedTitle.current?.focus();
  }, [status.kind]);

  const set = (k: FieldName) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const next = { ...v, [k]: e.target.value };
    setV(next);
    if (touched[k]) setErrors(validateFields(normalise(next)));
    if (status.kind === "error" || status.kind === "disabled") setStatus({ kind: "idle" });
  };
  const blur = (k: FieldName) => () => {
    setTouched((t) => ({ ...t, [k]: true }));
    setErrors(validateFields(normalise(v)));
  };
  const focusFirst = (errs: FieldErrors) => {
    const first = FIELD_ORDER.find((k) => errs[k]);
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending.current) return; // a second click while the first is on its way does nothing
    const fields = normalise(v);
    const errs = validateFields(fields);
    setErrors(errs);
    setTouched({ name: true, email: true, phone: true, equipment: true, category: true, message: true });
    if (Object.keys(errs).length) return focusFirst(errs);

    const signature = JSON.stringify(fields);
    if (attempt.current?.signature !== signature) attempt.current = { key: uuid(), signature };
    sending.current = true;
    setStatus({ kind: "sending" });
    try {
      const r = await fetch("/api/inquiry", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...fields, idempotencyKey: attempt.current.key, company: honey.current?.value ?? "" }),
      });
      const data = (await r.json().catch(() => null)) as EnquiryResponse | null;
      if (data?.ok) {
        setStatus({ kind: "saved", reference: data.data.reference, duplicate: data.data.duplicate, demo: data.data.demo, email: fields.email });
        attempt.current = null;
        setV(empty);
        setTouched({});
        setErrors({});
        return;
      }
      if (!data) {
        // no readable answer: we cannot tell whether it was saved, so say that, and keep the key for the retry
        return setStatus({ kind: "error", message: "We didn't get an answer from the server, so we can't tell whether your enquiry was saved. Please try again: it won't be saved twice." });
      }
      const { code, message, fields: fieldErrors } = data.error;
      if (code === "validation_failed" && fieldErrors) {
        setErrors(fieldErrors);
        focusFirst(fieldErrors);
        return setStatus({ kind: "error", message });
      }
      if (code === "enquiries_disabled") return setStatus({ kind: "disabled", message });
      if (code === "idempotency_conflict") attempt.current = null;
      setStatus({ kind: "error", message });
    } catch {
      setStatus({ kind: "error", message: "We couldn't reach the server, so your enquiry wasn't sent. Check your connection and try again." });
    } finally {
      sending.current = false;
    }
  };

  const show = (k: FieldName) => (touched[k] ? errors[k] : undefined);
  const busy = status.kind === "sending";

  return (
    <section id="contact" aria-labelledby="contact-title" className="border-t border-rule bg-night">
      <div className="mx-auto grid max-w-[1760px] gap-12 px-5 py-24 md:grid-cols-12 md:gap-8 md:px-[var(--gutter)] md:py-36">
        <div className="md:col-span-5">
          <Reveal>
            <p className="label flex items-center gap-3 text-champagne">
              <span className="h-px w-6 bg-champagne/60" aria-hidden /> Contact · Product inquiry
            </p>
          </Reveal>
          <h2 id="contact-title" data-magnetic="text" data-strength="10" className="display mt-6 whitespace-nowrap [--fs:clamp(46px,5.4vw,92px)]">
            <Reveal as="span" lines={["Train on it", "before you", "decide."]} mutedFrom={2} />
          </h2>
          <Reveal delay={0.15}>
            <p data-magnetic="text" data-strength="4" className="mt-8 max-w-[40ch] text-[16px] leading-relaxed text-stone">
              Ask about a station, request pricing, or book a private hour on the showroom floor. We reply by email.
            </p>
          </Reveal>
        </div>

        <div className="md:col-span-7">
          {status.kind === "saved" ? (
            <div role="status" className="bg-coal p-8 shadow-[0_0_0_1px_var(--color-rule)] md:p-10">
              <span className="grid size-10 place-items-center rounded-full bg-champagne text-night">
                <Check className="size-5" strokeWidth={2} />
              </span>
              <h3 ref={savedTitle} tabIndex={-1} className="display title mt-6 outline-none [--fs:44px]">
                {status.duplicate ? "Already received." : status.demo ? "Saved to the demo." : "Enquiry received."}
              </h3>
              <p className="mt-4 text-[15px] leading-relaxed text-stone">
                Your reference is <strong className="font-mono text-[14px] font-medium tracking-[0.04em] text-ivory">{status.reference}</strong>.{" "}
                {status.duplicate
                  ? "We already had this enquiry, so it wasn't saved a second time."
                  : status.demo
                    ? "It was saved to the portfolio demo's test database. This showroom isn't real, so nobody will reply."
                    : `We'll reply to ${status.email}.`}
              </p>
              {!status.demo && (
                <p className="mt-3 text-[14px] leading-relaxed text-ash">Sending an enquiry doesn&rsquo;t book a visit. We&rsquo;ll confirm any appointment by email.</p>
              )}
              <Button variant="outline" size="sm" icon={false} className="mt-8" onClick={() => setStatus({ kind: "idle" })}>
                Send another
              </Button>
            </div>
          ) : (
            <form ref={form} onSubmit={submit} noValidate aria-busy={busy} className="bg-coal p-6 shadow-[0_0_0_1px_var(--color-rule)] md:p-10">
              {config.mode !== "live" && (
                <p className="mb-8 flex gap-3 bg-graphite p-4 text-[14px] leading-relaxed text-ivory">
                  <Info className="mt-0.5 size-4 shrink-0 text-champagne" strokeWidth={2} />
                  {config.mode === "demo" ? (
                    <span>
                      <strong className="font-semibold">Portfolio demo.</strong> Enquiries are saved to a test database and nobody replies.
                      Please use made-up details, such as <span className="font-mono text-[13px]">name@example.com</span>.
                    </span>
                  ) : (
                    <span>
                      <strong className="font-semibold">Portfolio demo: this form isn&rsquo;t collecting enquiries.</strong> You can try it,
                      but please don&rsquo;t enter real personal details. Nothing is sent or saved.
                    </span>
                  )}
                </p>
              )}
              <div className="grid gap-x-6 gap-y-7 lg:grid-cols-2">
                <Field label="Name" error={show("name")} required>
                  {(p) => <input {...p} className={`${p.className} h-12`} name="name" autoComplete="name" maxLength={LIMITS.name} value={v.name} onChange={set("name")} onBlur={blur("name")} />}
                </Field>
                <Field label="Email" error={show("email")} required>
                  {(p) => (
                    <input {...p} className={`${p.className} h-12`} name="email" type="email" autoComplete="email" inputMode="email" maxLength={LIMITS.email} value={v.email} onChange={set("email")} onBlur={blur("email")} />
                  )}
                </Field>
                <Field label="Phone" hint="Optional" error={show("phone")}>
                  {(p) => <input {...p} className={`${p.className} h-12`} name="phone" type="tel" autoComplete="tel" maxLength={LIMITS.phone} value={v.phone} onChange={set("phone")} onBlur={blur("phone")} />}
                </Field>
                <Field label="Station" hint="Optional" error={show("equipment")}>
                  {(p) => (
                    <select
                      {...p}
                      name="equipment"
                      value={v.equipment}
                      onChange={set("equipment")}
                      className={`${p.className} h-12 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23efe8dc%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[position:right_16px_center] bg-no-repeat pr-10 transition-shadow duration-500 ${flash ? "shadow-[0_0_0_2px_var(--color-champagne)]" : ""}`}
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
                <legend className="label mb-3 text-ash">I&rsquo;d like</legend>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((c) => (
                    <label
                      key={c}
                      className="cursor-pointer rounded-full px-4 py-2 text-[13px] font-medium text-ivory/80 shadow-[inset_0_0_0_1px_var(--color-rule-strong)] transition-colors has-[:checked]:bg-ivory has-[:checked]:text-night has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-champagne"
                    >
                      <input type="radio" name="category" value={c} checked={v.category === c} onChange={set("category")} className="sr-only" />
                      {CATEGORY_LABELS[c]}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="mt-8">
                <Field label="Message" error={show("message")} required>
                  {(p) => (
                    <textarea {...p} name="message" rows={5} maxLength={LIMITS.message} value={v.message} onChange={set("message")} onBlur={blur("message")} className={`${p.className} resize-y py-3`} />
                  )}
                </Field>
              </div>

              <input ref={honey} name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

              {/* one live region, so screen readers hear each change of state */}
              <div aria-live="polite">
                {status.kind === "disabled" && (
                  <p className="mt-6 flex gap-3 bg-graphite p-4 text-[14px] leading-relaxed text-ivory">
                    <Info className="mt-0.5 size-4 shrink-0 text-champagne" strokeWidth={2} />
                    <span>{status.message}</span>
                  </p>
                )}
                {busy && <span className="sr-only">Sending your enquiry.</span>}
              </div>
              {status.kind === "error" && (
                <p role="alert" className="mt-6 bg-[#2a1712] p-4 text-[14px] leading-relaxed text-[#f2b8a6]">
                  {status.message}
                </p>
              )}

              <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
                <p className="text-[12px] text-ash">
                  We only use your details to reply to this inquiry.
                  {config.privacyUrl && (
                    <>
                      {" "}
                      <a href={config.privacyUrl} className="underline decoration-ash/50 underline-offset-2 hover:text-champagne">
                        Privacy notice
                      </a>
                    </>
                  )}
                </p>
                <Button type="submit" variant="champagne" disabled={busy} icon={busy ? <Loader2 className="size-4 animate-spin" /> : undefined}>
                  {busy ? "Sending" : "Send inquiry"}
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
      <label htmlFor={id} className="label flex justify-between text-ash">
        <span>
          {label}
          {required && <span className="text-champagne"> *</span>}
        </span>
        {hint && <span className="text-ash/80">{hint}</span>}
      </label>
      {children({
        id,
        required,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error ? errId : undefined,
        // 16 px on touch screens: iOS Safari zooms into any field set smaller
        className: `mt-2 w-full bg-night px-4 text-[15px] pointer-coarse:text-[16px] text-ivory outline-none transition-shadow placeholder:text-ash focus:shadow-[inset_0_0_0_1px_var(--color-champagne)] ${
          error ? "shadow-[inset_0_0_0_1px_#e07a5f]" : "shadow-[inset_0_0_0_1px_var(--color-rule)]"
        }`,
      })}
      {error && (
        <p id={errId} className="mt-2 text-[13px] text-[#eb9a85]">
          {error}
        </p>
      )}
    </div>
  );
}
