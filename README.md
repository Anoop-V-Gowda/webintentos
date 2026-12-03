# WebIntentOS (SNH-WD-05)

**WebIntentOS** is an intent-driven payment operations web application where plain-English user goals are compiled into strict, permission-checked, verifiable workflows that mutate **real application state** (routes, smooth-scrolled views, status/date/search/amount filters, record detail panels, reports, and server-checked CSV exports) — not a chatbot overlay.

---

## Problem Statement

Modern SaaS dashboards force operators to memorize multi-step UI navigation, filter combinations, and export sequences across different pages. Traditional AI assistants bolted onto web apps act as disconnected chat overlays that only *describe* what to do instead of safely executing verifiable actions on real UI state with governance, role-based data scoping, and auditability.

## Solution

WebIntentOS introduces an **Intent-to-Workflow Execution Layer** directly inside a Next.js App Router application:

1. **Demo Login & Server-Enforced Data Scoping**:
   - Users sign in via a clean demo login screen as **Viewer (Asha)** or **Admin (Priya)** backed by a signed `HttpOnly` session cookie (`/api/auth/login`, `/api/auth/logout`, `/api/auth/session`).
   - **Data scoping is enforced on the server** (`GET /api/transactions` & `POST /api/export`): Viewer (`Asha`) receives only her own 8 transactions (with sensitive card/account fields masked for non-owned records), while Admin (`Priya`) sees all 30 customer transactions and can export CSV files.
2. **Intent Compilation (`POST /api/intent`)**:
   - Sends the user's plain-English goal to Google Gemini (`@google/genai`) with a strict system prompt and structured JSON schema constrained to **5 whitelisted actions** (`navigate`, `filter`, `open_record`, `export`, `summarize`). Any action outside the whitelist is rejected on both server and client.
   - Supports **numeric amount filtering** (`lt`, `gt`, `lte`, `gte` — e.g., `"Show failed payments below 2000"`) alongside status, date, and search filters.
3. **Clarification for Vague Intents**: Underspecified prompts (e.g., `"fix the thing"`) trigger a structured clarifying question with tappable intent options.
4. **Plain-English UX & `"How it works"` Toggle**:
   - By default, Preview and Progress show clean, plain-English sentences (e.g., `"Open the dashboard"`, `"Show failed payments under $2,000"`, `"Opened payment T002"`).
   - An optional **`How it works: OFF / ON`** toggle in the header (available to both Viewer and Admin; OFF by default) reveals step numbers, action names, parameters, retry indicators, and technical verification logs without altering permissions.
5. **Dry-Run Preview & Step-by-Step Execution**:
   - Before touching application state, users review the planned steps with **`Approve & Run`** or **`Cancel`**.
   - Steps execute sequentially (`Waiting` -> `Working...` -> `Done` / `Failed` / `Not allowed`). Navigating to Dashboard smoothly scrolls directly to the Payments table (`scrollIntoView`), and each step verifies the resulting UI/server state before continuing.
6. **Role-Scoped Activity & Full Audit Log**:
   - **Viewer (Asha)** sees a simplified **Recent requests** list of her own requests (`Done`, `Not allowed`, `Needs info`) and no export buttons.
   - **Admin (Priya)** sees the **Full Audit Log (Admin)** across users—including denied access attempts—with **Clear** and server-checked **Download CSV** (auto-dismissing the download banner after 5 seconds).
7. **Reliability & Graceful Degradation**:
   - Automatically retries Gemini **`503` / `429`** errors up to **2 times** (`1s`, `1.8s` backoff) before falling back to a deterministic keyword matcher.
   - Enforces a per-session limit of **20 AI calls**, never leaks raw API error JSON, and displays a friendly, always-visible **`Fallback mode (no AI)`** badge whenever fallback mode is active.

---

## Key Features

- **Demo Authentication & Server RBAC**: `Viewer (Asha)` vs. `Admin (Priya)` with signed session cookies, server-scoped `/api/transactions`, and `403` enforcement on `/api/export` and cross-user record lookups.
- **30-Transaction Mock Payment Ledger**: Dynamic relative dates (`today`, `yesterday`, past 7 days) across `success`, `failed`, and `pending` states with masked card/account details and processor failure reasons.
- **Multi-Dimensional Filtering**: Filter by status, relative/exact date, text search, and amount comparisons (`below`/`under`, `above`/`over`, `at most`, `at least`).
- **Real Multi-Page State Mutation**: Navigates between `/` (Dashboard, with smooth scroll to the Payments table) and `/reports` (Reports & Comparisons) while preserving shared state.
- **Strict Action Whitelist**: `navigate`, `filter`, `open_record`, `export`, `summarize`.
- **Dry-Run Governance & Live Timeline**: Inspect and approve workflows before execution, with single-attempt retry on transient failures and friendly permission messages.
- **Example Intent Chips**: One-click demo triggers directly beneath the command bar.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router, TypeScript)
- **Styling**: Tailwind CSS v4 + `lucide-react`
- **AI SDK**: Official Google GenAI SDK (`@google/genai`) using a free-tier Flash model (`GEMINI_MODEL`)
- **Auth & State**: Signed `HttpOnly` cookie session (`crypto` HMAC) + React Context + `sessionStorage` (in-memory 30-transaction dataset, no database required)

