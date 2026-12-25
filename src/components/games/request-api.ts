import { apiPath } from "@/lib/api/version";

/** Gọi REST API của chính web; ném lỗi kèm thông báo đã dịch từ server. */
export async function requestApi<T>(
  path: `/${string}`,
  body?: unknown,
  method: "GET" | "DELETE" = "GET",
): Promise<T> {
  const response = await fetch(
    apiPath(path),
    body === undefined
      ? { method, cache: "no-store" }
      : {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const json = (await response.json()) as { data?: T; error?: { message: string } };
  if (!response.ok || json.data === undefined) {
    throw new Error(json.error?.message ?? response.statusText);
  }
  return json.data;
}
