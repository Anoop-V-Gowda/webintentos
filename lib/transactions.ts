import type { DashboardFilters, Transaction, UserSession } from "./types";

/**
 * Formats a Date object as local YYYY-MM-DD so date filters like "yesterday"
 * and "today" always align with the user's current calendar day.
 */
export function formatDateYYYYMMDD(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const FALLBACK_REFERENCE_DATE = new Date("2026-12-01T12:00:00Z");

/**
 * Returns a YYYY-MM-DD string for N days before the reference date.
 */
export function getRelativeDate(
  daysAgo: number,
  ref: Date = FALLBACK_REFERENCE_DATE
): string {
  const copy = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  copy.setDate(copy.getDate() - daysAgo);
  return formatDateYYYYMMDD(copy);
}

/**
 * Builds the 30-item in-memory mock payment transaction dataset.
 * Asha (Viewer) owns 8 transactions across success/failed/pending and
 * today/yesterday/earlier dates; the remaining 22 belong to other customers
 * and are only visible to Admin (Priya).
 */
export function getMockTransactions(
  ref: Date = FALLBACK_REFERENCE_DATE
): Transaction[] {
  const d0 = getRelativeDate(0, ref); // today
  const d1 = getRelativeDate(1, ref); // yesterday
  const d2 = getRelativeDate(2, ref);
  const d3 = getRelativeDate(3, ref);
  const d4 = getRelativeDate(4, ref);
  const d5 = getRelativeDate(5, ref);
  const d6 = getRelativeDate(6, ref);
  const d7 = getRelativeDate(7, ref);

  return [
    {
      id: "T001",
      user: "Asha",
      email: "asha@webintentos.demo",
      accountDetail: "Visa •••• 7732",
      amount: 1240.0,
      status: "success",
      date: d0,
      reason: "Payment settled cleanly via Visa network",
      method: "Card (Visa)",
      currency: "USD",
    },
    {
      id: "T002",
      user: "Asha",
      email: "asha@webintentos.demo",
      accountDetail: "Mastercard •••• 4821",
      amount: 4850.0,
      status: "failed",
      date: d1,
      reason: "3D Secure (3DS2) authentication timed out after customer challenge",
      method: "Card (Mastercard)",
      currency: "USD",
    },
    {
      id: "T003",
      user: "Asha",
      email: "asha@webintentos.demo",
      accountDetail: "ACH Checking •••• 9104",
      amount: 920.5,
      status: "pending",
      date: d0,
      reason: "Awaiting ACH micro-settlement clearing window (T+1)",
      method: "ACH Transfer",
      currency: "USD",
    },
    {
      id: "T004",
      user: "Marcus Vance",
      email: "mvance@cobaltcloud.com",
      accountDetail: "ACH Checking •••• 6209",
      amount: 14200.0,
      status: "failed",
      date: d1,
      reason: "Insufficient funds returned by issuing bank (ACH R01)",
      method: "ACH Transfer",
      currency: "USD",
    },
    {
      id: "T005",
      user: "Asha",
      email: "asha@webintentos.demo",
      accountDetail: "Visa •••• 7732",
      amount: 640.25,
      status: "success",
      date: d1,
      reason: "Captured immediately via tokenized Visa card",
      method: "Card (Visa)",
      currency: "USD",
    },
    {
      id: "T006",
      user: "Liam O'Connor",
      email: "liam@emeraldlogistics.ie",
      accountDetail: "Wire IBAN •••• 4410",
      amount: 9750.0,
      status: "failed",
      date: d2,
      reason: "High-risk velocity rule triggered: 4 cross-border attempts in 10 mins",
      method: "Wire Transfer",
      currency: "USD",
    },
    {
      id: "T007",
      user: "Sofia Alvarez",
      email: "sofia@solsticepay.mx",
      accountDetail: "PayPal •••• sofia@",
      amount: 315.0,
      status: "success",
      date: d1,
      reason: "Approved by issuer with AVS full match",
      method: "PayPal",
      currency: "USD",
    },
    {
      id: "T008",
      user: "Devon Brooks",
      email: "dbrooks@kineticmedia.us",
      accountDetail: "Wire IBAN •••• 1192",
      amount: 2890.0,
      status: "pending",
      date: d1,
      reason: "Manual compliance review queued for new beneficiary IBAN",
      method: "Wire Transfer",
      currency: "USD",
    },
    {
      id: "T009",
      user: "Hana Takahashi",
      email: "hana@zenithrobotics.jp",
      accountDetail: "Wire SWIFT •••• 8830",
      amount: 18400.0,
      status: "failed",
      date: d3,
      reason: "Wire beneficiary routing mismatch (SWIFT BIC validation error)",
      method: "Wire Transfer",
      currency: "USD",
    },
    {
      id: "T010",
      user: "Noah Goldstein",
      email: "noah@apexfreight.io",
      accountDetail: "PayPal •••• noah@",
      amount: 1580.75,
      status: "success",
      date: d2,
      reason: "Settled via instant PayPal merchant payout",
      method: "PayPal",
      currency: "USD",
    },
    {
      id: "T011",
      user: "Asha",
      email: "asha@webintentos.demo",
      accountDetail: "Visa •••• 3319",
      amount: 760.0,
      status: "failed",
      date: d1,
      reason: "Card expired (MM/YY check failed at gateway)",
      method: "Card (Visa)",
      currency: "USD",
    },
    {
      id: "T012",
      user: "Kenji Sato",
      email: "kenji@sakuradata.co",
      accountDetail: "Mastercard •••• 5502",
      amount: 3420.0,
      status: "success",
      date: d0,
      reason: "Cleared via corporate Mastercard commercial rail",
      method: "Card (Mastercard)",
      currency: "USD",
    },
    {
      id: "T013",
      user: "Asha",
      email: "asha@webintentos.demo",
      accountDetail: "Visa •••• 7732",
      amount: 5300.0,
      status: "failed",
      date: d4,
      reason: "Daily merchant card limit exceeded on issuing account",
      method: "Card (Visa)",
      currency: "USD",
    },
    {
      id: "T014",
      user: "Lucas Meyer",
      email: "lucas@alpinecompute.ch",
      accountDetail: "UPI ID •••• 2249",
      amount: 890.0,
      status: "pending",
      date: d2,
      reason: "Waiting for customer UPI mandate confirmation",
      method: "UPI",
      currency: "USD",
    },
    {
      id: "T015",
      user: "Zara Khan",
      email: "zara@crescentstudios.ae",
      accountDetail: "ACH Checking •••• 7401",
      amount: 2150.0,
      status: "success",
      date: d3,
      reason: "ACH debit settled with zero exceptions",
      method: "ACH Transfer",
      currency: "USD",
    },
    {
      id: "T016",
      user: "Ethan Wright",
      email: "ewright@redwoodsec.com",
      accountDetail: "Mastercard •••• 1094",
      amount: 450.0,
      status: "failed",
      date: d0,
      reason: "Do not honor (ISO 8583 code 05) from issuer fraud engine",
      method: "Card (Mastercard)",
      currency: "USD",
    },
    {
      id: "T017",
      user: "Isabella Rossi",
      email: "isabella@veronadesign.it",
      accountDetail: "Wire IBAN •••• 3981",
      amount: 6120.0,
      status: "success",
      date: d4,
      reason: "International wire confirmed by correspondent bank",
      method: "Wire Transfer",
      currency: "USD",
    },
    {
      id: "T018",
      user: "Omar Hassan",
      email: "omar@deltaanalytics.eg",
      accountDetail: "PayPal •••• omar@",
      amount: 1120.0,
      status: "pending",
      date: d3,
      reason: "PayPal eCheck funding source awaiting bank clearance",
      method: "PayPal",
      currency: "USD",
    },
    {
      id: "T019",
      user: "Grace Park",
      email: "grace@seoulstream.kr",
      accountDetail: "Visa •••• 6120",
      amount: 790.4,
      status: "success",
      date: d2,
      reason: "Instant capture verified with CVV2 match",
      method: "Card (Visa)",
      currency: "USD",
    },
    {
      id: "T020",
      user: "Asha",
      email: "asha@webintentos.demo",
      accountDetail: "PayPal •••• asha@",
      amount: 3180.0,
      status: "failed",
      date: d1,
      reason: "Gateway timeout reaching acquirer processor (HTTP 504)",
      method: "PayPal",
      currency: "USD",
    },
    {
      id: "T021",
      user: "Nadia Petrov",
      email: "nadia@balticmarine.ee",
      accountDetail: "Wire IBAN •••• 5012",
      amount: 4990.0,
      status: "success",
      date: d5,
      reason: "Wire settlement completed within SLA",
      method: "Wire Transfer",
      currency: "USD",
    },
    {
      id: "T022",
      user: "Asha",
      email: "asha@webintentos.demo",
      accountDetail: "UPI ID •••• 8821",
      amount: 275.0,
      status: "success",
      date: d0,
      reason: "UPI instant rail confirmed in 1.2s",
      method: "UPI",
      currency: "USD",
    },
    {
      id: "T023",
      user: "Rachel Green",
      email: "rachel@urbanbloom.co",
      accountDetail: "ACH Checking •••• 4489",
      amount: 1640.0,
      status: "pending",
      date: d4,
      reason: "ACH debit initiated; awaiting Federal Reserve batch window",
      method: "ACH Transfer",
      currency: "USD",
    },
    {
      id: "T024",
      user: "Mateo Cruz",
      email: "mateo@andesenergy.cl",
      accountDetail: "Wire SWIFT •••• 9931",
      amount: 11850.0,
      status: "failed",
      date: d5,
      reason: "Sanctions screening hit requiring secondary KYC documentation",
      method: "Wire Transfer",
      currency: "USD",
    },
    {
      id: "T025",
      user: "Ananya Rao",
      email: "ananya@induscommerce.in",
      accountDetail: "UPI ID •••• 6710",
      amount: 510.0,
      status: "success",
      date: d5,
      reason: "UPI collect request authorized and settled",
      method: "UPI",
      currency: "USD",
    },
    {
      id: "T026",
      user: "Oliver Grant",
      email: "oliver@thamesventures.uk",
      accountDetail: "Mastercard •••• 2308",
      amount: 2340.0,
      status: "failed",
      date: d6,
      reason: "Incorrect CVC security code entered 3 consecutive times",
      method: "Card (Mastercard)",
      currency: "USD",
    },
    {
      id: "T027",
      user: "Mei Chen",
      email: "mei@pacificledger.sg",
      accountDetail: "Wire SWIFT •••• 1472",
      amount: 8300.0,
      status: "success",
      date: d6,
      reason: "Treasury wire batch cleared and reconciled",
      method: "Wire Transfer",
      currency: "USD",
    },
    {
      id: "T028",
      user: "Tariq Al-Mansoor",
      email: "tariq@oasiscloud.sa",
      accountDetail: "Visa •••• 8419",
      amount: 1495.0,
      status: "pending",
      date: d6,
      reason: "Issuer soft-hold pending customer SMS confirmation",
      method: "Card (Visa)",
      currency: "USD",
    },
    {
      id: "T029",
      user: "Hannah Abbott",
      email: "hannah@vermontgoods.us",
      accountDetail: "ACH Checking •••• 5201",
      amount: 980.0,
      status: "success",
      date: d7,
      reason: "Recurring ACH subscription payment settled",
      method: "ACH Transfer",
      currency: "USD",
    },
    {
      id: "T030",
      user: "Samir Patel",
      email: "samir@quantumpay.us",
      accountDetail: "ACH Checking •••• 3190",
      amount: 6450.0,
      status: "failed",
      date: d7,
      reason: "Account closed or frozen by receiving bank (ACH R02)",
      method: "ACH Transfer",
      currency: "USD",
    },
  ];
}

/**
 * Masks sensitive card/account and email fields when a record does not belong
 * to the active Viewer user.
 */
export function maskSensitiveTransaction(
  tx: Transaction,
  session: UserSession
): Transaction {
  if (session.role === "admin" || tx.user === session.userName) {
    return tx;
  }
  return {
    ...tx,
    email: "••••@••••",
    accountDetail: "•••• ••••",
  };
}

/**
 * Enforces data scoping at the data/server layer:
 * - Admin sees all 30 transactions unmasked.
 * - Viewer sees ONLY transactions belonging to their own userName, with
 *   defense-in-depth masking on any non-owned record.
 */
export function getScopedTransactions(
  transactions: Transaction[],
  session: UserSession
): Transaction[] {
  if (session.role === "admin") {
    return transactions;
  }
  return transactions
    .filter((tx) => tx.user === session.userName)
    .map((tx) => maskSensitiveTransaction(tx, session));
}

/**
 * Pure filter helper used by both the Dashboard table UI and workflow step verification.
 */
export function filterTransactions(
  transactions: Transaction[],
  filters: DashboardFilters,
  ref: Date = FALLBACK_REFERENCE_DATE
): Transaction[] {
  const normalizedDate = resolveFilterDate(filters.date, ref);
  const searchTerm = filters.search.trim().toLowerCase();

  return transactions.filter((tx) => {
    if (filters.status !== "all" && tx.status !== filters.status) {
      return false;
    }
    if (normalizedDate && tx.date !== normalizedDate) {
      return false;
    }
    if (filters.amount) {
      const { operator, value } = filters.amount;
      if (operator === "lt" && !(tx.amount < value)) return false;
      if (operator === "lte" && !(tx.amount <= value)) return false;
      if (operator === "gt" && !(tx.amount > value)) return false;
      if (operator === "gte" && !(tx.amount >= value)) return false;
    }
    if (searchTerm) {
      const haystack =
        `${tx.id} ${tx.user} ${tx.email} ${tx.accountDetail} ${tx.method} ${tx.reason} ${tx.status} ${tx.date}`.toLowerCase();
      if (!haystack.includes(searchTerm)) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Resolves symbolic date tokens ("today", "yesterday") or YYYY-MM-DD strings.
 */
export function resolveFilterDate(
  dateValue: string,
  ref: Date = FALLBACK_REFERENCE_DATE
): string {
  const trimmed = dateValue.trim().toLowerCase();
  if (!trimmed || trimmed === "all") return "";
  if (trimmed === "today") return getRelativeDate(0, ref);
  if (trimmed === "yesterday") return getRelativeDate(1, ref);
  return dateValue.trim();
}

/**
 * Escapes and serializes transactions to RFC-4180 CSV text.
 */
export function transactionsToCsv(transactions: Transaction[]): string {
  const headers = [
    "ID",
    "User",
    "Email",
    "Account",
    "Amount (USD)",
    "Status",
    "Date",
    "Method",
    "Reason",
  ];
  const escape = (val: string | number) => {
    const str = String(val ?? "");
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const rows = transactions.map((tx) =>
    [
      tx.id,
      tx.user,
      tx.email,
      tx.accountDetail,
      tx.amount.toFixed(2),
      tx.status,
      tx.date,
      tx.method,
      tx.reason,
    ]
      .map(escape)
      .join(",")
  );
  return [headers.join(","), ...rows].join("\n");
}
