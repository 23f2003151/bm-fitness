// Validation and normalisation: the rules the form and the API share. No database needed.
import { expect, test } from "@playwright/test";
import { countLinks, normalise, parseEnquiryRequest, validateFields } from "@/lib/enquiries/validation";
import type { EnquiryFields } from "@/lib/enquiries/contract";

const good: EnquiryFields = {
  name: "Asha Demo",
  email: "asha@example.com",
  phone: "",
  equipment: "",
  category: "showroom_visit",
  message: "Could I try the squat rack on Saturday?",
};
const key = "0f0e2f3c-1a2b-4c5d-8e9f-0a1b2c3d4e5f";

test("a complete enquiry passes", () => {
  expect(validateFields(good)).toEqual({});
  const r = parseEnquiryRequest({ ...good, idempotencyKey: key });
  expect(r.ok).toBe(true);
});

test("required fields: name, email, category and message", () => {
  const e = validateFields({ ...good, name: "", email: "", message: "", category: "" as never });
  expect(Object.keys(e).sort()).toEqual(["category", "email", "message", "name"]);
});

test("optional fields: phone and equipment may be empty, but must be valid when given", () => {
  expect(validateFields({ ...good, phone: "", equipment: "" })).toEqual({});
  expect(validateFields({ ...good, phone: "+91 (98) 7654-3210", equipment: "smart-squat-rack" })).toEqual({});
  expect(validateFields({ ...good, phone: "call me maybe" }).phone).toBeTruthy();
  expect(validateFields({ ...good, equipment: "rowing-machine" }).equipment).toBe("Choose a station from the list.");
});

test("lengths are counted in characters, as the database counts them", () => {
  expect(validateFields({ ...good, name: "A" }).name).toBeTruthy();
  expect(validateFields({ ...good, name: "x".repeat(101) }).name).toBeTruthy();
  expect(validateFields({ ...good, message: "too short" }).message).toBeTruthy();
  // five emoji are ten UTF-16 units but five characters: still too short
  expect(validateFields({ ...good, message: "💪💪💪💪💪" }).message).toBeTruthy();
  expect(validateFields({ ...good, message: "x".repeat(2000) }).message).toBeUndefined();
  expect(validateFields({ ...good, message: "x".repeat(2001) }).message).toBeTruthy();
});

test("emails must look like emails", () => {
  for (const email of ["asha", "asha@", "asha@example", "asha@@example.com", "@example.com"]) {
    expect(validateFields(normalise({ ...good, email })).email, email).toBeTruthy();
  }
  // spaces typed by mistake are removed rather than refused
  expect(normalise({ ...good, email: " asha @example.com" }).email).toBe("asha@example.com");
  expect(validateFields({ ...good, email: "asha.o'neil+showroom@mail.example.co.in" }).email).toBeUndefined();
});

test("normalising trims, collapses spaces and strips control characters", () => {
  const n = normalise({ ...good, name: "  Asha \u00a0\t Demo\u0007 ", email: " asha@example.com ", phone: " +91 98 ", message: "  Line one\r\nLine two\u200b\n\n\n\n\nEnd  " });
  expect(n.name).toBe("Asha Demo");
  expect(n.email).toBe("asha@example.com");
  expect(n.phone).toBe("+91 98");
  expect(n.message).toBe("Line one\nLine two\n\n\nEnd");
});

test("the server refuses malformed bodies as unreadable, not as field errors", () => {
  for (const body of [null, "text", [1, 2], { ...good, name: 42, idempotencyKey: key }, { ...good, idempotencyKey: "not-a-uuid" }, { ...good }]) {
    const r = parseEnquiryRequest(body);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.malformed, JSON.stringify(body)).toBe(true);
  }
});

test("the server refuses oversized fields before doing any work on them", () => {
  const r = parseEnquiryRequest({ ...good, message: "x".repeat(10_000), idempotencyKey: key });
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.fields.message).toBeTruthy();
});

test("the hidden company field marks a submission as a bot's", () => {
  const r = parseEnquiryRequest({ ...good, idempotencyKey: key, company: "Acme" });
  expect(r.ok && r.value.honeypot).toBe(true);
});

test("links are counted for the spam check", () => {
  expect(countLinks("see https://a.example and www.b.example or [url=x]")).toBe(3);
  expect(countLinks(good.message)).toBe(0);
});
