import { requireOwner } from "@/lib/dal";
import { exportData } from "@/lib/export";

/** The owner's data as one JSON file. */
export async function GET() {
  await requireOwner();
  const { day, file } = await exportData();
  return Response.json(file, {
    headers: { "Cache-Control": "no-store", "Content-Disposition": `attachment; filename="suc-khoe-${day}.json"` },
  });
}
