"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { Alert, Badge, Button, Card, CardHeader, Empty, ErrorState, Loading, PageHeader, Stat, Table, Td, TextInput } from "@/components/ui";
import { api, useApi } from "@/lib/client/api";
import { adminError, fmt, parseOptionalInt } from "../admin-shell";
import { Pager } from "../users/users-screen";

type FirmRow = { id: string; name: string; city: string | null; owner_id: string; monthly_token_limit: number | null; created_at: string; balance: number; members: number };
type Member = { id: string; name: string; display_name: string | null; email: string; firm_role: string | null; balance: number; usedThisMonth: number; monthly_token_limit: number | null };
type FirmDetail = FirmRow & { tokens: { balance: number; usedThisMonth: number }; members: Member[] };

const PAGE = 50;

export function FirmsScreen() {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      setQ(search.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(id);
  }, [search]);

  const list = useApi<{ items: FirmRow[]; total: number }>(
    `/api/admin/firms?limit=${PAGE}&offset=${offset}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
  );

  return (
    <>
      <PageHeader title="Firms">Firms with their shared balance and members.</PageHeader>
      <TextInput label="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} className="mb-4 w-64" />
      <div className="grid gap-6 xl:grid-cols-[1fr_28rem]">
        <Card>
          {list.loading && !list.data ? (
            <Loading label="Loading…" />
          ) : !list.data ? (
            <ErrorState message={list.error ? adminError(list.error) : "Couldn't load firms."} onRetry={list.reload} />
          ) : list.data.items.length === 0 ? (
            <Empty>No firms yet.</Empty>
          ) : (
            <>
              <Table head={["Firm", "Members", "Balance", "Monthly cap", "Created"]}>
                {list.data.items.map((f) => (
                  <tr
                    key={f.id}
                    onClick={() => setSelected(f.id)}
                    className={`cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900 ${selected === f.id ? "bg-emerald-50/60 dark:bg-emerald-950/30" : ""}`}
                  >
                    <Td>
                      <button type="button" className="text-start font-medium hover:underline" onClick={() => setSelected(f.id)}>
                        {f.name}
                      </button>
                      {f.city ? <div className="text-xs text-zinc-500">{f.city}</div> : null}
                    </Td>
                    <Td className="tabular-nums">{fmt.n(f.members)}</Td>
                    <Td className="tabular-nums">{fmt.n(f.balance)}</Td>
                    <Td className="tabular-nums">{f.monthly_token_limit === null ? "None" : fmt.n(f.monthly_token_limit)}</Td>
                    <Td>{fmt.date(f.created_at)}</Td>
                  </tr>
                ))}
              </Table>
              <Pager offset={offset} total={list.data.total} page={PAGE} onChange={setOffset} />
            </>
          )}
        </Card>
        {selected ? <FirmPanel id={selected} onChanged={list.reload} onClose={() => setSelected(null)} /> : null}
      </div>
    </>
  );
}

function FirmPanel({ id, onChanged, onClose }: { id: string; onChanged: () => void; onClose: () => void }) {
  const { me } = useApp();
  const detail = useApi<FirmDetail>(`/api/admin/firms/${id}`);
  const f = detail.data;
  return (
    <Card className="self-start">
      <CardHeader
        title={f?.name ?? "Firm"}
        action={
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        }
      />
      {detail.loading && !f ? (
        <Loading label="Loading…" />
      ) : !f ? (
        <ErrorState message={detail.error ? adminError(detail.error) : "Couldn't load this firm."} onRetry={detail.reload} />
      ) : (
        <div className="flex flex-col gap-5 p-5">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Firm balance" value={fmt.n(f.tokens.balance)} />
            <Stat label="Used this month" value={fmt.n(f.tokens.usedThisMonth)} />
          </div>
          {me.staffRole === "admin" ? (
            <FirmAdminActions
              key={`${f.id}-${f.name}-${f.city}-${f.monthly_token_limit}`}
              firm={f}
              onChanged={() => {
                detail.reload();
                onChanged();
              }}
            />
          ) : null}
          <div>
            <h3 className="mb-2 text-sm font-medium">Members ({fmt.n(f.members.length)})</h3>
            <ul className="divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
              {f.members.map((m) => (
                <li key={m.id} className="flex items-start justify-between gap-3 py-2">
                  <div>
                    <div className="font-medium">
                      {m.display_name || m.name} {m.firm_role === "owner" ? <Badge tone="info">owner</Badge> : null}
                    </div>
                    <div className="text-xs text-zinc-500">{m.email}</div>
                  </div>
                  <div className="text-end text-xs text-zinc-500 tabular-nums">
                    <div>{fmt.n(m.balance)} balance</div>
                    <div>{fmt.n(m.usedThisMonth)} this month</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Card>
  );
}

function FirmAdminActions({ firm, onChanged }: { firm: FirmDetail; onChanged: () => void }) {
  const [name, setName] = useState(firm.name);
  const [city, setCity] = useState(firm.city ?? "");
  const [limit, setLimit] = useState(firm.monthly_token_limit === null ? "" : String(firm.monthly_token_limit));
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
          if (parsedLimit === undefined || !name.trim()) return;
          void run(
            "save",
            () =>
              api(`/api/admin/firms/${firm.id}`, {
                method: "PATCH",
                json: { name: name.trim(), city: city.trim() || null, monthlyTokenLimit: parsedLimit },
              }),
            "Saved.",
          );
        }}
      >
        <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <TextInput label="City" value={city} onChange={(e) => setCity(e.target.value)} />
        <TextInput label="Monthly cap (empty for none)" type="number" min={0} value={limit} onChange={(e) => setLimit(e.target.value)} />
        <div className="flex items-end">
          <Button type="submit" variant="primary" busy={busy === "save"} disabled={!name.trim() || parsedLimit === undefined}>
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
              api(`/api/admin/firms/${firm.id}/tokens`, {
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
    </div>
  );
}
