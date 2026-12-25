"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { loginAction, verifyTwoFactorAction, type AuthFormState } from "../actions";
import { AuthFields, FORM_STYLE, type Field } from "../auth-form";
import { TwoFactorForm } from "./two-factor-form";

const initialState: AuthFormState = {};

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const [state, formAction, isPending] = useActionState(loginAction, initialState);
  const t = useTranslations("auth");

  const fields: Field[] = [
    {
      name: "identifier",
      label: t("login.identifier"),
      placeholder: "you@example.com",
      required: true,
      autoComplete: "username",
    },
    {
      name: "password",
      label: t("shared.password"),
      type: "password",
      placeholder: "••••••••",
      required: true,
      autoComplete: "current-password",
    },
  ];

  /*
   * Hai form RIÊNG BIỆT, không phải một form đổi trường.
   *
   * `useActionState` gắn liền với MỘT action. Nhét cả hai bước vào một form
   * buộc action đăng nhập phải tự đoán mình đang ở bước nào theo dữ liệu gửi
   * lên — và đoán sai một lần là bỏ qua luôn lớp thứ hai.
   */
  if (state.twoFactorToken) {
    return (
      <TwoFactorForm
        challengeToken={state.twoFactorToken}
        nextPath={nextPath}
        action={verifyTwoFactorAction}
      />
    );
  }

  return (
    <form action={formAction} style={FORM_STYLE}>
      <AuthFields
        fields={fields}
        state={state}
        isPending={isPending}
        submitLabel={t("login.submit")}
        pendingLabel={t("login.pending")}
        nextPath={nextPath}
      />
    </form>
  );
}
