"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/dal";
import { noteExport } from "@/lib/export";
import { today } from "@/lib/today";

/** Called once the file is on the device, so a cancelled download still counts as missing. */
export async function noteExportAction(): Promise<void> {
  await requireOwner();
  await noteExport(today());
  revalidatePath("/", "layout");
}
