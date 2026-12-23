import { z } from "zod";

/** Short on purpose: the card on Today is read at a glance. */
export const analysisSchema = z.strictObject({
  headline: z.string().trim().min(1).max(90),
  points: z
    .array(z.strictObject({ tone: z.enum(["good", "watch", "act"]), text: z.string().trim().min(1).max(160) }))
    .min(1)
    .max(3),
});

export type AnalysisInput = z.infer<typeof analysisSchema>;
export type AnalysisPoint = AnalysisInput["points"][number];
