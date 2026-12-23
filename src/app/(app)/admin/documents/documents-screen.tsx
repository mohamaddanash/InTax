"use client";

import { useEffect, useState } from "react";
import { Alert, Badge, Button, Card, CardHeader, Empty, ErrorState, Loading, PageHeader, SelectInput, Table, Td, TextArea, TextInput } from "@/components/ui";
import { DOCUMENT_TYPES, LOCALES } from "@/lib/api/roles";
import { api, useApi } from "@/lib/client/api";
import { adminError, fmt } from "../admin-shell";
import { Pager } from "../users/users-screen";

type Doc = {
  id: string;
  title: string;
  type: string;
  number: string | null;
  issued_on: string | null;
  url: string | null;
  language: string;
  file_path: string | null;
  created_at: string;
  chunks: number;
  embeddedChunks: number;
};
type DocDetail = Doc & { fileUrl: string | null };
type Chunk = {
  id: string;
  chunk_index: number | null;
  article_ref: string | null;
  text: string;
  topic: string | null;
  embedding_model: string | null;
};

const PAGE = 50;
const CHUNK_PAGE = 20;

export function DocumentsScreen() {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => {
      setQ(search.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(id);
  }, [search]);

  const params = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
  if (q) params.set("q", q);
  if (type) params.set("type", type);
  const list = useApi<{ items: Doc[]; total: number }>(`/api/admin/documents?${params}`);

  return (
    <>
      <PageHeader
        title="Tax documents"
        action={
          !adding ? (
            <Button variant="primary" onClick={() => setAdding(true)}>
              Add a document
            </Button>
          ) : null
        }
      >
        The laws, circulars, forms and budgets answers will cite. Add a source, then its text, which is split by article.
        Embeddings are filled in later by the answer pipeline.
      </PageHeader>
      {adding ? (
        <AddDocument
          onClose={() => setAdding(false)}
          onAdded={(id) => {
            setAdding(false);
            setSelected(id);
            list.reload();
          }}
        />
      ) : null}
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <TextInput label="Search titles" value={search} onChange={(e) => setSearch(e.target.value)} className="w-64" />
        <SelectInput
          label="Type"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setOffset(0);
          }}
          className="w-40"
        >
          <option value="">All</option>
          {DOCUMENT_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </SelectInput>
      </div>
      <div className="flex flex-col gap-6">
        <Card>
          {list.loading && !list.data ? (
            <Loading label="Loading…" />
          ) : !list.data ? (
            <ErrorState message={list.error ? adminError(list.error) : "Couldn't load documents."} onRetry={list.reload} />
          ) : list.data.items.length === 0 ? (
            <Empty>No documents yet. Real answers need the tax library loaded here.</Empty>
          ) : (
            <>
              <Table head={["Title", "Type", "Number", "Issued", "Language", "Chunks"]}>
                {list.data.items.map((d) => (
                  <tr
                    key={d.id}
                    onClick={() => setSelected(d.id)}
                    className={`cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900 ${selected === d.id ? "bg-emerald-50/60 dark:bg-emerald-950/30" : ""}`}
                  >
                    <Td>
                      <button type="button" dir="auto" className="text-start font-medium hover:underline" onClick={() => setSelected(d.id)}>
                        {d.title}
                      </button>
                    </Td>
                    <Td>{d.type}</Td>
                    <Td>{d.number ?? "—"}</Td>
                    <Td>{d.issued_on ? fmt.date(d.issued_on) : "—"}</Td>
                    <Td>{d.language}</Td>
                    <Td className="tabular-nums">
                      {fmt.n(d.chunks)}
                      <span className="text-xs text-zinc-500"> ({fmt.n(d.embeddedChunks)} embedded)</span>
                    </Td>
                  </tr>
                ))}
              </Table>
              <Pager offset={offset} total={list.data.total} page={PAGE} onChange={setOffset} />
            </>
          )}
        </Card>
        {selected ? (
          <DocumentPanel
            key={selected}
            id={selected}
            onChanged={list.reload}
            onDeleted={() => {
              setSelected(null);
              list.reload();
            }}
            onClose={() => setSelected(null)}
          />
        ) : null}
      </div>
    </>
  );
}

type DocFields = { title: string; type: string; number: string; issuedOn: string; url: string; language: string };

