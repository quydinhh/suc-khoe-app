import { BottomNav } from "@/components/bottom-nav";
import { RestTimerBar } from "@/components/rest-timer-bar";
import { RunScreen } from "@/components/run-screen";
import { UnsentSets } from "@/components/unsent-sets";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-[calc(env(safe-area-inset-bottom)+5rem)]">
        <UnsentSets />
        {children}
      </main>
      <RestTimerBar />
      <BottomNav />
      <RunScreen />
    </>
  );
}
