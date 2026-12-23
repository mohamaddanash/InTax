"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useApp } from "@/components/app/app-context";
import { Alert, Button, Spinner } from "@/components/ui";
import { api, toClientError, useApi } from "@/lib/client/api";
import { limitReason } from "@/lib/client/errors";
import { UPLOAD_ACCEPT } from "@/lib/client/files";
import type { MessageKey } from "@/lib/i18n/messages";

type Citation = { id: string; chunk_id: string; cited_text: string; position: number };
type Rating = { rating: string; comment: string | null } | null;

type ChatMessage = {
  id: string;
  role: string;
  content: string;
  input_type?: string | null;
  upload_id?: string | null;
  confidence?: string | null;
  model?: string | null;
  created_at: string;
  citations: Citation[];
  feedback: Rating;
  /** Tokens for an answer just received in this session. */
  usage?: { tokens: number; charged: boolean };
  pending?: boolean;
};

type ConversationSummary = { id: string; title: string; created_at: string; updated_at: string };
type ConversationDetail = ConversationSummary & { messages: ChatMessage[] };

type ChatResponse = {
  conversation: { id: string; title: string };
  userMessage: Omit<ChatMessage, "citations" | "feedback">;
  assistantMessage: Omit<ChatMessage, "feedback">;
  usage: { tokens: number; charged: boolean; balance: number };
};

type Thread = {
  id: string | null;
  title: string;
  messages: ChatMessage[];
  /** "new" when it started on the blank screen in this visit, so it stays shown while the address catches up. */
  origin: "new" | "loaded";
  status: "ready" | "error";
  error?: string;
};

const BLANK: Thread = { id: null, title: "", messages: [], origin: "new", status: "ready" };

