"use client";

import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { createRoleAction, type RoleFormState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const initialState: RoleFormState = {};

export function RoleCreateForm() {
  const [state, formAction, isPending] = useActionState(createRoleAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const t = useTranslations("admin.roles.createForm");

  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  return (
    <form
      ref={formRef}
      action={formAction}
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
    >
      <div className="form-grid">
        <Input
          id="new-role-key"
          name="key"
          placeholder={t("keyPlaceholder")}
          required
          error={state.fieldErrors?.key?.[0]}
          hint={t("keyHint")}
        />

        <Input
          id="new-role-name"
          name="name"
          placeholder={t("namePlaceholder")}
          required
          error={state.fieldErrors?.name?.[0]}
        />

        <Input
          id="new-role-description"
          name="description"
          placeholder={t("descriptionPlaceholder")}
          error={state.fieldErrors?.description?.[0]}
        />
      </div>

      <div className="form-actions">
        <Button type="submit" disabled={isPending}>
          {isPending ? t("submitting") : t("submit")}
        </Button>
      </div>

      {state.error && (
        <div className="alert alert-danger" role="alert">
          {state.error}
        </div>
      )}

      {state.success && (
        <div className="alert alert-success" role="status">
          {state.success}
        </div>
      )}
    </form>
  );
}
