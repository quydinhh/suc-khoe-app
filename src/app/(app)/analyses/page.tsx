import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { Remarks } from "@/components/remarks";
import { Fold, Rows } from "@/components/rows";
import { Stage, StageBar, StageTitle } from "@/components/stage";
import { listAnalyses } from "@/lib/analysis/store";
import { requireOwner } from "@/lib/dal";
import { formatDayVi } from "@/lib/dates";
import { clockTime } from "@/lib/today";

export const metadata: Metadata = { title: "Nhận xét của Claude" };

/** About two months, one a day. */
const SHOWN = 60;

export default function AnalysesPage() {
  return (
    <Suspense fallback={<Top>{null}</Top>}>
      <Analyses />
    </Suspense>
  );
}

function Top({ children }: { children: ReactNode }) {
  return (
    <Stage opened>
      <StageBar back={{ href: "/", label: "Hôm nay" }} />
      <StageTitle>Nhận xét của Claude</StageTitle>
      {children}
    </Stage>
  );
}

/** The newest one in full, and the ones before it a tap away. */
async function Analyses() {
  await requireOwner();
  const [newest, ...before] = await listAnalyses(SHOWN);
  if (!newest) {
    return (
      <Top>
        <p className="mt-3 text-muted">Chưa có nhận xét nào.</p>
      </Top>
    );
  }
  return (
    <>
      <Top>
        <p className="mt-3 text-sm text-muted">
          {formatDayVi(newest.day)}, {clockTime(newest.updatedAt)}
        </p>
        <h2 className="mt-1.5 mb-3.5 text-[2.125rem] leading-[2.4375rem] text-balance uppercase display">{newest.headline}</h2>
        <Remarks remarks={newest.points} />
      </Top>
      {before.length > 0 ? (
        <section>
          <h2 className="px-1 pt-2 pb-2.5 font-semibold">Các ngày trước</h2>
          <Rows>
            {before.map(({ day, headline, points }) => (
              <Fold
                key={day}
                title={
                  <>
                    <span className="block text-sm text-muted">{formatDayVi(day)}</span>
                    {headline}
                  </>
                }
              >
                <Remarks remarks={points} />
              </Fold>
            ))}
          </Rows>
        </section>
      ) : null}
    </>
  );
}
