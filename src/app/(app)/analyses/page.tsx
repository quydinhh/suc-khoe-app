import type { Metadata } from "next";
import { Suspense } from "react";
import { Chevron } from "@/components/exercise";
import { Remarks } from "@/components/remarks";
import { Stage, StageBar, StageTitle } from "@/components/stage";
import { Card } from "@/components/ui";
import { listAnalyses } from "@/lib/analysis/store";
import { requireOwner } from "@/lib/dal";
import { formatDayVi } from "@/lib/dates";

export const metadata: Metadata = { title: "Nhận xét của Claude" };

/** About two months, one a day. */
const SHOWN = 60;

export default function AnalysesPage() {
  return (
    <>
      <Stage opened>
        <StageBar back={{ href: "/", label: "Hôm nay" }} />
        <StageTitle>Nhận xét của Claude</StageTitle>
      </Stage>
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse rounded-2xl bg-surface" />}>
        <Analyses />
      </Suspense>
    </>
  );
}

async function Analyses() {
  await requireOwner();
  const analyses = await listAnalyses(SHOWN);
  return (
    <Card className="py-1!">
      {analyses.length === 0 ? (
        <p className="py-3 text-sm text-muted">Chưa có nhận xét nào.</p>
      ) : (
        <ul className="divide-y divide-border">
          {analyses.map(({ day, headline, points }) => (
            <li key={day}>
              <details className="group">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0">
                    <span className="block text-xs text-muted">{formatDayVi(day)}</span>
                    <span className="block font-medium">{headline}</span>
                  </span>
                  <Chevron className="group-open:rotate-180" />
                </summary>
                <div className="pb-3">
                  <Remarks remarks={points} />
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
