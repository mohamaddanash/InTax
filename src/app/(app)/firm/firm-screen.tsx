"use client";

import { Fragment, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { PageBody } from "@/components/app/app-shell";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  Empty,
  ErrorState,
  Loading,
  PageHeader,
  Stat,
  Table,
  Td,
  TextInput,
} from "@/components/ui";
import { api, useApi } from "@/lib/client/api";
import { dynamicKey } from "@/lib/i18n/messages";

type Member = {
  id: string;
  name: string;
  display_name: string | null;
  email: string;
  firm_role: string | null;
  monthly_token_limit: number | null;
  balance: number;
  usedThisMonth: number;
};
type FirmData = {
  firm: { id: string; name: string; city: string | null; owner_id: string; monthly_token_limit: number | null };
  isOwner: boolean;
  tokens?: { balance: number; allocatedToMembers: number; usedThisMonth: number };
  members?: Member[];
};
type Invitation = { id: string; email: string; allocated_tokens: number; status: string; expires_at: string; created_at: string };

export function FirmScreen() {
  const { me, t } = useApp();
  if (!me.firm) return <CreateFirm />;
  if (!me.firm.isOwner) {
    return (
      <PageBody>
        <PageHeader title={me.firm.name} />
        <Alert tone="info">{t("firm.employeeNote", { firm: me.firm.name })}</Alert>
      </PageBody>
    );
  }
  return <OwnerFirm />;
}

function CreateFirm() {
  const { t, errorText, refreshMe } = useApp();
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <PageBody>
      <PageHeader title={t("firm.createTitle")}>{t("firm.createIntro")}</PageHeader>
      <Card className="max-w-lg">
        <form
          className="flex flex-col gap-4 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            setBusy(true);
            setError(null);
            try {
              await api("/api/firms", { method: "POST", json: { name: name.trim(), city: city.trim() || undefined } });
              refreshMe();
            } catch (err) {
              setError(errorText(err));
              setBusy(false);
            }
          }}
        >
          {error ? <Alert>{error}</Alert> : null}
          <TextInput label={t("firm.name")} value={name} maxLength={160} required onChange={(e) => setName(e.target.value)} />
          <TextInput label={t("firm.city")} value={city} maxLength={120} onChange={(e) => setCity(e.target.value)} />
          <Button type="submit" variant="primary" busy={busy} disabled={!name.trim()}>
            {t("firm.create")}
          </Button>
        </form>
      </Card>
    </PageBody>
  );
}

