# InTax

AI tax advisor for Lebanon (Next.js App Router on Vercel, Supabase for Postgres, auth and pgvector).

- API reference and setup: [docs/API.md](docs/API.md)
- Environment variables: [.env.example](.env.example)
- Tests: `npm test` (unit), `npm run smoke` (end to end against a running app)

Answers are mocked for now behind `TaxAdvisor` in `src/lib/ai`.

## Screens

Signed out:

- `/signup`, `/login`, `/forgot-password`, `/reset-password`: email and password sign-in with Supabase Auth (server actions in `src/lib/auth/actions.ts`).
- `/auth/confirm`: where the links in Supabase's confirmation and reset emails land.

Signed in (`src/app/(app)`, in Arabic, English or French from `users.locale`, right to left for Arabic):

- `/dashboard`: the tax chat, with saved chats (search, rename, delete), file attachments, sources, and thumbs up or down on answers.
- `/files`: uploaded files, with download, delete and "ask about it".
- `/tokens`: balance, monthly use, packages to request, purchases and token history.
- `/firm`: create a firm; owners manage members (give tokens, monthly caps, remove) and invitations.
- `/invite/[token]`: where firm invitation links land.
- `/account`: name, language and plan.
- `/admin/...`: staff screens (English), shown by staff role: overview, usage, users, firms, sales, packages, feedback, tax documents and staff.

The screens call the JSON API in `src/app/api` from the browser (`src/lib/client/api.ts`); screen text is in `src/lib/i18n/messages.ts`.
`src/proxy.ts` sends signed-out visitors from the signed-in pages to `/login`, and signed-in visitors from the sign-in pages to `/dashboard`.

In Supabase > Authentication > URL Configuration, set the Site URL to the app's address and add `<app address>/auth/confirm` to the Redirect URLs, or the email links won't come back to the app.

---

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
