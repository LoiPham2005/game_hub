"use client";

import { Check, Link2, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useDialog } from "@/components/ui/dialog";

/** Chép link phòng. Dùng chung cho nút trên đầu phòng và thẻ mời. */
export function useCopyLink() {
  const t = useTranslations("games.room");
  const dialog = useDialog();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2_000);
    } catch {
      // Không có quyền clipboard (http trong mạng LAN): đưa link ra để chép tay.
      await dialog.alert(t("copyLink"), window.location.href);
    }
  }
  return { copied, copy };
}

/** Mã QR và nút gửi link, hiện khi phòng còn ghế trống. Chỉ dựng phía trình duyệt. */
export function InviteCard({ gameName }: { gameName: string }) {
  const t = useTranslations("games");
  const { copied, copy } = useCopyLink();
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    // Nạp động: chỉ người đang chờ bạn mới cần thư viện QR.
    void import("qrcode")
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(window.location.href, { width: 480, margin: 2 }),
      )
      .then((url) => {
        if (active) setQr(url);
      })
      // Không vẽ được QR thì vẫn còn nút gửi link.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function share() {
    try {
      await navigator.share({
        title: t("invite.titleNoHost", { game: gameName }),
        url: window.location.href,
      });
    } catch {
      // Người dùng đóng bảng chia sẻ.
    }
  }

  return (
    <div className="mt-6 border-t border-line pt-6">
      <div className="mx-auto size-48 overflow-hidden rounded-token-md bg-white ring-1 ring-line">
        {qr && (
          // eslint-disable-next-line @next/next/no-img-element -- ảnh data: tạo tại chỗ, không có gì để tối ưu
          <img src={qr} alt={t("invite.qrAlt")} className="size-full" />
        )}
      </div>
      <p className="mt-3 text-muted">{t("invite.hint")}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button variant="outline" onClick={() => void copy()}>
          {copied ? (
            <Check className="mr-2 size-4" aria-hidden="true" />
          ) : (
            <Link2 className="mr-2 size-4" aria-hidden="true" />
          )}
          {t(copied ? "room.copied" : "room.copyLink")}
        </Button>
        {"share" in navigator && (
          <Button variant="outline" onClick={() => void share()}>
            <Share2 className="mr-2 size-4" aria-hidden="true" />
            {t("invite.share")}
          </Button>
        )}
      </div>
    </div>
  );
}
