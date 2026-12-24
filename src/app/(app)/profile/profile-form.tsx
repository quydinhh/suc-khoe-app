"use client";

import { startTransition, useActionState } from "react";
import { Doubts } from "@/components/doubts";
import { Field, FormError, PrimaryButton, TextInput } from "@/components/ui";
import type { Profile } from "@/db/schema";
import { withRetry } from "@/lib/lost-answer";
import { SEX_LABEL, SEXES } from "@/lib/profile-form";
import { saveProfileAction } from "./actions";

const save = withRetry(saveProfileAction);

export function ProfileForm({ profile }: { profile: Profile | undefined }) {
  const [state, submit, pending] = useActionState(save, { errors: [], doubts: [], saved: null });
  const number = (name: "birthYear" | "heightCm" | "maxHr") => <TextInput name={name} inputMode="numeric" autoComplete="off" defaultValue={profile?.[name] ?? ""} />;
  return (
    <form
      // Not `action`: React would empty the fields after a mistake too.
      onSubmit={(event) => {
        event.preventDefault();
        const entries = new FormData(event.currentTarget);
        startTransition(() => submit(entries));
      }}
      className="flex flex-col gap-4"
    >
      <Field label="Tên">
        <TextInput name="name" autoComplete="off" defaultValue={profile?.name ?? ""} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Năm sinh">{number("birthYear")}</Field>
        <Field label="Chiều cao (cm)">{number("heightCm")}</Field>
      </div>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Giới tính</legend>
        <div className="grid grid-cols-2 gap-2">
          {SEXES.map((sex) => (
            <label
              key={sex}
              className="flex h-12 cursor-pointer items-center justify-center rounded-xl border border-border font-medium has-checked:border-accent has-checked:bg-accent/10 has-checked:text-accent has-focus-visible:ring-2 has-focus-visible:ring-accent/30"
            >
              <input type="radio" name="sex" value={sex} defaultChecked={profile?.sex === sex} className="sr-only" />
              {SEX_LABEL[sex]}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Nhịp tim tối đa trên đồng hồ" hint="Huawei Health, mục Cài đặt nhịp tim khi tập luyện. Để trống thì app tự ước tính.">
        {number("maxHr")}
      </Field>
      <Doubts messages={state.doubts} />
      <FormError messages={state.errors} />
      {state.saved && !pending ? (
        <p role="status" className="text-sm">
          {state.saved}
        </p>
      ) : null}
      <PrimaryButton type="submit" disabled={pending}>
        {pending ? "Đang lưu…" : state.doubts.length > 0 ? "Vẫn lưu" : "Lưu hồ sơ"}
      </PrimaryButton>
    </form>
  );
}
