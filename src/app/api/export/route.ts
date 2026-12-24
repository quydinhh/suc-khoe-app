import { requireOwner } from "@/lib/dal";
import { exportData } from "@/lib/export";

/** The owner's data as one JSON file. */
export async function GET() {
  await requireOwner();
  const { day, file } = await exportData();
  // As a stream, because Vercel refuses any other answer over 4.5 MB.
  return new Response(new Blob([JSON.stringify(file)]).stream(), {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Content-Disposition": `attachment; filename="suc-khoe-${day}.json"` },
  });
}
