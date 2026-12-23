"use client";

import { Fragment, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { Alert, Badge, Button, Card, CardHeader, Empty, ErrorState, Loading, PageHeader, SelectInput, Table, Td, TextInput } from "@/components/ui";
import { PACKAGE_AUDIENCES } from "@/lib/api/roles";
import { api, useApi } from "@/lib/client/api";
import { adminError, fmt, parseOptionalInt } from "../admin-shell";

type Pkg = {
  id: string;
  name: string;
  audience: string;
  price: number;
  currency: string;
  tokens: number;
  max_seats: number | null;
  is_active: boolean;
  created_at: string;
};

export function PackagesScreen() {
  const { me } = useApp();
  const isAdmin = me.staffRole === "admin";
  const list = useApi<{ items: Pkg[] }>("/api/admin/packages");
  const [editing, setEditing] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function act(id: string, fn: () => Promise<unknown>, done: string) {
    setBusy(id);
    setNotice(null);
    try {
      await fn();
      setNotice({ tone: "success", text: done });
      list.reload();
    } catch (err) {
      setNotice({ tone: "error", text: adminError(err) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Packages"
        action={
          isAdmin && !creating ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
              New package
            </Button>
          ) : null
        }
      >
        What customers can buy. Only active packages show on the Tokens page.
        {isAdmin ? null : " Only admins can change them."}
      </PageHeader>
      {creating ? (
        <Card className="mb-6">
          <CardHeader title="New package" />
          <PackageForm
            submitLabel="Create package"
            onCancel={() => setCreating(false)}
            onSubmit={async (values) => {
              await api("/api/admin/packages", { method: "POST", json: values });
              setCreating(false);
              setNotice({ tone: "success", text: "Package created." });
              list.reload();
            }}
          />
        </Card>
      ) : null}
      {notice ? (
        <div className="mb-4">
          <Alert tone={notice.tone}>{notice.text}</Alert>
        </div>
      ) : null}
      <Card>
        {list.loading && !list.data ? (
          <Loading label="Loading…" />
        ) : !list.data ? (
          <ErrorState message={list.error ? adminError(list.error) : "Couldn't load packages."} onRetry={list.reload} />
        ) : list.data.items.length === 0 ? (
          <Empty>No packages yet.</Empty>
        ) : (
          <Table head={["Package", "For", "Price", "Tokens", "Seats", "Status", ""]}>
            {list.data.items.map((p) => (
              <Fragment key={p.id}>
                <tr>
                  <Td className="font-medium">{p.name}</Td>
                  <Td>{p.audience}</Td>
                  <Td className="tabular-nums">{fmt.money(p.price, p.currency)}</Td>
                  <Td className="tabular-nums">{fmt.n(p.tokens)}</Td>
                  <Td className="tabular-nums">{p.max_seats ?? "—"}</Td>
                  <Td>{p.is_active ? <Badge tone="good">active</Badge> : <Badge>off</Badge>}</Td>
                  <Td>
                    {isAdmin ? (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button size="sm" onClick={() => setEditing(editing === p.id ? null : p.id)}>
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          disabled={busy === p.id}
                          onClick={() =>
                            void act(
                              p.id,
                              () => api(`/api/admin/packages/${p.id}`, { method: "PATCH", json: { isActive: !p.is_active } }),
                              p.is_active ? "Package turned off." : "Package turned on.",
                            )
                          }
                        >
                          {p.is_active ? "Turn off" : "Turn on"}
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busy === p.id}
                          onClick={() => {
                            if (!window.confirm(`Delete "${p.name}"? If anyone bought it, it's turned off instead.`)) return;
                            void act(
                              p.id,
                              async () => {
                                const res = await api<{ deactivated?: boolean } | undefined>(`/api/admin/packages/${p.id}`, {
                                  method: "DELETE",
                                });
                                if (res?.deactivated) throw new Error("It has purchases, so it was turned off instead of deleted.");
                              },
                              "Package deleted.",
                            ).finally(() => list.reload());
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    ) : null}
                  </Td>
                </tr>
                {editing === p.id ? (
                  <tr>
                    <td colSpan={7} className="bg-zinc-50 dark:bg-zinc-900/50">
                      <PackageForm
                        initial={p}
                        submitLabel="Save changes"
                        onCancel={() => setEditing(null)}
                        onSubmit={async (values) => {
                          await api(`/api/admin/packages/${p.id}`, { method: "PATCH", json: values });
                          setEditing(null);
                          setNotice({ tone: "success", text: "Package saved." });
                          list.reload();
                        }}
                      />
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}

type PackageValues = {
  name: string;
  audience: string;
  price: number;
  tokens: number;
  currency: string;
  maxSeats: number | null;
  isActive: boolean;
};

function PackageForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Pkg;
  submitLabel: string;
  onSubmit: (v: PackageValues) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [audience, setAudience] = useState(initial?.audience ?? "user");
  const [price, setPrice] = useState(initial ? String(initial.price) : "");
  const [currency, setCurrency] = useState(initial?.currency ?? "USD");
  const [tokens, setTokens] = useState(initial ? String(initial.tokens) : "");
  const [seats, setSeats] = useState(initial?.max_seats ? String(initial.max_seats) : "");
  const [active, setActive] = useState(initial?.is_active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const priceNumber = Number(price);
  const tokensNumber = Number(tokens);
  const seatsNumber = parseOptionalInt(seats, 1);
  const valid =
    name.trim() !== "" &&
    price.trim() !== "" &&
    priceNumber >= 0 &&
    Number.isInteger(tokensNumber) &&
    tokensNumber >= 1 &&
    /^[A-Za-z]{3}$/.test(currency) &&
    seatsNumber !== undefined;

  return (
    <form
      className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid || seatsNumber === undefined) return;
        setBusy(true);
        setError(null);
        try {
          await onSubmit({
            name: name.trim(),
            audience,
            price: priceNumber,
            tokens: tokensNumber,
            currency: currency.toUpperCase(),
            maxSeats: seatsNumber,
            isActive: active,
          });
        } catch (err) {
          setError(adminError(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      {error ? (
        <div className="sm:col-span-2 lg:col-span-4">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      <TextInput label="Name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      <SelectInput label="For" value={audience} onChange={(e) => setAudience(e.target.value)}>
        {PACKAGE_AUDIENCES.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </SelectInput>
      <TextInput label="Price" type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
      <TextInput label="Currency" value={currency} maxLength={3} onChange={(e) => setCurrency(e.target.value)} />
      <TextInput label="Tokens" type="number" min={1} step={1} value={tokens} onChange={(e) => setTokens(e.target.value)} />
      <TextInput label="Max seats (firms, optional)" type="number" min={1} step={1} value={seats} onChange={(e) => setSeats(e.target.value)} />
      <label className="flex items-center gap-2 self-end pb-2 text-sm">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-4" />
        Active (on sale)
      </label>
      <div className="flex items-end gap-2">
        <Button type="submit" variant="primary" busy={busy} disabled={!valid}>
          {submitLabel}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
