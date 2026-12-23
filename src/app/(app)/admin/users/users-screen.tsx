"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { Alert, Badge, Button, Card, CardHeader, Empty, ErrorState, Loading, PageHeader, SelectInput, Stat, Table, Td, TextInput } from "@/components/ui";
import { api, useApi } from "@/lib/client/api";
import { USER_ROLES } from "@/lib/api/roles";
import { adminError, fmt, parseOptionalInt } from "../admin-shell";

type UserRow = {
  id: string;
  name: string;
  display_name: string | null;
  email: string;
  role: string;
  firm_id: string | null;
  firm_role: string | null;
  locale: string;
  monthly_token_limit: number | null;
  created_at: string;
  balance: number;
};
type UserDetail = UserRow & {
  staffRole: string | null;
  tokens: { balance: number; usedThisMonth: number; monthlyLimit: number | null };
  purchases: { id: string; amount_paid: number; currency: string; tokens_granted: number; status: string; created_at: string }[];
  blocked: boolean;
  blockedUntil: string | null;
};

const PAGE = 50;

export function UsersScreen() {
  const { me } = useApp();
  const isSales = me.staffRole === "sales";
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [email, setEmail] = useState("");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      setQ(search.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(id);
  }, [search]);

  const params = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
  if (q) params.set("q", q);
  if (role) params.set("role", role);
  if (email) params.set("email", email);
  const list = useApi<{ items: UserRow[]; total: number }>(`/api/admin/users?${params}`);

  return (
    <>
      <PageHeader title="Users">
        {isSales ? "Customers you handle. Look up a new customer by their exact email." : "Everyone who has signed up."}
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <TextInput label="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} className="w-64" />
        <SelectInput
          label="Plan"
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setOffset(0);
          }}
          className="w-40"
        >
          <option value="">All</option>
          {USER_ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </SelectInput>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const value = new FormData(e.currentTarget).get("email");
            setEmail(typeof value === "string" ? value.trim() : "");
            setOffset(0);
          }}
        >
          <TextInput name="email" label="Exact email" type="email" className="w-64" />
          <Button type="submit">Look up</Button>
          {email ? (
            <Button variant="ghost" onClick={() => setEmail("")}>
              Clear
            </Button>
          ) : null}
        </form>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_28rem]">
        <Card>
          {list.loading && !list.data ? (
            <Loading label="Loading…" />
          ) : !list.data ? (
            <ErrorState message={list.error ? adminError(list.error) : "Couldn't load users."} onRetry={list.reload} />
          ) : list.data.items.length === 0 ? (
            <Empty>No users found.</Empty>
          ) : (
            <>
              <Table head={["User", "Plan", "Balance", "Joined"]}>
                {list.data.items.map((u) => (
                  <tr
                    key={u.id}
                    className={`cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900 ${selected === u.id ? "bg-emerald-50/60 dark:bg-emerald-950/30" : ""}`}
                    onClick={() => setSelected(u.id)}
                  >
                    <Td>
                      <button type="button" className="text-start font-medium hover:underline" onClick={() => setSelected(u.id)}>
                        {u.display_name || u.name}
                      </button>
                      <div className="text-xs text-zinc-500">{u.email}</div>
                    </Td>
                    <Td>
                      {u.role}
                      {u.firm_role ? <span className="text-xs text-zinc-500"> · firm {u.firm_role}</span> : null}
                    </Td>
                    <Td className="tabular-nums">{fmt.n(u.balance)}</Td>
                    <Td>{fmt.date(u.created_at)}</Td>
                  </tr>
                ))}
              </Table>
              <Pager offset={offset} total={list.data.total} page={PAGE} onChange={setOffset} />
            </>
          )}
        </Card>
        {selected ? <UserPanel id={selected} onChanged={list.reload} onClose={() => setSelected(null)} /> : null}
      </div>
    </>
  );
}

export function Pager({ offset, total, page, onChange }: { offset: number; total: number; page: number; onChange: (o: number) => void }) {
  if (total <= page) return null;
  return (
    <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-sm dark:border-zinc-800">
      <span className="text-zinc-500">
        {fmt.n(offset + 1)}–{fmt.n(Math.min(offset + page, total))} of {fmt.n(total)}
      </span>
      <div className="flex gap-2">
        <Button size="sm" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - page))}>
          Previous
        </Button>
        <Button size="sm" disabled={offset + page >= total} onClick={() => onChange(offset + page)}>
          Next
        </Button>
      </div>
    </div>
  );
}

