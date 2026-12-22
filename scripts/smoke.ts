// End-to-end smoke test against a running app (local or a Vercel preview).
//
//   BASE_URL=http://localhost:3000 \
//   NEXT_PUBLIC_SUPABASE_URL=... NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=... \
//   SMOKE_EMAIL=test@example.com SMOKE_PASSWORD=... \
//   npm run smoke
//
// Or pass SMOKE_ACCESS_TOKEN instead of email + password. Use a test account:
// it creates and then deletes a conversation, and a non-tester account spends tokens.

const base = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");

async function getToken(): Promise<string> {
  if (process.env.SMOKE_ACCESS_TOKEN) return process.env.SMOKE_ACCESS_TOKEN;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const email = process.env.SMOKE_EMAIL;
  const password = process.env.SMOKE_PASSWORD;
  if (!url || !key || !email || !password) {
    throw new Error("Set SMOKE_ACCESS_TOKEN, or NEXT_PUBLIC_SUPABASE_URL, the publishable key, SMOKE_EMAIL and SMOKE_PASSWORD.");
  }
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const json = (await res.json()) as { access_token?: string; error_description?: string };
  if (!json.access_token) throw new Error(`Sign-in failed: ${json.error_description ?? res.status}`);
  return json.access_token;
}

let failures = 0;
async function step<T>(name: string, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    const out = await fn();
    console.log(`ok   ${name}`);
    return out;
  } catch (e) {
    failures++;
    console.log(`FAIL ${name}: ${(e as Error).message}`);
    return undefined;
  }
}

async function call(token: string | null, method: string, path: string, body?: unknown, expect = [200, 201, 204]) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!expect.includes(res.status)) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 300)}`);
  return { status: res.status, json };
}

const token = await getToken();

await step("signed-out requests get 401", () => call(null, "GET", "/api/me", undefined, [401]));
const me = await step("GET /api/me", () => call(token, "GET", "/api/me"));
console.log("     role:", me?.json?.data?.profile?.role, "balance:", me?.json?.data?.tokens?.balance);
await step("GET /api/packages", () => call(null, "GET", "/api/packages"));

const chat = await step("POST /api/chat (new conversation)", () =>
  call(token, "POST", "/api/chat", { message: "What is the VAT rate in Lebanon?" }, [200, 402]),
);
if (chat?.status === 402) {
  console.log("     no tokens left for this account (402) — buy or grant tokens, or use a tester account");
} else if (chat) {
  const conversationId: string = chat.json.data.conversation.id;
  const answerId: string = chat.json.data.assistantMessage.id;
  console.log("     answer:", String(chat.json.data.assistantMessage.content).slice(0, 80), "…");
  await step("POST /api/chat (follow-up)", () =>
    call(token, "POST", "/api/chat", { conversationId, message: "And for imports?" }),
  );
  await step("GET /api/conversations", () => call(token, "GET", "/api/conversations"));
  await step("PATCH /api/conversations/:id", () =>
    call(token, "PATCH", `/api/conversations/${conversationId}`, { title: "Smoke test" }),
  );
  await step("GET /api/conversations/:id", async () => {
    const r = await call(token, "GET", `/api/conversations/${conversationId}`);
    if (r.json.data.messages.length !== 4) throw new Error(`expected 4 messages, got ${r.json.data.messages.length}`);
    return r;
  });
  await step("PUT /api/messages/:id/feedback", () =>
    call(token, "PUT", `/api/messages/${answerId}/feedback`, { rating: "down", comment: "smoke test" }),
  );
  await step("DELETE /api/conversations/:id", () => call(token, "DELETE", `/api/conversations/${conversationId}`));
  await step("deleted conversation is gone", () =>
    call(token, "GET", `/api/conversations/${conversationId}`, undefined, [404]),
  );
}
await step("GET /api/tokens", () => call(token, "GET", "/api/tokens"));
await step("bad input gets 400", () => call(token, "POST", "/api/chat", { message: "" }, [400]));

console.log(failures ? `\n${failures} step(s) failed` : "\nall steps passed");
process.exit(failures ? 1 : 0);
