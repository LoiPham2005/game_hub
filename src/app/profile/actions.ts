"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { domainErrorState, validationErrorState } from "@/i18n/action-errors";
import { defineAction } from "@/lib/define-action";
import { DomainError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { profileFormSchema } from "@/schemas/user.schema";
import { userService } from "@/services/user.service";

export type ProfileFormState = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
};

export const saveProfileAction = defineAction(
  "profile:update:own",
  async ({ actorId }, input: unknown): Promise<ProfileFormState> => {
    const parsed = profileFormSchema.safeParse(input);
    if (!parsed.success) return validationErrorState(parsed.error);
    try {
      await userService.update(actorId, parsed.data, { actorId });
    } catch (error) {
      if (error instanceof DomainError) return domainErrorState(error);
      logger.error("Không lưu được hồ sơ", error, { userId: actorId });
      return { error: (await getTranslations("account.profile"))("failed") };
    }
    // Ảnh và tên nằm trên thanh đầu trang của mọi trang.
    revalidatePath("/", "layout");
    return {};
  },
);
