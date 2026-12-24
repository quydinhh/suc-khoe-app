-- These lifts now log the plates on one side. They used to count a 20 kg bar in, so each side was half of the rest.
UPDATE "exercise_logs" SET "sets" = (
  SELECT jsonb_agg(
    CASE WHEN jsonb_typeof("item" -> 'kg') = 'number'
      THEN jsonb_set("item", '{kg}', to_jsonb(trim_scale(greatest(("item" ->> 'kg')::numeric - 20, 0) / 2)))
      ELSE "item"
    END ORDER BY "position")
  FROM jsonb_array_elements("sets") WITH ORDINALITY AS "logged" ("item", "position")
) WHERE "exercise" IN ('bench-press', 'hip-thrust') AND jsonb_array_length("sets") > 0;
