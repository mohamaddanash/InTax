"use client";

import { useState } from "react";
import { useApp } from "@/components/app/app-context";
import { Alert, Button, Card, CardHeader, Empty, ErrorState, Loading, PageHeader, SelectInput, Table, Td, TextInput } from "@/components/ui";
import { STAFF_ROLES } from "@/lib/api/roles";
import { api, useApi } from "@/lib/client/api";
import { adminError, fmt } from "../admin-shell";

type StaffRow = { user_id: string; staff_role: string; created_at: string; name: string | null; email: string | null };

const ROLE_HELP: Record<string, string> = {
  admin: "everything",
  sales: "their customers and sales",
  data: "tax documents and feedback",
  analytics: "usage, users, firms and feedback",
};

export function StaffScreen() {
  const { me } = useApp();
  const list = useApi<{ items: StaffRow[] }>("/api/admin/staff");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("sales");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function act(key: string, fn: () => Promise<unknown>, done: string) {
    setBusy(key);
    setNotice(null);
    try {
      await fn();
      setNotice({ tone: "success", text: done });
      list.reload();
      return true;
    } catch (err) {
      setNotice({ tone: "error", text: adminError(err) });
      return false;
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader title="Staff">
        Who works on InTax and what they can open. Admin: {ROLE_HELP.admin}; sales: {ROLE_HELP.sales}; data: {ROLE_HELP.data};
        analytics: {ROLE_HELP.analytics}.
      </PageHeader>
      {notice ? (
        <div className="mb-4">
          <Alert tone={notice.tone}>{notice.text}</Alert>
        </div>
      ) : null}
      <Card className="mb-6">
        <CardHeader title="Add a staff member">They need an InTax account first.</CardHeader>
        <form
          className="flex flex-wrap items-end gap-3 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            const value = email.trim();
            if (!value) return;
            const ok = await act("add", () => api("/api/admin/staff", { method: "POST", json: { email: value, staffRole: role } }), `${value} added as ${role}.`);
            if (ok) setEmail("");
          }}
        >
          <TextInput label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-72" />
          <SelectInput label="Role" value={role} onChange={(e) => setRole(e.target.value)} className="w-40">
            {STAFF_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </SelectInput>
          <Button type="submit" variant="primary" busy={busy === "add"} disabled={!email.trim()}>
            Add
          </Button>
        </form>
      </Card>
      <Card>
        {list.loading && !list.data ? (
          <Loading label="Loading…" />
        ) : !list.data ? (
          <ErrorState message={list.error ? adminError(list.error) : "Couldn't load staff."} onRetry={list.reload} />
        ) : list.data.items.length === 0 ? (
          <Empty>No staff yet.</Empty>
        ) : (
          <Table head={["Person", "Role", "Since", ""]}>
            {list.data.items.map((s) => (
              <tr key={s.user_id}>
                <Td>
                  <div className="font-medium">
                    {s.name ?? "—"} {s.user_id === me.profile.id ? <span className="text-xs text-zinc-500">(you)</span> : null}
                  </div>
                  <div className="text-xs text-zinc-500">{s.email}</div>
                </Td>
                <Td>
                  <label className="sr-only" htmlFor={`role-${s.user_id}`}>
                    Role for {s.email}
                  </label>
                  <select
                    id={`role-${s.user_id}`}
                    value={s.staff_role}
                    disabled={busy === s.user_id}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (s.user_id === me.profile.id && next !== "admin" && !window.confirm("Change your own role? You'll lose admin access.")) return;
                      void act(
                        s.user_id,
                        () => api(`/api/admin/staff/${s.user_id}`, { method: "PATCH", json: { staffRole: next } }),
                        `Role changed to ${next}.`,
                      );
                    }}
                    className="h-8 rounded-lg border border-zinc-300 bg-white px-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                  >
                    {STAFF_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </Td>
                <Td>{fmt.date(s.created_at)}</Td>
                <Td className="text-end">
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={busy === s.user_id}
                    onClick={() => {
                      if (!window.confirm(`Remove ${s.email ?? "this person"} from staff? Their account stays.`)) return;
                      void act(s.user_id, () => api(`/api/admin/staff/${s.user_id}`, { method: "DELETE" }), "Removed from staff.");
                    }}
                  >
                    Remove
                  </Button>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
