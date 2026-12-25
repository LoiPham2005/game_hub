"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { resetPasswordAction, type AuthFormState } from "../actions";
import { AuthFields, FORM_STYLE, type Field } from "../auth-form";

const initialState: AuthFormState = {};

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, isPending] = useActionState(resetPasswordAction, initialState);
  const t = useTranslations("auth");

  const fields: Field[] = [
    {
      name: "password",
      label: t("resetPassword.newPassword"),
      type: "password",
      placeholder: t("shared.passwordPlaceholder"),
      required: true,
      autoComplete: "new-password",
    },
  ];

  return (
    <form action={formAction} style={FORM_STYLE}>
      {/*
        Token đi kèm dưới dạng field ẩn thay vì đọc lại từ URL trong action:
        Server Action không thấy được URL của trang đã gọi nó. Đây cũng là lý
        do action phải tự validate lại token — field ẩn thì ai cũng sửa được.
      */}
      <input type="hidden" name="token" value={token} />

      <AuthFields
        fields={fields}
        state={state}
        isPending={isPending}
        submitLabel={t("resetPassword.submit")}
        pendingLabel={t("resetPassword.pending")}
      />
    </form>
  );
}
