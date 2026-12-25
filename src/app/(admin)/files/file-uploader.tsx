"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { API_PREFIX } from "@/lib/api/version";
import { Button } from "@/components/ui/button";

type ApiEnvelope<T> = { data?: T; error?: { message?: string; fields?: Record<string, string[]> } };

/**
 * Gửi request có theo dõi tiến độ. Dùng XHR vì `fetch` chưa báo tiến độ TẢI LÊN — với tệp vài chục
 * MB, thanh tiến độ là thứ duy nhất cho người dùng biết trang chưa treo.
 */
function send(
  method: string,
  url: string,
  body: XMLHttpRequestBodyInit,
  headers: Record<string, string>,
  onProgress: (ratio: number) => void,
  connectionLostMessage: string,
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText });
    xhr.onerror = () => reject(new Error(connectionLostMessage));
    xhr.send(body);
  });
}

function readError(text: string, fallback: string): string {
  try {
    const parsed = JSON.parse(text) as ApiEnvelope<unknown>;
    return parsed.error?.fields?.file?.[0] ?? parsed.error?.message ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * Tải tệp lên thư viện qua REST `POST /api/v1/files` (cookie phiên, multipart) — CÙNG luật với app
 * mobile: máy chủ kiểm trọn nội dung, tự suy nhóm từ Content-Type nên client không gửi `kind`.
 *
 * `retain=true`: tệp tải từ thư viện không gắn vào bản ghi nào, thiếu cờ này thì bị dọn sau 24 giờ.
 */
export function FileUploader() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const t = useTranslations("admin.files.uploader");
  const httpErrorMessage = (status: number) => t("httpError", { status });

  async function uploadOne(file: File) {
    const form = new FormData();
    form.append("file", file);
    form.append("retain", "true");
    const res = await send(
      "POST",
      `${API_PREFIX}/files`,
      form,
      {},
      setProgress,
      t("connectionLost"),
    );
    if (res.status !== 201) throw new Error(readError(res.text, httpErrorMessage(res.status)));
  }

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);

    for (const [index, file] of [...files].entries()) {
      setStatus(t("uploadingItem", { current: index + 1, total: files.length, name: file.name }));
      setProgress(0);
      try {
        await uploadOne(file);
      } catch (cause) {
        setError(`${file.name}: ${cause instanceof Error ? cause.message : t("uploadFailed")}`);
        break;
      }
    }

    setStatus(null);
    setProgress(null);
    if (inputRef.current) inputRef.current.value = "";
    router.refresh();
  }

  const busy = status !== null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          accept="image/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
          onChange={(event) => void handleFiles(event.target.files)}
        />
        <Button type="button" disabled={busy} onClick={() => inputRef.current?.click()}>
          {busy ? t("uploading") : t("choose")}
        </Button>
        <span style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>{t("limits")}</span>
      </div>

      {busy && (
        <div>
          <div style={{ fontSize: "0.9rem", marginBottom: 6 }}>{status}</div>
          <progress max={1} value={progress ?? 0} style={{ width: "100%" }} />
        </div>
      )}
      {error && <div className="alert alert-danger">{error}</div>}
    </div>
  );
}
