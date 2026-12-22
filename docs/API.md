# InTax API

All routes live in `src/app/api` and return JSON: `{ "data": ... }` on success,
`{ "error": { "code", "message", "details"? } }` on failure.

**Auth.** Browsers send the Supabase auth cookies (set by `@supabase/ssr`).
Scripts and mobile apps can send `Authorization: Bearer <supabase access token>`.
Signed-out calls get `401`; blocked accounts get `403`.

**Security model.** Row-level security in Postgres enforces who can read what.
Routes use the caller's own Supabase client wherever RLS allows the action, and
use the service-role client only for writes RLS reserves for the server
(token ledger, usage events, invitation acceptance, allocations), always after
the route has checked the caller's rights.

**Tokens.** Every wallet (a user or a firm) is the sum of its rows in
`token_ledger`, read through the `token_balances` view. Tokens never expire.
An answer costs `input_tokens + output_tokens`. Before answering, the chat route
checks the wallet balance, the user's `monthly_token_limit` and the firm's
`monthly_token_limit`. Accounts with role `tester` (the default at sign-up) chat
for free while there is nothing to buy; their usage is still logged and monthly
caps still apply.

**Answers are mocked.** `src/lib/ai/types.ts` defines `TaxAdvisor`. The chat
route only calls `getTaxAdvisor()` (`src/lib/ai/index.ts`), which returns
`MockTaxAdvisor` today. To go live, add a class that does retrieval
(`match_chunks`) and the Claude call, returns citations as chunk ids, and pick it
with `TAX_ADVISOR`.

