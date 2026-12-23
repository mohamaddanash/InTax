"use client";

import { useState } from "react";
import { Badge, Card, Empty, ErrorState, Loading, PageHeader, SelectInput } from "@/components/ui";
import { useApi } from "@/lib/client/api";
import { adminError, fmt } from "../admin-shell";
import { Pager } from "../users/users-screen";

type Item = {
  id: string;
  rating: string;
  comment: string | null;
  created_at: string;
  user: { id: string; name: string; email: string } | null;
  question: string | null;
  answer: { id: string; content: string; confidence: string | null; model: string | null; created_at: string } | null;
  citations: { chunk_id: string; cited_text: string }[];
};

const PAGE = 20;

export function FeedbackScreen() {
  const [rating, setRating] = useState<"down" | "up">("down");
  const [offset, setOffset] = useState(0);
  const list = useApi<{ items: Item[]; total: number }>(`/api/admin/feedback?rating=${rating}&limit=${PAGE}&offset=${offset}`);

  return (
    <>
      <PageHeader
        title="Feedback"
        action={
          <SelectInput
            label="Rating"
            value={rating}
            onChange={(e) => {
              setRating(e.target.value === "up" ? "up" : "down");
              setOffset(0);
            }}
            className="w-44"
          >
            <option value="down">Not helpful</option>
            <option value="up">Helpful</option>
          </SelectInput>
        }
      >
        Rated answers with the question behind them, so sources behind bad answers can be fixed.
      </PageHeader>
      {list.loading && !list.data ? (
        <Loading label="Loading…" />
      ) : !list.data ? (
        <ErrorState message={list.error ? adminError(list.error) : "Couldn't load feedback."} onRetry={list.reload} />
      ) : list.data.items.length === 0 ? (
        <Card>
          <Empty>No {rating === "down" ? "negative" : "positive"} feedback yet.</Empty>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {list.data.items.map((f) => (
            <Card key={f.id}>
              <div className="flex flex-col gap-3 p-5 text-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <Badge tone={f.rating === "down" ? "bad" : "good"}>{f.rating === "down" ? "Not helpful" : "Helpful"}</Badge>
                  <span>{fmt.dateTime(f.created_at)}</span>
                  {f.user ? (
                    <span>
                      · {f.user.name} ({f.user.email})
                    </span>
                  ) : null}
                  {f.answer?.model ? <span>· {f.answer.model}</span> : null}
                  {f.answer?.confidence ? <span>· confidence {f.answer.confidence}</span> : null}
                </div>
                {f.comment ? (
                  <p dir="auto" className="rounded-lg bg-amber-50 px-3 py-2 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
                    “{f.comment}”
                  </p>
                ) : null}
                <div>
                  <div className="text-xs font-medium text-zinc-500">Question</div>
                  <p dir="auto" className="whitespace-pre-wrap">{f.question ?? "—"}</p>
                </div>
                <div>
                  <div className="text-xs font-medium text-zinc-500">Answer</div>
                  <p dir="auto" className="whitespace-pre-wrap text-zinc-700 dark:text-zinc-300">{f.answer?.content ?? "—"}</p>
                </div>
                {f.citations.length ? (
                  <div>
                    <div className="text-xs font-medium text-zinc-500">Sources cited</div>
                    <ul className="list-disc ps-5">
                      {f.citations.map((c) => (
                        <li key={c.chunk_id} dir="auto">
                          {c.cited_text} <span className="text-xs text-zinc-500">(chunk {c.chunk_id.slice(0, 8)})</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </Card>
          ))}
          {list.data.total > PAGE ? (
            <Card>
              <Pager offset={offset} total={list.data.total} page={PAGE} onChange={setOffset} />
            </Card>
          ) : null}
        </div>
      )}
    </>
  );
}
