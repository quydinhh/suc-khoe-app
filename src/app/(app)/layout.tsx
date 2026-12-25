import { connection } from "next/server";
import { Suspense } from "react";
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
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-[calc(env(safe-area-inset-bottom)+5rem)]">
        <UnsentSets />
        {children}
      </main>
      <SignInAgain />
      <RestTimerBar />
      <BottomNav />
      <RunScreen />
      <OfflineSupport />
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