function DocFieldsForm({ value, onChange }: { value: DocFields; onChange: (v: DocFields) => void }) {
  const set = (k: keyof DocFields) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  return (
    <>
      <TextInput label="Title" dir="auto" value={value.title} maxLength={500} onChange={set("title")} className="sm:col-span-2" />
      <SelectInput label="Type" value={value.type} onChange={set("type")}>
        {DOCUMENT_TYPES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </SelectInput>
      <SelectInput label="Language" value={value.language} onChange={set("language")}>
        {LOCALES.map((l) => (
          <option key={l} value={l}>
            {l}
          </option>
        ))}
      </SelectInput>
      <TextInput label="Number (e.g. law 44/2008)" value={value.number} maxLength={100} onChange={set("number")} />
      <TextInput label="Issued on" type="date" value={value.issuedOn} onChange={set("issuedOn")} />
      <TextInput label="Link to the official text" type="url" value={value.url} maxLength={2000} onChange={set("url")} className="sm:col-span-2" />
    </>
  );
}

function AddDocument({ onClose, onAdded }: { onClose: () => void; onAdded: (id: string) => void }) {
  const [fields, setFields] = useState<DocFields>({ title: "", type: "law", number: "", issuedOn: "", url: "", language: "ar" });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Card className="mb-6">
      <CardHeader
        title="Add a document"
        action={
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        }
      >
        A file is optional (up to 50 MB). Without a title, the file name is used.
      </CardHeader>
      <form
        className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!fields.title.trim() && !file) return;
          setBusy(true);
          setError(null);
          try {
            let doc: { id: string };
            const json = {
              title: fields.title.trim() || undefined,
              type: fields.type,
              number: fields.number.trim() || undefined,
              issuedOn: fields.issuedOn || undefined,
              url: fields.url.trim() || undefined,
              language: fields.language,
            };
            if (file) {
              const form = new FormData();
              for (const [k, v] of Object.entries(json)) if (v !== undefined) form.append(k, v);
              form.append("file", file);
              doc = await api<{ id: string }>("/api/admin/documents", { method: "POST", body: form });
            } else {
              doc = await api<{ id: string }>("/api/admin/documents", { method: "POST", json });
            }
            onAdded(doc.id);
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
        <DocFieldsForm value={fields} onChange={setFields} />
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="doc-file" className="text-sm font-medium">
            File (optional)
          </label>
          <input id="doc-file" type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" />
        </div>
        <div className="flex items-end">
          <Button type="submit" variant="primary" busy={busy} disabled={!fields.title.trim() && !file}>
            Add document
          </Button>
        </div>
      </form>
    </Card>
  );
}

function DocumentPanel({ id, onChanged, onDeleted, onClose }: { id: string; onChanged: () => void; onDeleted: () => void; onClose: () => void }) {
  const detail = useApi<DocDetail>(`/api/admin/documents/${id}`);
  const d = detail.data;
  const [fields, setFields] = useState<DocFields | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const current: DocFields | null =
    fields ??
    (d
      ? { title: d.title, type: d.type, number: d.number ?? "", issuedOn: d.issued_on ?? "", url: d.url ?? "", language: d.language }
      : null);

  async function run(kind: string, fn: () => Promise<unknown>, done: string) {
    setBusy(kind);
    setNotice(null);
    try {
      await fn();
      setNotice({ tone: "success", text: done });
      return true;
    } catch (err) {
      setNotice({ tone: "error", text: adminError(err) });
      return false;
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader
        title={<span dir="auto">{d?.title ?? "Document"}</span>}
        action={
          <div className="flex gap-2">
            {d?.fileUrl ? (
              <a
                href={d.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center rounded-lg border border-zinc-300 px-2.5 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                Open file
              </a>
            ) : null}
            <Button size="sm" variant="ghost" onClick={onClose}>
              Close
            </Button>
          </div>
        }
      >
        {d ? (
          <span>
            {fmt.n(d.chunks)} chunks, {fmt.n(d.embeddedChunks)} embedded
          </span>
        ) : null}
      </CardHeader>
      {detail.loading && !d ? (
        <Loading label="Loading…" />
      ) : !d || !current ? (
        <ErrorState message={detail.error ? adminError(detail.error) : "Couldn't load this document."} onRetry={detail.reload} />
      ) : (
        <div className="flex flex-col gap-6 p-5">
          {notice ? <Alert tone={notice.tone}>{notice.text}</Alert> : null}
          <form
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await run(
                "save",
                () =>
                  api(`/api/admin/documents/${id}`, {
                    method: "PATCH",
                    json: {
                      title: current.title.trim(),
                      type: current.type,
                      number: current.number.trim() || null,
                      ...(current.issuedOn ? { issuedOn: current.issuedOn } : {}),
                      url: current.url.trim() || null,
                      language: current.language,
                    },
                  }),
                "Document saved.",
              );
              if (ok) {
                setFields(null);
                detail.reload();
                onChanged();
              }
            }}
          >
            <DocFieldsForm value={current} onChange={setFields} />
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
              <Button type="submit" variant="primary" busy={busy === "save"} disabled={!current.title.trim()}>
                Save details
              </Button>
              <Button
                variant="danger"
                busy={busy === "delete"}
                onClick={async () => {
                  if (!window.confirm("Delete this document, its chunks and its file? This can't be undone.")) return;
                  const ok = await run("delete", () => api(`/api/admin/documents/${id}`, { method: "DELETE" }), "Deleted.");
                  if (ok) onDeleted();
                }}
              >
                Delete document
              </Button>
            </div>
          </form>
          <AddChunks
            docId={id}
            hasChunks={d.chunks > 0}
            onAdded={() => {
              detail.reload();
              onChanged();
            }}
          />
          <ChunkList
            docId={id}
            onChanged={() => {
              detail.reload();
              onChanged();
            }}
          />
        </div>
      )}
    </Card>
  );
}

