// Shared validation for the inquiry form (client) and the API route (server).
export type Inquiry = {
  name: string;
  email: string;
  phone: string;
  interest: string;
  reason: string;
  message: string;
};

export type Errors = Partial<Record<keyof Inquiry, string>>;

export const REASONS = ["Showroom visit", "Pricing and quote", "A question"] as const;

export function validate(v: Inquiry): Errors {
  const e: Errors = {};
  if (v.name.trim().length < 2) e.name = "Please enter your name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim())) e.email = "Please enter a valid email address.";
  if (v.phone.trim() && !/^[+()\d\s-]{7,20}$/.test(v.phone.trim())) e.phone = "Use digits, spaces, + or - only.";
  if (!REASONS.includes(v.reason as (typeof REASONS)[number])) e.reason = "Choose what you'd like to do.";
  if (v.message.trim().length < 10) e.message = "Tell us a little more (at least 10 characters).";
  if (v.message.length > 2000) e.message = "Please keep it under 2,000 characters.";
  return e;
}