export function ChatScreen() {
  const { t, me, errorText, refreshMe } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const conversationId = params.get("c");
  const uploadFromLink = params.get("upload");

  const [thread, setThread] = useState<Thread>(BLANK);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<{ text: string; outOfTokens: boolean } | null>(null);
  const [draft, setDraft] = useState("");
  const [upload, setUpload] = useState<{ id: string; name: string } | null>(
    uploadFromLink ? { id: uploadFromLink, name: t("chat.fileReady") } : null,
  );
  const [uploading, setUploading] = useState(false);
  const [showList, setShowList] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");

  // Debounced search of saved chats.
  useEffect(() => {
    const id = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);
  const list = useApi<{ items: ConversationSummary[]; total: number }>(
    `/api/conversations?limit=50${query ? `&q=${encodeURIComponent(query)}` : ""}`,
  );

  // Load a saved chat when the address names one we don't have.
  useEffect(() => {
    if (!conversationId || thread.id === conversationId) return;
    let alive = true;
    api<ConversationDetail>(`/api/conversations/${encodeURIComponent(conversationId)}`).then(
      (d) => {
        if (alive) setThread({ id: d.id, title: d.title, messages: d.messages, origin: "loaded", status: "ready" });
      },
      (err) => {
        if (alive) {
          const e = toClientError(err);
          setThread({
            id: conversationId,
            title: "",
            messages: [],
            origin: "loaded",
            status: "error",
            error: e.status === 404 ? t("chat.notFound") : errorText(e),
          });
        }
      },
    );
    return () => {
      alive = false;
    };
  }, [conversationId, thread.id, t, errorText]);

  const loadingThread = Boolean(conversationId) && thread.id !== conversationId;
  const shown: Thread = conversationId
    ? thread.id === conversationId
      ? thread
      : BLANK
    : thread.origin === "new"
      ? thread
      : BLANK;

  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [shown.messages.length, sending]);

  function startNew() {
    setThread(BLANK);
    setSendError(null);
    setShowList(false);
    router.push("/dashboard");
  }

  function openChat(id: string) {
    setSendError(null);
    setShowList(false);
    router.push(`/dashboard?c=${id}`);
  }

  async function attach(file: File) {
    setUploading(true);
    setSendError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const saved = await api<{ id: string; name: string }>("/api/uploads", { method: "POST", body: form });
      setUpload({ id: saved.id, name: saved.name || file.name });
    } catch (err) {
      setSendError({ text: errorText(err), outOfTokens: false });
    } finally {
      setUploading(false);
    }
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || sending || uploading) return;
    const base = shown;
    const attached = upload;
    const temp: ChatMessage = {
      id: `pending-${Date.now()}`,
      role: "user",
      content: message,
      input_type: attached ? "document" : "text",
      upload_id: attached?.id ?? null,
      created_at: new Date().toISOString(),
      citations: [],
      feedback: null,
      pending: true,
    };
    setSending(true);
    setSendError(null);
    setDraft("");
    setThread({ ...base, messages: [...base.messages, temp] });
    try {
      const res = await api<ChatResponse>("/api/chat", {
        method: "POST",
        json: { message, conversationId: base.id ?? undefined, uploadId: attached?.id ?? undefined },
      });
      setThread({
        id: res.conversation.id,
        title: res.conversation.title,
        origin: base.id ? base.origin : "new",
        status: "ready",
        messages: [
          ...base.messages,
          { ...res.userMessage, citations: [], feedback: null },
          { ...res.assistantMessage, feedback: null, usage: { tokens: res.usage.tokens, charged: res.usage.charged } },
        ],
      });
      setUpload(null);
      if (!base.id || uploadFromLink) router.replace(`/dashboard?c=${res.conversation.id}`, { scroll: false });
      list.reload();
      refreshMe();
    } catch (err) {
      const e = toClientError(err);
      setDraft(message);
      setSendError({ text: errorText(e), outOfTokens: limitReason(e) !== null });
      const rawId = e.details?.conversationId;
      const savedId = typeof rawId === "string" ? rawId : null;
      if (savedId && !base.id) {
        // The question was saved before the answer failed; open that chat.
        setThread({ ...BLANK, origin: "loaded" });
        router.replace(`/dashboard?c=${savedId}`, { scroll: false });
        list.reload();
      } else {
        setThread({ ...base });
      }
    } finally {
      setSending(false);
    }
  }

  function updateMessage(id: string, patch: Partial<ChatMessage>) {
    setThread((th) => ({ ...th, messages: th.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));
  }

  const firstName = (me.profile.display_name || me.profile.name || "").split(/[\s(]/)[0];

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 gap-0 md:gap-4 md:px-4 md:py-4">
      <ChatList
        open={showList}
        onClose={() => setShowList(false)}
        activeId={conversationId}
        items={list.data?.items}
        loading={list.loading && !list.data}
        error={list.error ? errorText(list.error) : null}
        onRetry={list.reload}
        search={search}
        onSearch={setSearch}
        searching={Boolean(query)}
        onNew={startNew}
        onOpen={openChat}
        onRenamed={(id, title) => {
          list.setData((d) => (d ? { ...d, items: d.items.map((c) => (c.id === id ? { ...c, title } : c)) } : d));
          if (thread.id === id) setThread((th) => ({ ...th, title }));
        }}
        onDeleted={(id) => {
          list.setData((d) => (d ? { ...d, items: d.items.filter((c) => c.id !== id) } : d));
          if (conversationId === id) startNew();
        }}
      />

      <section className="flex min-h-[calc(100dvh-7rem)] min-w-0 flex-1 flex-col bg-white md:min-h-[calc(100dvh-5.5rem)] md:rounded-2xl md:border md:border-zinc-200 dark:bg-zinc-950 md:dark:border-zinc-800">
        <div className="flex items-center gap-2 border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
          <Button size="sm" variant="ghost" className="md:hidden" onClick={() => setShowList(true)}>
            {t("chat.showChats")}
          </Button>
          <h1 className="min-w-0 flex-1 truncate font-medium" dir="auto">
            {shown.title || t("chat.new")}
          </h1>
          {shown.id ? (
            <Button size="sm" variant="secondary" onClick={startNew}>
              {t("chat.new")}
            </Button>
          ) : null}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-6">
          {loadingThread ? (
            <div role="status" className="flex items-center gap-2 text-sm text-zinc-500">
              <Spinner /> {t("app.loading")}
            </div>
          ) : shown.status === "error" ? (
            <Alert>{shown.error}</Alert>
          ) : shown.messages.length === 0 ? (
            <Welcome name={firstName} onPick={(q) => setDraft(q)} />
          ) : (
            <ol className="mx-auto flex max-w-3xl flex-col gap-6">
              {shown.messages.map((m) => (
                <li key={m.id}>
                  {m.role === "assistant" ? (
                    <Answer message={m} onFeedback={(feedback) => updateMessage(m.id, { feedback })} />
                  ) : (
                    <Question message={m} />
                  )}
                </li>
              ))}
              {sending ? (
                <li role="status" className="flex items-center gap-2 text-sm text-zinc-500">
                  <Spinner /> {t("chat.thinking")}
                </li>
              ) : null}
            </ol>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="border-t border-zinc-200 p-3 sm:p-4 dark:border-zinc-800">
          <div className="mx-auto flex max-w-3xl flex-col gap-2">
            {sendError ? (
              <Alert>
                {sendError.text}{" "}
                {sendError.outOfTokens ? (
                  <Link href="/tokens" className="font-medium underline">
                    {t("chat.seePackages")}
                  </Link>
                ) : null}
              </Alert>
            ) : null}
            {upload || uploading ? (
              <div className="flex items-center gap-2 text-sm">
                {uploading ? (
                  <span className="flex items-center gap-2 text-zinc-500">
                    <Spinner /> {t("chat.uploading")}
                  </span>
                ) : upload ? (
                  <span className="inline-flex items-center gap-2 rounded-full bg-zinc-100 px-3 py-1 dark:bg-zinc-800">
                    <PaperclipIcon />
                    <span className="max-w-60 truncate" dir="auto">
                      {upload.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setUpload(null)}
                      className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                      aria-label={t("chat.removeFile")}
                    >
                      ×
                    </button>
                  </span>
                ) : null}
              </div>
            ) : null}
            <Composer
              value={draft}
              onChange={setDraft}
              onSend={() => void send(draft)}
              onAttach={(f) => void attach(f)}
              disabled={sending || uploading || loadingThread || shown.status === "error"}
              labels={{ placeholder: t("chat.placeholder"), send: t("chat.send"), attach: t("chat.attach") }}
            />
          </div>
        </div>
      </section>
    </div>
  );
}

function Welcome({ name, onPick }: { name: string; onPick: (q: string) => void }) {
  const { t } = useApp();
  const examples: MessageKey[] = ["chat.example1", "chat.example2", "chat.example3"];
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center py-10 text-center">
      <h2 className="text-2xl font-semibold">{t("chat.greeting", { name: name || "" }).replace(/\s+,/, ",")}</h2>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">{t("chat.intro")}</p>
      <div className="mt-8 grid w-full gap-2 sm:grid-cols-3">
        {examples.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => onPick(t(k))}
            className="rounded-xl border border-zinc-200 px-4 py-3 text-start text-sm hover:border-emerald-600 hover:bg-emerald-50/50 dark:border-zinc-800 dark:hover:bg-emerald-950/30"
          >
            {t(k)}
          </button>
        ))}
      </div>
    </div>
  );
}

