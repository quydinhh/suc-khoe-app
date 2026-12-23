import { revalidatePath } from "next/cache";
import { z } from "zod";
import { analysisSchema } from "@/lib/analysis/form";
import { hasValidKey } from "@/lib/analysis/key";
import { saveAnalysis, trainingSnapshot } from "@/lib/analysis/store";

/**
 * How Claude, running outside the app on the owner's own plan, reads the
 * numbers and leaves its analysis of the day. The key comes from Settings.
 */
export async function GET(request: Request) {
  if (!(await hasValidKey(request))) return unauthorized();
  return Response.json(await trainingSnapshot(), { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  if (!(await hasValidKey(request))) return unauthorized();
  const parsed = analysisSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: z.prettifyError(parsed.error) }, { status: 400 });
  const day = await saveAnalysis(parsed.data);
  revalidatePath("/");
  return Response.json({ day });
}

function unauthorized() {
  return Response.json({ error: "Missing or unknown key" }, { status: 401 });
}
