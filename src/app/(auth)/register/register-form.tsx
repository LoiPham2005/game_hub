"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { registerAction, type AuthFormState } from "../actions";
import { AuthFields, FORM_STYLE, type Field } from "../auth-form";

const initialState: AuthFormState = {};

export function RegisterForm({ nextPath }: { nextPath?: string }) {
  const [state, formAction, isPending] = useActionState(registerAction, initialState);
  const t = useTranslations("auth");

  const fields: Field[] = [
    {
      name: "fullName",
      label: t("register.fullName"),
      placeholder: t("register.fullNamePlaceholder"),
      autoComplete: "name",
    },
    {
      name: "email",
      label: t("shared.email"),
      type: "email",
      placeholder: "you@example.com",
      required: true,
      autoComplete: "email",
    },
    {
      name: "password",
      label: t("shared.password"),
      type: "password",
      placeholder: t("shared.passwordPlaceholder"),
      required: true,
      autoComplete: "new-password",
    },
  ];

  return (
    <form action={formAction} style={FORM_STYLE}>
      <AuthFields
        fields={fields}
        state={state}
        isPending={isPending}
        submitLabel={t("register.submit")}
        pendingLabel={t("register.pending")}
        nextPath={nextPath}
      />
    </form>
  );
}
