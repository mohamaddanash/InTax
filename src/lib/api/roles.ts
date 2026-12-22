// Shared role constants (pure).
export const USER_ROLES = ["student", "user", "accountant", "firm", "tester"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const STAFF_ROLES = ["admin", "sales", "data", "analytics"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const PACKAGE_AUDIENCES = ["student", "user", "accountant", "firm"] as const;
export type PackageAudience = (typeof PACKAGE_AUDIENCES)[number];

export const LOCALES = ["ar", "en", "fr"] as const;
export type Locale = (typeof LOCALES)[number];

export const INPUT_TYPES = ["text", "document", "voice"] as const;
export type InputType = (typeof INPUT_TYPES)[number];

export const PURCHASE_STATUSES = ["pending", "paid", "cancelled", "refunded"] as const;
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];

export const DOCUMENT_TYPES = ["law", "circular", "form", "budget"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** True when the staff member's role covers the wanted one. Admin covers every role. */
export function staffRoleCovers(actual: StaffRole | null, wanted: readonly StaffRole[]): boolean {
  if (!actual) return false;
  return actual === "admin" || wanted.includes(actual);
}

const PURCHASE_MOVES: Record<PurchaseStatus, PurchaseStatus[]> = {
  pending: ["paid", "cancelled"],
  paid: ["refunded"],
  cancelled: ["pending"],
  refunded: [],
};

/** Which purchase status changes are allowed. */
export function canMove(from: string, to: PurchaseStatus): boolean {
  return (PURCHASE_MOVES[from as PurchaseStatus] ?? []).includes(to);
}