function AddChunks({ docId, hasChunks, onAdded }: { docId: string; hasChunks: boolean; onAdded: () => void }) {
  const [text, setText] = useState("");
  const [topic, setTopic] = useState("");
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  return (
    <form
      className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        if (replace && hasChunks && !window.confirm("Replace every existing chunk of this document?")) return;
        setBusy(true);
        setNotice(null);
        try {
          const res = await api<{ count: number }>(`/api/admin/documents/${docId}/chunks`, {
            method: "POST",
            json: { text, topic: topic.trim() || undefined, replace },
          });
          setNotice({ tone: "success", text: `${fmt.n(res.count)} chunks added.` });
          setText("");
          setReplace(false);
          onAdded();
        } catch (err) {
          setNotice({ tone: "error", text: adminError(err) });
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3 className="font-medium">Add text</h3>
      {notice ? <Alert tone={notice.tone}>{notice.text}</Alert> : null}
      <TextArea
        label="Paste the document's text. It's split by article (المادة / Article) or by paragraph."
        dir="auto"
        rows={8}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex flex-wrap items-end gap-3">
        <TextInput label="Topic (optional)" value={topic} maxLength={120} onChange={(e) => setTopic(e.target.value)} className="w-56" />
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} className="size-4" />
          Replace the existing chunks
        </label>
        <Button type="submit" variant="primary" busy={busy} disabled={!text.trim()}>
          Split and save
        </Button>
      </div>
    </form>
  );
}

function ChunkList({ docId, onChanged }: { docId: string; onChanged: () => void }) {
  const [offset, setOffset] = useState(0);
  const list = useApi<{ items: Chunk[]; total: number }>(`/api/admin/documents/${docId}/chunks?limit=${CHUNK_PAGE}&offset=${offset}`);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(id: string, fn: () => Promise<unknown>) {
    setBusy(id);
    setError(null);
    try {
      await fn();
      list.reload();
      onChanged();
      return true;
    } catch (err) {
      setError(adminError(err));
      return false;
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <h3 className="mb-2 font-medium">Chunks</h3>
      {error ? (
        <div className="mb-3">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      {list.loading && !list.data ? (
        <Loading label="Loading…" />
      ) : !list.data ? (
        <ErrorState message={list.error ? adminError(list.error) : "Couldn't load chunks."} onRetry={list.reload} />
      ) : list.data.items.length === 0 ? (
        <p className="text-sm text-zinc-500">No chunks yet. Paste the text above.</p>
      ) : (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800">
          <ol className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {list.data.items.map((c) => (
              <li key={c.id} className="flex flex-col gap-2 p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <span>#{c.chunk_index ?? "—"}</span>
                  {c.article_ref ? <Badge>{c.article_ref}</Badge> : null}
                  {c.topic ? <Badge tone="info">{c.topic}</Badge> : null}
                  {c.embedding_model ? <Badge tone="good">embedded</Badge> : <Badge>not embedded</Badge>}
                  <div className="ms-auto flex gap-1.5">
                    {editing !== c.id ? (
                      <Button
                        size="sm"
                        onClick={() => {
                          setEditing(c.id);
                          setDraft(c.text);
                        }}
                      >
                        Edit
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busy === c.id}
                      onClick={() => {
                        if (!window.confirm("Delete this chunk?")) return;
                        void run(c.id, () => api(`/api/admin/chunks/${c.id}`, { method: "DELETE" }));
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
                {editing === c.id ? (
                  <form
                    className="flex flex-col gap-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const ok = await run(c.id, () => api(`/api/admin/chunks/${c.id}`, { method: "PATCH", json: { text: draft } }));
                      if (ok) setEditing(null);
                    }}
                  >
                    <TextArea dir="auto" rows={6} value={draft} onChange={(e) => setDraft(e.target.value)} />
                    <p className="text-xs text-zinc-500">Saving new text clears this chunk&apos;s embedding so it gets embedded again.</p>
                    <div className="flex gap-2">
                      <Button type="submit" size="sm" variant="primary" busy={busy === c.id} disabled={!draft.trim()}>
                        Save
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <p dir="auto" className="line-clamp-6 whitespace-pre-wrap">
                    {c.text}
                  </p>
                )}
              </li>
            ))}
          </ol>
          <Pager offset={offset} total={list.data.total} page={CHUNK_PAGE} onChange={setOffset} />
        </div>
      )}
    </div>
  );
}

