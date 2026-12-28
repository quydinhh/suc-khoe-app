import { Sheet } from "@/components/sheet";
import { PrimaryButton, UnitInput } from "@/components/ui";
import { metricInputs, metricLabel, type CheckinField, type CheckinFormValues, type MetricKey } from "@/lib/checkin-form";

/** Corrects one number from a picture without the whole form. */
export function MetricSheet({
  metric,
  open,
  isUnsure,
  values,
  onChange,
  onClose,
}: {
  metric: MetricKey;
  open: boolean;
  isUnsure: boolean;
  values: CheckinFormValues;
  onChange: (name: CheckinField, value: string) => void;
  onClose: () => void;
}) {
  const inputs = metricInputs(metric);
  return (
    <Sheet title={metricLabel(metric)} open={open} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onClose();
        }}
        className="flex flex-col gap-3"
      >
        {isUnsure ? <p className="text-sm text-muted">App đọc chưa chắc, so lại với ảnh.</p> : null}
        <div className={`grid gap-3 ${inputs.length > 1 ? "grid-cols-2" : ""}`}>
          {inputs.map(({ name, label, unit, ...input }) => (
            <UnitInput
              key={name}
              {...input}
              unit={unit}
              inputMode={input.type === "number" ? "numeric" : undefined}
              aria-label={label}
              data-metric={name}
              value={values[name]}
              onChange={(event) => onChange(name, event.target.value)}
              className="h-22! text-[3.5rem]! leading-none display"
            />
          ))}
        </div>
        <PrimaryButton type="submit">Xong</PrimaryButton>
      </form>
    </Sheet>
  );
}
