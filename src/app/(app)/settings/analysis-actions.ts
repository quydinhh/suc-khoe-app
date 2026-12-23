"use server";

import { revalidatePath } from "next/cache";
import { createAnalysisKey, removeAnalysisKey } from "@/lib/analysis/key";
import { requireOwner } from "@/lib/dal";

export async function connectClaude(): Promise<string> {
  await requireOwner();
  return createAnalysisKey();
}

export async function disconnectClaude(): Promise<void> {
  await requireOwner();
  await removeAnalysisKey();
  revalidatePath("/settings");
}
