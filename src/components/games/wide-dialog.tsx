"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** Hộp thoại rộng có tiêu đề đứng yên và phần thân tự cuộn. Chỉ render khi đang mở. */
export function WideDialog({
  title,
  closeLabel,
  onClose,
  footer,
  children,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <dialog
      ref={(element) => {
        if (element && !element.open) element.showModal();
      }}
      aria-label={title}
      className="app-dialog app-dialog-wide"
      onClose={onClose}
      onClick={(event) => {
        // Khung bên trong phủ kín hộp thoại, nên bấm trúng chính nó tức là bấm ra nền.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div className="flex max-h-[85dvh] flex-col text-left">
        <div className="flex items-center gap-3 border-b border-line py-3 pr-3 pl-5">
          <h2 className="flex-1 text-xl font-extrabold">{title}</h2>
          <Button size="icon" variant="ghost" aria-label={closeLabel} onClick={onClose}>
            <X className="size-5" aria-hidden="true" />
          </Button>
        </div>
        <div className="overflow-y-auto p-4 sm:p-5">{children}</div>
        {footer && <div className="border-t border-line p-3 sm:px-5">{footer}</div>}
      </div>
    </dialog>
  );
}
