import { connection } from "next/server";
import { Suspense } from "react";
import { BackSteps } from "@/components/back-steps";
import { BottomNav } from "@/components/bottom-nav";
import { DayWatch } from "@/components/day-watch";
import { OfflineSupport } from "@/components/offline-support";
import { RestTimerBar } from "@/components/rest-timer-bar";
import { RunScreen } from "@/components/run-screen";
import { SignInAgain } from "@/components/sign-in-again";
import { UnsentSets } from "@/components/unsent-sets";
import { env } from "@/lib/env";
import { today } from "@/lib/today";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3 px-4 pb-[calc(var(--tabs-top)+2rem)]">
        <UnsentSets />
        {children}
      </main>
      <SignInAgain />
      <RestTimerBar />
      <BottomNav />
      <RunScreen />
      <OfflineSupport />
      <BackSteps />
      <Suspense fallback={null}>
        <CurrentDay />
      </Suspense>
    </>
  );
}

async function CurrentDay() {
  await connection();
  return <DayWatch day={today()} timeZone={env().APP_TIMEZONE} />;
}
