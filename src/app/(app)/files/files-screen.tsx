"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { PageBody } from "@/components/app/app-shell";
import { Alert, Button, Card, Empty, ErrorState, Loading, PageHeader, Table, Td } from "@/components/ui";
import { api, useApi } from "@/lib/client/api";
import { fileKind, formatBytes, UPLOAD_ACCEPT, type FileKind } from "@/lib/client/files";
import type { MessageKey } from "@/lib/i18n/messages";

const KIND_KEYS: Record<FileKind, MessageKey> = {
  pdf: "files.kind.pdf",
  image: "files.kind.image",
  word: "files.kind.word",
  excel: "files.kind.excel",
  text: "files.kind.text",
  audio: "files.kind.audio",
  other: "files.kind.other",
};

type Upload = { id: string; mime_type: string; size_bytes: number; expires_at: string; created_at: string };

export function FilesScreen() {
  const { t, errorText, formatDate, formatNumber } = useApp();
  const list = useApi<{ items: Upload[]; total: number }>("/api/uploads?limit=100");
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function upload(file: File) {
    setUploading(true);
    setMessage(null);
    try {
      const form = new FormData();
      form.append("file", file);
      await api("/api/uploads", { method: "POST", body: form });
      list.reload();
    } catch (err) {
      setMessage(errorText(err));
    } finally {
      setUploading(false);
    }
  }

  async function download(id: string) {
    setBusyId(id);
    setMessage(null);
    // Open the tab during the click so pop-up blockers allow it, then point it at the link.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const d = await api<{ downloadUrl: string | null }>(`/api/uploads/${id}`);
      if (d.downloadUrl && tab) tab.location.href = d.downloadUrl;
      else if (d.downloadUrl) window.location.assign(d.downloadUrl);
      else tab?.close();
    } catch (err) {
      tab?.close();
      setMessage(errorText(err));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(id: string) {
    if (!window.confirm(t("files.deleteConfirm"))) return;
    setBusyId(id);
    setMessage(null);
    try {
      await api(`/api/uploads/${id}`, { method: "DELETE" });
      list.setData((d) => (d ? { ...d, items: d.items.filter((u) => u.id !== id) } : d));
    } catch (err) {
      setMessage(errorText(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <PageBody>
      <PageHeader
        title={t("files.title")}
        action={
          <>
            <input
              ref={fileRef}
              type="file"
              accept={UPLOAD_ACCEPT}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
                e.target.value = "";
              }}
            />
            <Button variant="primary" busy={uploading} onClick={() => fileRef.current?.click()}>
              {t("files.upload")}
            </Button>
          </>
        }
      >
        {t("files.intro")} {t("files.allowed")}
      </PageHeader>
      {message ? (
        <div className="mb-4">
          <Alert>{message}</Alert>
        </div>
      ) : null}
      <Card>
        {list.loading && !list.data ? (
          <Loading label={t("app.loading")} />
        ) : list.error && !list.data ? (
          <ErrorState message={errorText(list.error)} onRetry={list.reload} retryLabel={t("app.retry")} />
        ) : !list.data?.items.length ? (
          <Empty>{t("files.empty")}</Empty>
        ) : (
          <Table head={[t("files.file"), t("files.size"), t("files.added"), t("files.expires"), ""]}>
            {list.data.items.map((u) => (
              <tr key={u.id}>
                <Td className="font-medium">{t(KIND_KEYS[fileKind(u.mime_type)])}</Td>
                <Td className="tabular-nums">{formatBytes(u.size_bytes, formatNumber)}</Td>
                <Td>{formatDate(u.created_at, true)}</Td>
                <Td>{formatDate(u.expires_at)}</Td>
                <Td>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <Link
                      href={`/dashboard?upload=${u.id}`}
                      className="inline-flex h-8 items-center rounded-lg px-2.5 text-sm font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950"
                    >
                      {t("files.ask")}
                    </Link>
                    <Button size="sm" busy={busyId === u.id} onClick={() => void download(u.id)}>
                      {t("files.download")}
                    </Button>
                    <Button size="sm" variant="danger" disabled={busyId === u.id} onClick={() => void remove(u.id)}>
                      {t("app.delete")}
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </PageBody>
  );
}
