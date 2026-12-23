"use client";

import { useState } from "react";
import { Alert, Badge, Button, Card, CardHeader, Empty, ErrorState, Loading, PageHeader, SelectInput, Table, Td, TextArea, TextInput } from "@/components/ui";
import { canMove, PURCHASE_STATUSES, type PurchaseStatus } from "@/lib/api/roles";
import { api, useApi } from "@/lib/client/api";
import { adminError, fmt } from "../admin-shell";
import { Pager } from "../users/users-screen";

type Purchase = {
  id: string;
  amount_paid: number;
  currency: string;
  tokens_granted: number;
  status: string;
  notes: string | null;
  created_at: string;
  paid_at: string | null;
  firm_id: string | null;
  sales_staff_id: string | null;
  packages: { name: string; audience: string } | null;
  users: { name: string; email: string } | null;
};
type Pkg = { id: string; name: string; audience: string; price: number; currency: string; tokens: number; is_active: boolean };

const PAGE = 50;
const ACTIONS: { to: PurchaseStatus; label: string; confirm?: string; variant: "primary" | "secondary" | "danger" }[] = [
  { to: "paid", label: "Mark paid", confirm: "Mark this purchase paid? Its tokens are added to the buyer's wallet.", variant: "primary" },
  { to: "cancelled", label: "Cancel", variant: "secondary" },
  { to: "refunded", label: "Refund", confirm: "Mark this purchase refunded? Its tokens are taken back from the wallet.", variant: "danger" },
  { to: "pending", label: "Reopen", variant: "secondary" },
];