function OwnerFirm() {
  const { me, t, errorText, formatNumber, refreshMe } = useApp();
  const data = useApi<FirmData>("/api/firm");
  const [openId, setOpenId] = useState<string | null>(null);

  if (data.loading && !data.data) {
    return (
      <PageBody>
        <Loading label={t("app.loading")} />
      </PageBody>
    );
  }
  if (!data.data) {
    return (
      <PageBody>
        <ErrorState
          message={data.error ? errorText(data.error) : t("error.loadFailed")}
          onRetry={data.reload}
          retryLabel={t("app.retry")}
        />
      </PageBody>
    );
  }

  const { firm, tokens, members = [] } = data.data;
  const reload = () => {
    data.reload();
    refreshMe();
  };

  return (
    <PageBody>
      <PageHeader title={firm.name}>{t("firm.buyHint")}</PageHeader>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={t("firm.balance")} value={formatNumber(tokens?.balance ?? 0)} />
        <Stat label={t("firm.allocated")} value={formatNumber(tokens?.allocatedToMembers ?? 0)} />
        <Stat label={t("firm.usedThisMonth")} value={formatNumber(tokens?.usedThisMonth ?? 0)} />
      </div>

      <FirmDetails firm={firm} onSaved={reload} />

      <Card className="mt-8">
        <CardHeader title={`${t("firm.members")} (${formatNumber(members.length)})`} />
        {members.length === 0 ? (
          <Empty>—</Empty>
        ) : (
          <Table head={[t("firm.member"), t("firm.memberBalance"), t("firm.memberUsed"), t("firm.memberLimit"), ""]}>
            {members.map((m) => (
              <Fragment key={m.id}>
                <tr>
                  <Td>
                    <div className="font-medium" dir="auto">
                      {m.display_name || m.name}
                      {m.id === me.profile.id ? <span className="ms-1 text-xs text-zinc-500">({t("firm.you")})</span> : null}
                    </div>
                    <div className="text-xs text-zinc-500" dir="ltr">
                      {m.email}
                    </div>
                    {m.firm_role === "owner" ? (
                      <div className="mt-1">
                        <Badge tone="info">{t("firm.owner")}</Badge>
                      </div>
                    ) : null}
                  </Td>
                  <Td className="tabular-nums">{formatNumber(m.balance)}</Td>
                  <Td className="tabular-nums">{formatNumber(m.usedThisMonth)}</Td>
                  <Td className="tabular-nums">
                    {m.monthly_token_limit === null ? t("tokens.noLimit") : formatNumber(m.monthly_token_limit)}
                  </Td>
                  <Td className="text-end">
                    <Button size="sm" onClick={() => setOpenId(openId === m.id ? null : m.id)} aria-expanded={openId === m.id}>
                      {t("firm.manage")}
                    </Button>
                  </Td>
                </tr>
                {openId === m.id ? (
                  <tr>
                    <td colSpan={5} className="bg-zinc-50 px-4 py-4 dark:bg-zinc-900/50">
                      <MemberActions member={m} isSelf={m.id === me.profile.id} onChanged={reload} />
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </Table>
        )}
      </Card>

      <Invitations />
    </PageBody>
  );
}

function FirmDetails({ firm, onSaved }: { firm: FirmData["firm"]; onSaved: () => void }) {
  const { t, errorText } = useApp();
  const [name, setName] = useState(firm.name);
  const [city, setCity] = useState(firm.city ?? "");
  const [limit, setLimit] = useState(firm.monthly_token_limit === null ? "" : String(firm.monthly_token_limit));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  return (
    <Card className="mt-8">
      <CardHeader title={t("firm.details")} />
      <form
        className="grid gap-4 p-5 sm:grid-cols-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const parsed = limit.trim() === "" ? null : Number(limit);
          if (parsed !== null && (!Number.isInteger(parsed) || parsed < 0)) return;
          setBusy(true);
          setNotice(null);
          try {
            await api("/api/firm", {
              method: "PATCH",
              json: { name: name.trim(), city: city.trim() || null, monthlyTokenLimit: parsed },
            });
            setNotice({ tone: "success", text: t("app.saved") });
            onSaved();
          } catch (err) {
            setNotice({ tone: "error", text: errorText(err) });
          } finally {
            setBusy(false);
          }
        }}
      >
        {notice ? (
          <div className="sm:col-span-3">
            <Alert tone={notice.tone}>{notice.text}</Alert>
          </div>
        ) : null}
        <TextInput label={t("firm.name")} value={name} maxLength={160} required onChange={(e) => setName(e.target.value)} />
        <TextInput label={t("firm.city")} value={city} maxLength={120} onChange={(e) => setCity(e.target.value)} />
        <TextInput
          label={t("firm.monthlyLimit")}
          hint={t("firm.limitHint")}
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
        <div className="sm:col-span-3">
          <Button type="submit" variant="primary" busy={busy} disabled={!name.trim()}>
            {busy ? t("app.saving") : t("app.save")}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function MemberActions({ member, isSelf, onChanged }: { member: Member; isSelf: boolean; onChanged: () => void }) {
  const { t, errorText } = useApp();
  const [give, setGive] = useState("");
  const [cap, setCap] = useState(member.monthly_token_limit === null ? "" : String(member.monthly_token_limit));
  const [busy, setBusy] = useState<"give" | "cap" | "remove" | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function run(kind: "give" | "cap" | "remove", fn: () => Promise<unknown>): Promise<boolean> {
    setBusy(kind);
    setNotice(null);
    try {
      await fn();
      setNotice({ tone: "success", text: t("app.saved") });
      onChanged();
      return true;
    } catch (err) {
      setNotice({ tone: "error", text: errorText(err) });
      return false;
    } finally {
      setBusy(null);
    }
  }

  const giveNumber = Number(give);
  const giveValid = give.trim() !== "" && Number.isInteger(giveNumber) && giveNumber !== 0;
  const capNumber = cap.trim() === "" ? null : Number(cap);
  const capValid = capNumber === null || (Number.isInteger(capNumber) && capNumber >= 0);

  return (
    <div className="flex flex-col gap-4">
      {notice ? <Alert tone={notice.tone}>{notice.text}</Alert> : null}
      <div className="flex flex-wrap items-end gap-6">
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!giveValid) return;
            void run("give", () =>
              api("/api/firm/allocations", { method: "POST", json: { userId: member.id, tokens: giveNumber } }),
            ).then((ok) => {
              if (ok) setGive("");
            });
          }}
        >
          <TextInput
            label={t("firm.giveLabel")}
            type="number"
            step={1}
            inputMode="numeric"
            value={give}
            onChange={(e) => setGive(e.target.value)}
            className="w-56"
          />
          <Button type="submit" busy={busy === "give"} disabled={!giveValid}>
            {t("firm.give")}
          </Button>
        </form>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!capValid) return;
            void run("cap", () =>
              api(`/api/firm/employees/${member.id}`, { method: "PATCH", json: { monthlyTokenLimit: capNumber } }),
            );
          }}
        >
          <TextInput
            label={t("firm.capLabel")}
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            value={cap}
            onChange={(e) => setCap(e.target.value)}
            className="w-48"
          />
          <Button type="submit" busy={busy === "cap"} disabled={!capValid}>
            {t("firm.setCap")}
          </Button>
        </form>
        {!isSelf && member.firm_role !== "owner" ? (
          <Button
            variant="danger"
            busy={busy === "remove"}
            onClick={() => {
              if (!window.confirm(t("firm.removeConfirm", { name: member.display_name || member.name }))) return;
              void run("remove", () => api(`/api/firm/employees/${member.id}`, { method: "DELETE" }));
            }}
          >
            {t("firm.remove")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function Invitations() {
  const { t, errorText, formatDate, formatNumber } = useApp();
  const list = useApi<{ items: Invitation[] }>("/api/firm/invitations");
  const [email, setEmail] = useState("");
  const [tokens, setTokens] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ email: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);

  const tokenNumber = tokens.trim() === "" ? 0 : Number(tokens);
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && Number.isInteger(tokenNumber) && tokenNumber >= 0;

  return (
    <Card className="mt-8">
      <CardHeader title={t("firm.invitations")} />
      <form
        className="flex flex-wrap items-end gap-3 border-b border-zinc-200 p-5 dark:border-zinc-800"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid) return;
          setBusy(true);
          setError(null);
          setCreated(null);
          setCopied(false);
          try {
            const inv = await api<{ email: string; acceptUrl: string }>("/api/firm/invitations", {
              method: "POST",
              json: { email: email.trim(), allocatedTokens: tokenNumber || undefined },
            });
            setCreated({ email: inv.email, url: inv.acceptUrl });
            setEmail("");
            setTokens("");
            list.reload();
          } catch (err) {
            setError(errorText(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <TextInput
          label={t("firm.inviteEmail")}
          type="email"
          dir="ltr"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="min-w-56 flex-1"
        />
        <TextInput
          label={t("firm.inviteTokens")}
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={tokens}
          onChange={(e) => setTokens(e.target.value)}
          className="w-64"
        />
        <Button type="submit" variant="primary" busy={busy} disabled={!valid}>
          {t("firm.invite")}
        </Button>
        {error ? (
          <div className="w-full">
            <Alert>{error}</Alert>
          </div>
        ) : null}
        {created ? (
          <div className="w-full">
            <Alert tone="success">
              <p>{t("firm.inviteLink", { email: created.email })}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code dir="ltr" className="rounded bg-white/70 px-2 py-1 text-xs break-all dark:bg-black/30">
                  {created.url}
                </code>
                <Button
                  size="sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(created.url);
                      setCopied(true);
                    } catch {
                      setCopied(false);
                    }
                  }}
                >
                  {copied ? t("app.copied") : t("app.copy")}
                </Button>
              </div>
            </Alert>
          </div>
        ) : null}
      </form>
      {list.loading && !list.data ? (
        <Loading label={t("app.loading")} />
      ) : list.error && !list.data ? (
        <ErrorState message={errorText(list.error)} onRetry={list.reload} retryLabel={t("app.retry")} />
      ) : !list.data?.items.length ? (
        <Empty>{t("firm.noInvitations")}</Empty>
      ) : (
        <Table head={[t("firm.inviteEmail"), t("nav.tokens"), t("tokens.status"), ""]}>
          {list.data.items.map((inv) => {
            const statusKey = dynamicKey("firm.inv", inv.status);
            return (
              <tr key={inv.id}>
                <Td>
                  <span dir="ltr">{inv.email}</span>
                </Td>
                <Td className="tabular-nums">{formatNumber(inv.allocated_tokens)}</Td>
                <Td>
                  <Badge tone={inv.status === "accepted" ? "good" : inv.status === "pending" ? "warn" : "neutral"}>
                    {statusKey ? t(statusKey) : inv.status}
                  </Badge>
                  {inv.status === "pending" ? (
                    <div className="mt-1 text-xs text-zinc-500">{t("firm.expires", { date: formatDate(inv.expires_at) })}</div>
                  ) : null}
                </Td>
                <Td className="text-end">
                  {inv.status === "pending" ? (
                    <Button
                      size="sm"
                      variant="danger"
                      busy={revoking === inv.id}
                      onClick={async () => {
                        setRevoking(inv.id);
                        setError(null);
                        try {
                          await api(`/api/firm/invitations/${inv.id}`, { method: "DELETE" });
                          list.reload();
                        } catch (err) {
                          setError(errorText(err));
                        } finally {
                          setRevoking(null);
                        }
                      }}
                    >
                      {t("firm.revoke")}
                    </Button>
                  ) : null}
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </Card>
  );
}