function Question({ message }: { message: ChatMessage }) {
  const { t } = useApp();
  return (
    <div className="flex flex-col items-end gap-1">
      <div
        dir="auto"
        className={`max-w-[85%] rounded-2xl bg-emerald-700 px-4 py-2.5 whitespace-pre-wrap text-white ${message.pending ? "opacity-80" : ""}`}
      >
        {message.content}
      </div>
      {message.upload_id ? (
        <span className="flex items-center gap-1 text-xs text-zinc-500">
          <PaperclipIcon /> {t("chat.withFile")}
        </span>
      ) : null}
    </div>
  );
}

function Answer({ message, onFeedback }: { message: ChatMessage; onFeedback: (f: Rating) => void }) {
  const { t, formatNumber } = useApp();
  const isSample = (message.model ?? "").startsWith("mock");
  return (
    <div className="flex flex-col gap-2">
      <div className="text-xs font-medium text-zinc-500">{t("chat.assistant")}</div>
      <div dir="auto" className="leading-relaxed whitespace-pre-wrap">
        {message.content}
      </div>
      {message.confidence === "refused" ? (
        <p className="text-sm text-amber-800 dark:text-amber-300">{t("chat.refused")}</p>
      ) : message.confidence === "low" && !isSample ? (
        <p className="text-sm text-amber-800 dark:text-amber-300">{t("chat.lowConfidence")}</p>
      ) : null}
      {isSample ? <p className="text-xs text-zinc-500">{t("chat.sampleNote")}</p> : null}
      {message.citations.length > 0 ? (
        <details className="rounded-xl border border-zinc-200 px-3 py-2 text-sm dark:border-zinc-800">
          <summary className="cursor-pointer font-medium">
            {t("chat.sources")} ({message.citations.length})
          </summary>
          <ol className="mt-2 list-decimal space-y-2 ps-5">
            {message.citations.map((c) => (
              <li key={c.id} dir="auto" className="text-zinc-700 dark:text-zinc-300">
                {c.cited_text}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <FeedbackButtons message={message} onChange={onFeedback} />
        {message.usage?.charged ? (
          <span className="text-xs text-zinc-500">{t("chat.usage", { n: formatNumber(message.usage.tokens) })}</span>
        ) : null}
      </div>
    </div>
  );
}

function FeedbackButtons({ message, onChange }: { message: ChatMessage; onChange: (f: Rating) => void }) {
  const { t, errorText } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [askComment, setAskComment] = useState(false);
  const [thanks, setThanks] = useState(false);
  const rating = message.feedback?.rating ?? null;

  async function rate(next: "up" | "down" | null, withComment?: string) {
    setBusy(true);
    setError(null);
    try {
      if (next === null) {
        await api(`/api/messages/${message.id}/feedback`, { method: "DELETE" });
        onChange(null);
      } else {
        const saved = await api<{ rating: string; comment: string | null }>(`/api/messages/${message.id}/feedback`, {
          method: "PUT",
          json: { rating: next, ...(withComment ? { comment: withComment } : {}) },
        });
        onChange({ rating: saved.rating, comment: saved.comment });
      }
      setAskComment(next === "down" && withComment === undefined);
      setThanks(next !== null && (next === "up" || withComment !== undefined));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const btn = (active: boolean) =>
    `inline-flex size-8 items-center justify-center rounded-lg border transition disabled:opacity-50 ${
      active
        ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
        : "border-zinc-200 text-zinc-500 hover:text-zinc-900 dark:border-zinc-800 dark:hover:text-zinc-100"
    }`;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={busy}
          aria-pressed={rating === "up"}
          aria-label={t("chat.helpful")}
          title={t("chat.helpful")}
          className={btn(rating === "up")}
          onClick={() => void rate(rating === "up" ? null : "up")}
        >
          <ThumbIcon />
        </button>
        <button
          type="button"
          disabled={busy}
          aria-pressed={rating === "down"}
          aria-label={t("chat.notHelpful")}
          title={t("chat.notHelpful")}
          className={btn(rating === "down")}
          onClick={() => void rate(rating === "down" ? null : "down")}
        >
          <ThumbIcon down />
        </button>
        {thanks ? <span className="text-xs text-zinc-500">{t("chat.feedbackThanks")}</span> : null}
      </div>
      {askComment && rating === "down" ? (
        <form
          className="flex max-w-xl flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            void rate("down", comment.trim());
          }}
        >
          <label className="sr-only" htmlFor={`fb-${message.id}`}>
            {t("chat.feedbackPrompt")}
          </label>
          <input
            id={`fb-${message.id}`}
            value={comment}
            maxLength={2000}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t("chat.feedbackPrompt")}
            className="h-9 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
          <Button size="sm" type="submit" busy={busy}>
            {t("chat.feedbackSend")}
          </Button>
        </form>
      ) : null}
      {error ? <p className="text-sm text-red-700 dark:text-red-300">{error}</p> : null}
    </div>
  );
}

function Composer({
  value,
  onChange,
  onSend,
  onAttach,
  disabled,
  labels,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onAttach: (f: File) => void;
  disabled: boolean;
  labels: { placeholder: string; send: string; attach: string };
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const rows = Math.min(6, Math.max(1, value.split("\n").length));

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!disabled) onSend();
    }
  }

  return (
    <form
      className="flex items-end gap-2 rounded-2xl border border-zinc-300 bg-white p-2 focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-900"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled) onSend();
      }}
    >
      <input
        ref={fileRef}
        type="file"
        accept={UPLOAD_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onAttach(f);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={disabled}
        aria-label={labels.attach}
        title={labels.attach}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
      >
        <PaperclipIcon />
      </button>
      <label className="sr-only" htmlFor="chat-input">
        {labels.placeholder}
      </label>
      <textarea
        id="chat-input"
        dir="auto"
        rows={rows}
        value={value}
        maxLength={8000}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={labels.placeholder}
        className="max-h-48 min-h-9 flex-1 resize-none bg-transparent px-1 py-1.5 text-base outline-none sm:text-sm"
      />
      <Button type="submit" variant="primary" disabled={disabled || !value.trim()}>
        {labels.send}
      </Button>
    </form>
  );
}