function UserPanel({ id, onChanged, onClose }: { id: string; onChanged: () => void; onClose: () => void }) {
  const { me } = useApp();
  const isAdmin = me.staffRole === "admin";
  const detail = useApi<UserDetail>(`/api/admin/users/${id}`);
  const u = detail.data;

  return (
    <Card className="self-start">
      <CardHeader
        title={u ? u.display_name || u.name : "User"}
        action={
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        }
      >
        {u?.email}
      </CardHeader>
      {detail.loading && !u ? (
        <Loading label="Loading…" />
      ) : !u ? (
        <ErrorState message={detail.error ? adminError(detail.error) : "Couldn't load this user."} onRetry={detail.reload} />
      ) : (
        <div className="flex flex-col gap-5 p-5">
          <div className="flex flex-wrap gap-2">
            <Badge>{u.role}</Badge>
            {u.staffRole ? <Badge tone="info">staff: {u.staffRole}</Badge> : null}
            {u.blocked ? <Badge tone="bad">blocked</Badge> : null}
            <Badge>language: {u.locale}</Badge>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Balance" value={fmt.n(u.tokens.balance)} />
            <Stat label="Used this month" value={fmt.n(u.tokens.usedThisMonth)} hint={`Cap: ${u.tokens.monthlyLimit === null ? "none" : fmt.n(u.tokens.monthlyLimit)}`} />
          </div>
          {isAdmin ? (
            <AdminUserActions
              key={`${u.id}-${u.role}-${u.monthly_token_limit}-${u.name}-${u.blocked}`}
              user={u}
              isSelf={u.id === me.profile.id}
              onChanged={() => {
                detail.reload();
                onChanged();
              }}
            />
          ) : null}
          <div>
            <h3 className="mb-2 text-sm font-medium">Recent purchases</h3>
            {u.purchases.length === 0 ? (
              <p className="text-sm text-zinc-500">None yet.</p>
            ) : (
              <ul className="divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
                {u.purchases.map((p) => (
                  <li key={p.id} className="flex justify-between py-2">
                    <span>
                      {fmt.date(p.created_at)} · {fmt.n(p.tokens_granted)} tokens
                    </span>
                    <span>
                      {fmt.money(p.amount_paid, p.currency)} · {p.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

function AdminUserActions({ user, isSelf, onChanged }: { user: UserDetail; isSelf: boolean; onChanged: () => void }) {
  const [name, setName] = useState(user.name);
  const [role, setRole] = useState(user.role);
  const [limit, setLimit] = useState(user.monthly_token_limit === null ? "" : String(user.monthly_token_limit));
  const [delta, setDelta] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function run(kind: string, fn: () => Promise<unknown>, done: string) {
    setBusy(kind);
    setNotice(null);
    try {
      await fn();
      setNotice({ tone: "success", text: done });
      onChanged();
    } catch (err) {
      setNotice({ tone: "error", text: adminError(err) });
    } finally {
      setBusy(null);
    }
  }

  const parsedLimit = parseOptionalInt(limit);
  const deltaNumber = Number(delta);
  const deltaValid = delta.trim() !== "" && Number.isInteger(deltaNumber) && deltaNumber !== 0;

  return (
    <div className="flex flex-col gap-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
      {notice ? <Alert tone={notice.tone}>{notice.text}</Alert> : null}
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (parsedLimit === undefined) return;
          void run(
            "profile",
            () =>
              api(`/api/admin/users/${user.id}`, {
                method: "PATCH",
                json: { name: name.trim(), role, monthlyTokenLimit: parsedLimit },
              }),
            "Saved.",
          );
        }}
      >
        <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <SelectInput label="Plan" value={role} onChange={(e) => setRole(e.target.value)}>
          {USER_ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </SelectInput>
        <TextInput
          label="Monthly cap (empty for none)"
          type="number"
          min={0}
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
        <div className="flex items-end">
          <Button type="submit" variant="primary" busy={busy === "profile"} disabled={!name.trim() || parsedLimit === undefined}>
            Save changes
          </Button>
        </div>
      </form>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!deltaValid) return;
          void run(
            "tokens",
            () =>
              api(`/api/admin/users/${user.id}/tokens`, {
                method: "POST",
                json: { delta: deltaNumber, note: note.trim() || undefined },
              }).then(() => {
                setDelta("");
                setNote("");
              }),
            "Tokens adjusted.",
          );
        }}
      >
        <TextInput label="Add tokens (minus removes)" type="number" value={delta} onChange={(e) => setDelta(e.target.value)} className="w-44" />
        <TextInput label="Note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className="min-w-40 flex-1" />
        <Button type="submit" busy={busy === "tokens"} disabled={!deltaValid}>
          Adjust
        </Button>
      </form>
      {!isSelf ? (
        <div>
          <Button
            variant={user.blocked ? "secondary" : "danger"}
            busy={busy === "block"}
            onClick={() => {
              const next = !user.blocked;
              if (next && !window.confirm(`Block ${user.email}? They are signed out and can't sign in until unblocked.`)) return;
              void run(
                "block",
                () => api(`/api/admin/users/${user.id}`, { method: "PATCH", json: { blocked: next } }),
                next ? "Blocked." : "Unblocked.",
              );
            }}
          >
            {user.blocked ? "Unblock" : "Block account"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