## End users

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/me` | Profile, staff role, firm, balance, usage this month |
| PATCH | `/api/me` | `{ name?, locale? }` |
| POST | `/api/chat` | `{ message, conversationId?, inputType?, uploadId? }` → saves question, answers, saves answer, logs tokens. `402` with `details.reason` when out of tokens or over a monthly cap |
| GET | `/api/conversations` | `?q=&limit=&offset=` saved conversations, newest first |
| POST | `/api/conversations` | `{ title? }` empty conversation |
| GET | `/api/conversations/:id` | Messages with citations and the caller's ratings |
| PATCH | `/api/conversations/:id` | `{ title }` rename |
| DELETE | `/api/conversations/:id` | Soft delete (`deleted_at`) |
| POST | `/api/uploads` | multipart `file` (PDF, image, Word, Excel, text, audio; 10 MB). Expires after `UPLOAD_TTL_HOURS` |
| GET | `/api/uploads` | Uploads that haven't expired |
| GET | `/api/uploads/:id` | Details plus a 10-minute download link |
| DELETE | `/api/uploads/:id` | Removes the file now |
| PUT/POST | `/api/messages/:id/feedback` | `{ rating: "up"\|"down", comment? }` |
| DELETE | `/api/messages/:id/feedback` | Removes the rating |
| GET | `/api/tokens` | Balance and ledger history |
| GET | `/api/packages` | `?audience=` active packages (public, no sign-in) |
| GET | `/api/purchases` | The caller's purchases (and the firm's, for owners) |
| POST | `/api/purchases` | `{ packageId }` records a pending purchase. No money moves; sales or an admin marks it paid, which adds the tokens |

## Firms

| Method | Path | What it does |
| --- | --- | --- |
| POST | `/api/firms` | `{ name, city? }` creates a firm with the caller as owner |
| GET | `/api/firm` | The caller's firm; owners also get balance, usage and members |
| PATCH | `/api/firm` | Owner: `{ name?, city?, monthlyTokenLimit? }` |
| GET | `/api/firm/employees` | Owner: members with balance and usage this month |
| PATCH | `/api/firm/employees/:id` | Owner: `{ monthlyTokenLimit }` (null = no cap) |
| DELETE | `/api/firm/employees/:id` | Owner: removes a member; their unused tokens return to the firm |
| POST | `/api/firm/allocations` | Owner: `{ userId, tokens }` positive gives tokens from the firm, negative takes them back |
| GET | `/api/firm/invitations` | Owner: invitations |
| POST | `/api/firm/invitations` | Owner: `{ email, allocatedTokens? }` returns `acceptUrl` to share |
| DELETE | `/api/firm/invitations/:id` | Owner: revoke |
| POST | `/api/invitations/accept` | `{ token }` the invited email joins the firm; name becomes "Ali (Firm name)" |

A firm buys a firm package into its shared wallet. The owner splits it across
employees (including themselves) with allocations; each person spends from
their own allocation. There is no limit on the number of employees.

## Staff (`/api/admin/...`)

Staff roles: `admin` (everything), `sales`, `data`, `analytics`.

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET/POST | `/packages` | any staff / admin | List all, create `{ name, audience, price, tokens, currency?, maxSeats?, isActive? }` |
| PATCH/DELETE | `/packages/:id` | admin | Edit; delete (turned off instead if anyone bought it) |
| GET/POST | `/staff` | admin | List; add `{ email \| userId, staffRole }` |
| PATCH/DELETE | `/staff/:userId` | admin | Change role; remove (the last admin can't be removed) |
| GET | `/users` | admin, analytics, sales | `?q=&role=&firmId=&email=`; sales see only their customers, plus exact `?email=` lookup |
| GET | `/users/:id` | admin, analytics, sales (own customers) | Profile, balance, usage, purchases, blocked state |
| PATCH | `/users/:id` | admin | `{ role?, monthlyTokenLimit?, name?, blocked? }` |
| POST | `/users/:id/tokens` | admin | `{ delta, note? }` manual adjustment |
| GET | `/firms`, `/firms/:id` | admin, analytics | Firms with balances and members |
| PATCH | `/firms/:id` | admin | `{ name?, city?, monthlyTokenLimit? }` |
| POST | `/firms/:id/tokens` | admin | `{ delta, note? }` |
| GET/POST | `/purchases` | admin, sales | Sales see and create only their own. Create `{ packageId, buyerEmail \| buyerUserId, amountPaid?, status?: "pending"\|"paid", notes? }` |
| PATCH | `/purchases/:id` | admin, sales (own) | `{ status?, amountPaid?, notes?, salesStaffId? (admin) }`. paid adds tokens, refunded removes them, each once |
| GET | `/usage` | admin, analytics | `?groupBy=user\|firm\|day\|model&from=&to=&firmId=&userId=` |
| GET | `/analytics` | admin, analytics | Users by role, active users, questions by input type, uploads, feedback, top users |
| GET | `/feedback` | admin, analytics, data | `?rating=down\|up` rated answers with the question and citations |
| GET/POST | `/documents` | data | List with chunk counts; add (JSON or multipart with `file`) |
| GET/PATCH/DELETE | `/documents/:id` | data | Details and file link; edit; delete (refused while answers cite it) |
| GET/POST/DELETE | `/documents/:id/chunks` | data | List; add by `{ text }` (auto-split by article) or `{ chunks: [...] }`, `replace?`; delete all |
| PATCH/DELETE | `/chunks/:id` | data | Edit text (clears the embedding) or metadata; delete |

## Other

- `GET /api/cron/cleanup-uploads` — removes files of expired uploads. Vercel Cron runs it daily (`vercel.json`) with `CRON_SECRET`.
- `GET /api/health/supabase` — checks the Supabase connection.

## Setup

1. Set the variables in `.env.example` in Vercel (and `.env.local` locally).
2. Run `supabase/migrations/20261222180000_storage_buckets.sql` once (creates the private `uploads` and `documents` buckets).
3. Sign up in the app, then make yourself admin in the Supabase SQL editor:
   `insert into public.staff (user_id, staff_role) select id, 'admin' from public.users where email = 'you@example.com';`
4. `npm test` runs the unit tests; `npm run smoke` runs the end-to-end check against a running app.

## Known limits (fine for now)

- Balance checks and the debit are separate steps, so two answers sent at the same moment can take a wallet slightly below zero. A SQL function that checks and debits in one transaction would fix this.
- Usage totals are summed in the API by paging through `usage_events`; move them into SQL views once traffic grows.