---

## Architecture Diagram

```mermaid
flowchart TD
    LOGIN["Demo Login (Viewer: Asha / Admin: Priya)"] -->|"POST /api/auth/login"| COOKIE["Signed HttpOnly Session Cookie"]
    COOKIE -->|"GET /api/transactions"| SCOPE["Server-Scoped Ledger (8 Viewer / 30 Admin)"]
    U["User Plain-English Intent"] --> IC["IntentConsole UI (How it works: OFF/ON)"]
    IC -->|"POST /api/intent"| API["Next.js Intent Route"]
    API -->|"Quota < 20 & Key Present (2x Retry on 503/429)"| GEM["Google Gemini (@google/genai)"]
    API -->|"Missing Key / Error / Quota >= 20"| FB["Keyword Fallback Planner + Fallback Badge"]
    GEM --> VAL["Whitelist Validator (navigate, filter, open_record, export, summarize)"]
    FB --> VAL
    VAL -->|"Vague Intent"| CLAR["Clarifying Question + Tappable Options"]
    VAL -->|"Valid Steps"| DRY["Dry-Run Preview (Approve & Run / Cancel)"]
    DRY -->|"Approve"| EXEC["Sequential Step Executor"]
    EXEC --> RBAC{"Role & Scope Check"}
    RBAC -->|"Denied (Viewer export / cross-user record)"| LOG["Audit Log (Admin) & Recent Requests (Viewer)"]
    RBAC -->|"Allowed"| MUT["Mutate UI State (Scroll Table, Filter Status/Amount/Date, Open Detail, Summarize, Server CSV Export)"]
    MUT --> VER["Post-Step Verification"]
    VER -->|"Pass"| LOG
    VER -->|"Fail (Attempt 1)"| RETRY["Retry Once"]
    RETRY -->|"Pass / Final Fail"| LOG
```

---

## Setup Steps

1. npm install
cp .env.example .env.local
# edit .env.local:
#   GEMINI_API_KEY=your_key_here
#   GEMINI_MODEL=gemini-flash-latest

2. **Run the development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

3. **Production build check**:
   ```bash
   npm run build
   ```

---

## Demo Walkthrough & Test Cases

1. **Login as Viewer (`Asha`)**
   - Verify the header shows `Asha` (`viewer`) with a **Logout** button, only Asha's 8 transactions appear, and no Export CSV button is visible.
   - **`Find why payment T002 failed`**: Smooth-scrolls to the Payments table, filters to `T002`, and opens the Record Detail panel (`3D Secure (3DS2) authentication timed out after customer challenge`).
   - **`Find why payment T004 failed`**: Denied cleanly (`"You don't have permission to view payment T004. Ask an admin."`) because `T004` belongs to another customer; recorded in the Audit Log.
   - **`Show failed payments from yesterday and export them`**: Filters Asha's failed payments from yesterday, then marks export **Not allowed** (`"You don't have permission to export. Ask an admin."`).
   - **`Compare my three biggest failed payments`**: Navigates to `/reports` and compares only Asha's 3 largest failed payments (`T013`, `T002`, `T020`).
   - Check the bottom panel: shows **Recent requests** (`Done`, `Not allowed`, `Needs info`).

2. **`"How it works"` Toggle (Both Roles)**
   - Toggle **How it works: ON** in the header to inspect step numbers, raw action codes (`navigate`, `filter`, `open_record`, `export`, `summarize`), parameters, and technical verification logs. Toggle **OFF** to return to plain-English mode.

3. **Logout & Login as Admin (`Priya`)**
   - Verify all 30 customer payments are visible and **Export CSV** is enabled.
   - **`Show failed payments below 2000`**: Smooth-scrolls to the Payments table and filters by both `status=failed` and `amount < $2,000` (`T011` and `T016`).
   - **`Show failed payments from yesterday and export them`**: Filters all failed payments from yesterday and downloads a CSV via `/api/export`.
   - **`Compare my three biggest failed payments`**: Compares the top 3 failed payments across all customers (`T009`, `T004`, `T024`).
   - **`fix the thing`**: Triggers a clarifying question with tappable workflow options.
   - Check **Full Audit Log (Admin)**: Shows Asha's earlier denied attempts and Admin runs; clicking **Download CSV** downloads the audit CSV and auto-dismisses the confirmation banner after 5 seconds.

---

## AI Disclosure

1. **Google Gemini API** (gemini-flash-latest) — used inside the application itself to parse user intent into executable workflow steps.
2. **Google Antigravity** (Gemini-based agentic coding IDE) — used as an AI coding assistant to scaffold and edit the codebase during development.
All architectural decisions, permission logic, and demo flow were directed and reviewed by me.
