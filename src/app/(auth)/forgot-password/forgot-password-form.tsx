"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { forgotPasswordAction, type AuthFormState } from "../actions";
import { AuthFields, FORM_STYLE, type Field } from "../auth-form";

const initialState: AuthFormState = {};

export function ForgotPasswordForm() {
  const [state, formAction, isPending] = useActionState(forgotPasswordAction, initialState);
  const t = useTranslations("auth");

  const fields: Field[] = [
    {
      name: "email",
      label: t("shared.email"),
      type: "email",
      placeholder: "you@example.com",
      required: true,
      autoComplete: "email",
    },
  ];

  // Gửi xong thì thay hẳn form bằng thông điệp, không để lại nút bấm.
  // Người dùng không nhận được thư sẽ bấm lại liên tục, mà mỗi lần bấm là một
  // token mới làm token cũ hết hiệu lực — họ tự vô hiệu hoá đúng cái link vừa
  // tới nơi.
  if (state.success) {
    return (
      <div className="alert alert-success" role="status">
        {state.success}
      </div>
    );
  }

  return (
    <form action={formAction} style={FORM_STYLE}>
      <AuthFields
        fields={fields}
        state={state}
        isPending={isPending}
        submitLabel={t("forgotPassword.submit")}
        pendingLabel={t("forgotPassword.pending")}
      />
    </form>
  );
}