export function SalesScreen() {
  const [status, setStatus] = useState("");
  const [offset, setOffset] = useState(0);
  const list = useApi<{ items: Purchase[]; total: number }>(
    `/api/admin/purchases?limit=${PAGE}&offset=${offset}${status ? `&status=${status}` : ""}`,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function move(p: Purchase, action: (typeof ACTIONS)[number]) {
    if (action.confirm && !window.confirm(action.confirm)) return;
    setBusy(p.id);
    setNotice(null);
    try {
      await api(`/api/admin/purchases/${p.id}`, { method: "PATCH", json: { status: action.to } });
      setNotice({ tone: "success", text: `Purchase marked ${action.to}.` });
      list.reload();
    } catch (err) {
      setNotice({ tone: "error", text: adminError(err) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader title="Sales">
        Purchases and requests. Marking one paid adds its tokens; refunding takes them back. No money moves in InTax itself.
      </PageHeader>
      <RecordSale onRecorded={list.reload} />
      <div className="mt-6 mb-4 flex items-end gap-3">
        <SelectInput
          label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setOffset(0);
          }}
          className="w-44"
        >
          <option value="">All</option>
          {PURCHASE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </SelectInput>
      </div>
      {notice ? (
        <div className="mb-4">
          <Alert tone={notice.tone}>{notice.text}</Alert>
        </div>
      ) : null}
      <Card>
        {list.loading && !list.data ? (
          <Loading label="Loading…" />
        ) : !list.data ? (
          <ErrorState message={list.error ? adminError(list.error) : "Couldn't load purchases."} onRetry={list.reload} />
        ) : list.data.items.length === 0 ? (
          <Empty>No purchases.</Empty>
        ) : (
          <>
            <Table head={["Date", "Buyer", "Package", "Tokens", "Amount", "Status", ""]}>
              {list.data.items.map((p) => (
                <tr key={p.id}>
                  <Td>{fmt.date(p.created_at)}</Td>
                  <Td>
                    <div className="font-medium">{p.users?.name ?? "—"}</div>
                    <div className="text-xs text-zinc-500">{p.users?.email}</div>
                  </Td>
                  <Td>
                    {p.packages?.name ?? "—"}
                    {p.firm_id ? <span className="text-xs text-zinc-500"> · firm</span> : null}
                    {p.notes ? <div className="max-w-56 truncate text-xs text-zinc-500" title={p.notes}>{p.notes}</div> : null}
                  </Td>
                  <Td className="tabular-nums">{fmt.n(p.tokens_granted)}</Td>
                  <Td className="tabular-nums">{fmt.money(p.amount_paid, p.currency)}</Td>
                  <Td>
                    <Badge tone={p.status === "paid" ? "good" : p.status === "pending" ? "warn" : p.status === "refunded" ? "bad" : "neutral"}>
                      {p.status}
                    </Badge>
                    {p.paid_at ? <div className="mt-1 text-xs text-zinc-500">paid {fmt.date(p.paid_at)}</div> : null}
                  </Td>
                  <Td>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {ACTIONS.filter((a) => canMove(p.status, a.to)).map((a) => (
                        <Button key={a.to} size="sm" variant={a.variant} disabled={busy === p.id} onClick={() => void move(p, a)}>
                          {a.label}
                        </Button>
                      ))}
                    </div>
                  </Td>
                </tr>
              ))}
            </Table>
            <Pager offset={offset} total={list.data.total} page={PAGE} onChange={setOffset} />
          </>
        )}
      </Card>
    </>
  );
}

function RecordSale({ onRecorded }: { onRecorded: () => void }) {
  const packages = useApi<{ items: Pkg[] }>("/api/admin/packages");
  const [open, setOpen] = useState(false);
  const [packageId, setPackageId] = useState("");
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("");
  const [paid, setPaid] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const active = (packages.data?.items ?? []).filter((p) => p.is_active);
  const pkg = active.find((p) => p.id === packageId);
  const amountNumber = amount.trim() === "" ? undefined : Number(amount);
  const valid = Boolean(pkg) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && (amountNumber === undefined || amountNumber >= 0);

  if (!open) {
    return (
      <Button variant="primary" onClick={() => setOpen(true)}>
        Record a sale
      </Button>
    );
  }

  return (
    <Card>
      <CardHeader
        title="Record a sale"
        action={
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
            Close
          </Button>
        }
      >
        The customer must have signed up. Firm packages go to the customer&apos;s firm.
      </CardHeader>
      <form
        className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid || !pkg) return;
          if (paid && !window.confirm(`Record this as paid? ${fmt.n(pkg.tokens)} tokens are added to ${email.trim()} right away.`)) return;
          setBusy(true);
          setNotice(null);
          try {
            await api("/api/admin/purchases", {
              method: "POST",
              json: {
                packageId: pkg.id,
                buyerEmail: email.trim(),
                ...(amountNumber !== undefined ? { amountPaid: amountNumber } : {}),
                status: paid ? "paid" : "pending",
                notes: notes.trim() || undefined,
              },
            });
            setNotice({ tone: "success", text: "Sale recorded." });
            setEmail("");
            setAmount("");
            setNotes("");
            setPaid(false);
            onRecorded();
          } catch (err) {
            setNotice({ tone: "error", text: adminError(err) });
          } finally {
            setBusy(false);
          }
        }}
      >
        {notice ? (
          <div className="sm:col-span-2 lg:col-span-4">
            <Alert tone={notice.tone}>{notice.text}</Alert>
          </div>
        ) : null}
        <SelectInput label="Package" value={packageId} onChange={(e) => setPackageId(e.target.value)}>
          <option value="">Choose…</option>
          {active.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.audience}, {fmt.n(p.tokens)} tokens, {fmt.money(p.price, p.currency)})
            </option>
          ))}
        </SelectInput>
        <TextInput label="Customer email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextInput
          label={`Amount paid${pkg ? ` (default ${fmt.money(pkg.price, pkg.currency)})` : ""}`}
          type="number"
          min={0}
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <SelectInput label="Status" value={paid ? "paid" : "pending"} onChange={(e) => setPaid(e.target.value === "paid")}>
          <option value="pending">Pending (not paid yet)</option>
          <option value="paid">Paid (adds tokens now)</option>
        </SelectInput>
        <TextArea label="Notes" rows={2} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} className="sm:col-span-2 lg:col-span-3" />
        <div className="flex items-end">
          <Button type="submit" variant="primary" busy={busy} disabled={!valid}>
            Record sale
          </Button>
        </div>
      </form>
    </Card>
  );
}
