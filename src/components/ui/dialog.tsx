"use client";

import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button } from "./button";
import { Input } from "./input";

type ConfirmOptions = {
  message: string;
  /** Viết đúng việc sẽ làm ("Rời phòng"), đừng viết "OK". */
  confirmLabel: string;
  /** Việc không hoàn tác được: nút màu đỏ. */
  destructive?: boolean;
};
type PromptOptions = { message: string; defaultValue: string; confirmLabel: string };

type Dialogs = {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** Trả `null` khi người dùng đóng hộp thoại. */
  prompt: (options: PromptOptions) => Promise<string | null>;
  /** Báo một điều; `copyText` hiện thêm ô chữ đã bôi đen sẵn để chép tay. */
  alert: (message: string, copyText?: string) => Promise<void>;
};

type Request = {
  id: number;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  input?: { defaultValue: string; readOnly: boolean };
  resolve: (value: string | null) => void;
};

const DialogContext = createContext<Dialogs | null>(null);

/** Hộp thoại chung của cả app, thay cho `window.confirm/prompt/alert` (ESLint chặn ba hàm đó). */
export function useDialog(): Dialogs {
  const dialogs = useContext(DialogContext);
  if (!dialogs) throw new Error("useDialog phải nằm trong DialogProvider");
  return dialogs;
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);
  const current = useRef<Request | null>(null);
  const nextId = useRef(0);

  const open = useCallback(
    (options: Omit<Request, "id" | "resolve">) =>
      new Promise<string | null>((resolve) => {
        // Mỗi lúc một hộp thoại: cái đang mở coi như bị đóng.
        current.current?.resolve(null);
        current.current = { ...options, id: ++nextId.current, resolve };
        setRequest(current.current);
      }),
    [],
  );
  const settle = useCallback((closed: Request, value: string | null) => {
    closed.resolve(value);
    if (current.current !== closed) return;
    current.current = null;
    setRequest(null);
  }, []);

  const dialogs = useMemo<Dialogs>(
    () => ({
      confirm: async (options) => (await open(options)) !== null,
      prompt: ({ defaultValue, ...options }) =>
        open({ ...options, input: { defaultValue, readOnly: false } }),
      alert: async (message, copyText) => {
        const input =
          copyText === undefined ? undefined : { defaultValue: copyText, readOnly: true };
        await open({ message, input });
      },
    }),
    [open],
  );

  return (
    <DialogContext value={dialogs}>
      {children}
      {request && (
        <DialogBox
          key={request.id}
          request={request}
          onSettle={(value) => settle(request, value)}
        />
      )}
    </DialogContext>
  );
}

function DialogBox({
  request: { message, confirmLabel, destructive, input },
  onSettle,
}: {
  request: Request;
  onSettle: (value: string | null) => void;
}) {
  const t = useTranslations("common.dialog");
  const ref = useRef<HTMLDialogElement | null>(null);
  const result = useRef<string | null>(null);

  // `<dialog>` của trình duyệt lo sẵn giữ focus bên trong, phím Esc và trả focus về nút cũ.
  const mount = useCallback((element: HTMLDialogElement | null) => {
    ref.current = element;
    if (element && !element.open) element.showModal();
    element?.querySelector("input")?.select();
  }, []);
  const close = () => ref.current?.close();

  return (
    <dialog
      ref={mount}
      aria-labelledby="dialog-message"
      className="app-dialog"
      onClose={() => onSettle(result.current)}
      onClick={(event) => {
        // Khung bên trong phủ kín hộp thoại, nên bấm trúng chính nó tức là bấm ra nền.
        if (event.target === event.currentTarget) close();
      }}
    >
      <form
        className="p-6"
        onSubmit={(event) => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get("value");
          result.current = typeof value === "string" ? value : "";
          close();
        }}
      >
        <p id="dialog-message" className="text-lg font-semibold break-words">
          {message}
        </p>
        {input && (
          <div className="mt-4">
            <Input name="value" aria-labelledby="dialog-message" {...input} />
          </div>
        )}
        {/* Nút không làm gì đứng trước nên được focus sẵn: lỡ bấm Enter không mất gì. */}
        <div className="mt-6 flex justify-end gap-3">
          {confirmLabel && (
            <Button type="button" variant="outline" onClick={close}>
              {t(input ? "cancel" : "no")}
            </Button>
          )}
          <Button type="submit" variant={destructive ? "destructive" : "default"}>
            {confirmLabel ?? t("close")}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
