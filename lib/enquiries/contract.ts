// The enquiry API contract, shared by the form (browser) and the route handler (server).
// Changing a field here changes it on both sides; BACKEND.md documents the same shapes.

/** What the visitor wants. Values travel over the API; labels are shown on the form. */
export const CATEGORIES = ["showroom_visit", "pricing", "question"] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABELS: Record<Category, string> = {
  showroom_visit: "Showroom visit",
  pricing: "Pricing and quote",
  question: "A question",
};

/** Field limits. The database has the same limits as CHECK constraints. */
export const LIMITS = {
  nameMin: 2,
  name: 100,
  email: 254,
  phone: 20,
  messageMin: 10,
  message: 2000,
} as const;

/** The fields a visitor fills in. `equipment` is a product slug, or "" for the whole floor. */
export type EnquiryFields = {
  name: string;
  email: string;
  phone: string;
  equipment: string;
  category: Category;
  message: string;
};
export type FieldName = keyof EnquiryFields;
export type FieldErrors = Partial<Record<FieldName, string>>;

/** POST /api/inquiry request body. */
export type EnquiryRequest = EnquiryFields & {
  /** A UUID the form makes once per enquiry and resends with every retry of it. */
  idempotencyKey: string;
  /** Hidden from people; anything typed here marks the enquiry as spam. */
  company?: string;
};

/**
 * off  - nothing is collected (the default). The form says so before anyone types.
 * demo - enquiries are saved, marked as demo data, and the form asks for made-up details.
 * live - enquiries are saved for real. Needs a database, a hashing secret and a privacy notice.
 */
export const MODES = ["off", "demo", "live"] as const;
export type EnquiryMode = (typeof MODES)[number];

export type ApiErrorCode =
  | "invalid_json"
  | "unsupported_media_type"
  | "payload_too_large"
  | "forbidden_origin"
  | "validation_failed"
  | "idempotency_conflict"
  | "rate_limited"
  | "enquiries_disabled"
  | "storage_unavailable"
  | "internal_error";

/** 201 when the enquiry was saved now, 200 when it had already been saved (duplicate: true). */
export type EnquirySuccess = {
  ok: true;
  data: {
    reference: string;
    receivedAt: string;
    duplicate: boolean;
    demo: boolean;
  };
};

export type EnquiryFailure = {
  ok: false;
  error: {
    code: ApiErrorCode;
    message: string;
    fields?: FieldErrors;
    retryAfterSeconds?: number;
  };
};

export type EnquiryResponse = EnquirySuccess | EnquiryFailure;

/** What the page needs to know about the backend before anyone types. Holds no secrets. */
export type PublicEnquiryConfig = {
  mode: EnquiryMode;
  privacyUrl: string | null;
};