function ChatList({
  open,
  onClose,
  activeId,
  items,
  loading,
  error,
  onRetry,
  search,
  onSearch,
  searching,
  onNew,
  onOpen,
  onRenamed,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  activeId: string | null;
  items?: ConversationSummary[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  search: string;
  onSearch: (v: string) => void;
  searching: boolean;
  onNew: () => void;
  onOpen: (id: string) => void;
  onRenamed: (id: string, title: string) => void;
  onDeleted: (id: string) => void;
}) {
  const { t, formatDate } = useApp();
  return (
    <>
      {open ? <div className="fixed inset-0 z-30 bg-black/30 md:hidden" onClick={onClose} aria-hidden /> : null}
      <aside
        className={`${open ? "fixed inset-y-0 start-0 z-40 flex w-80 max-w-[85vw]" : "hidden"} flex-col bg-white md:static md:z-auto md:flex md:w-72 md:shrink-0 md:rounded-2xl md:border md:border-zinc-200 dark:bg-zinc-950 md:dark:border-zinc-800`}
      >
        <div className="flex flex-col gap-2 border-b border-zinc-200 p-3 dark:border-zinc-800">
          <Button variant="primary" onClick={onNew}>
            {t("chat.new")}
          </Button>
          <label className="sr-only" htmlFor="chat-search">
            {t("chat.search")}
          </label>
          <input
            id="chat-search"
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={t("chat.search")}
            className="h-9 rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          <h2 className="px-2 pt-1 pb-2 text-xs font-medium tracking-wide text-zinc-500 uppercase">{t("chat.saved")}</h2>
          {loading ? (
            <div role="status" className="flex items-center gap-2 px-2 py-3 text-sm text-zinc-500">
              <Spinner /> {t("app.loading")}
            </div>
          ) : error ? (
            <div className="px-2 py-3 text-sm text-red-700 dark:text-red-300">
              {error}{" "}
              <button type="button" className="underline" onClick={onRetry}>
                {t("app.retry")}
              </button>
            </div>
          ) : !items || items.length === 0 ? (
            <p className="px-2 py-3 text-sm text-zinc-500">{searching ? t("chat.noMatches") : t("chat.noSaved")}</p>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {items.map((c) => (
                <ChatListItem
                  key={c.id}
                  item={c}
                  active={c.id === activeId}
                  date={formatDate(c.updated_at)}
                  onOpen={() => onOpen(c.id)}
                  onRenamed={(title) => onRenamed(c.id, title)}
                  onDeleted={() => onDeleted(c.id)}
                />
              ))}
            </ul>
          )}
        </div>
      </aside>
    </>
  );
}

function ChatListItem({
  item,
  active,
  date,
  onOpen,
  onRenamed,
  onDeleted,
}: {
  item: ConversationSummary;
  active: boolean;
  date: string;
  onOpen: () => void;
  onRenamed: (title: string) => void;
  onDeleted: () => void;
}) {
  const { t, errorText } = useApp();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function rename() {
    const next = title.trim();
    if (!next || next === item.title) {
      setEditing(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api(`/api/conversations/${item.id}`, { method: "PATCH", json: { title: next } });
      onRenamed(next);
      setEditing(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(t("chat.deleteConfirm"))) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/conversations/${item.id}`, { method: "DELETE" });
      onDeleted();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <li className={`rounded-lg ${active ? "bg-emerald-50 dark:bg-emerald-950/50" : "hover:bg-zinc-100 dark:hover:bg-zinc-900"}`}>
      {editing ? (
        <form
          className="flex gap-1 p-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void rename();
          }}
        >
          <label className="sr-only" htmlFor={`rename-${item.id}`}>
            {t("chat.renameLabel")}
          </label>
          <input
            id={`rename-${item.id}`}
            autoFocus
            dir="auto"
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setEditing(false);
            }}
            className="h-8 min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
          <Button size="sm" type="submit" busy={busy}>
            {t("app.save")}
          </Button>
        </form>
      ) : (
        <button type="button" onClick={onOpen} className="block w-full px-2.5 py-2 text-start" aria-current={active || undefined}>
          <span dir="auto" className="block truncate text-sm font-medium">
            {item.title}
          </span>
          <span className="block text-xs text-zinc-500">{date}</span>
        </button>
      )}
      {active && !editing ? (
        <div className="flex gap-1 px-1.5 pb-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setTitle(item.title);
              setEditing(true);
            }}
          >
            {t("app.rename")}
          </Button>
          <Button size="sm" variant="ghost" busy={busy} onClick={() => void remove()}>
            {t("app.delete")}
          </Button>
        </div>
      ) : null}
      {error ? <p className="px-2.5 pb-2 text-xs text-red-700 dark:text-red-300">{error}</p> : null}
    </li>
  );
}

function PaperclipIcon() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-4">
      <path d="M14.5 9.5 9 15a3.5 3.5 0 0 1-5-5l6-6a2.3 2.3 0 0 1 3.3 3.3l-6 6a1.2 1.2 0 0 1-1.7-1.7l5.5-5.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ThumbIcon({ down = false }: { down?: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      className={`size-4 ${down ? "rotate-180" : ""}`}
    >
      <path
        d="M6 9v8H3.5V9H6Zm0 0 3.2-5.6c.3-.5.9-.6 1.4-.3.6.4.9 1.1.7 1.8L10.7 8h4.6c1 0 1.8 1 1.5 2l-1.4 5.5c-.2.9-1 1.5-1.9 1.5H6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
