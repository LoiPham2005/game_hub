import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { VerificationService } from "./verification.service";
import { hashOpaqueToken } from "@/lib/opaque-token";

function createDb(record: unknown, claimedCount = 1) {
  return {
    $transaction: vi.fn().mockResolvedValue([]),
    verificationToken: {
      findUnique: vi.fn().mockResolvedValue(record),
      updateMany: vi.fn().mockResolvedValue({ count: claimedCount }),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      create: vi.fn(),
    },
  } as unknown as PrismaClient;
}

const valid = (extra: Record<string, unknown> = {}) => ({
  id: "vt-1",
  userId: "u1",
  type: "PASSWORD_RESET",
  destination: null,
  usedAt: null,
  expiresAt: new Date(Date.now() + 60_000),
  ...extra,
});

describe("VerificationService", () => {
  it("cấp token mới thì XOÁ token cũ cùng loại, trong một transaction", async () => {
    // Bấm "gửi lại" ba lần thì chỉ link cuối cùng còn hiệu lực.
    const db = createDb(null);

    await new VerificationService(db).issue("u1", "PASSWORD_RESET");

    expect(db.$transaction).toHaveBeenCalledOnce();
    expect(db.verificationToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1", type: "PASSWORD_RESET", usedAt: null },
    });
  });

  it("token dài và ngẫu nhiên, database chỉ giữ bản băm", async () => {
    const db = createDb(null);

    const link = await new VerificationService(db).issue("u1", "PASSWORD_RESET");

    expect(link.token.length).toBeGreaterThan(30);
    const created = vi.mocked(db.verificationToken.create).mock.calls[0]![0].data as {
      tokenHash: string;
    };
    expect(created.tokenHash).toBe(hashOpaqueToken(link.token));
    expect(created.tokenHash).not.toContain(link.token);
  });

  it("đổi token hợp lệ lấy userId và đích đến", async () => {
    const service = new VerificationService(createDb(valid({ destination: "moi@example.com" })));

    await expect(service.consume("token", "PASSWORD_RESET")).resolves.toEqual({
      userId: "u1",
      destination: "moi@example.com",
    });
  });

  it("từ chối token SAI LOẠI", async () => {
    // Không có chốt này thì một link xác thực email dùng được để đặt lại mật khẩu.
    const service = new VerificationService(createDb(valid({ type: "EMAIL_VERIFICATION" })));

    await expect(service.consume("token", "PASSWORD_RESET")).resolves.toBeNull();
  });

  it("từ chối token đã dùng và token hết hạn", async () => {
    const used = new VerificationService(createDb(valid({ usedAt: new Date() })));
    const expired = new VerificationService(
      createDb(valid({ expiresAt: new Date(Date.now() - 1) })),
    );

    await expect(used.consume("t", "PASSWORD_RESET")).resolves.toBeNull();
    await expect(expired.consume("t", "PASSWORD_RESET")).resolves.toBeNull();
  });

  it("hai request song song: chỉ một request giành được token", async () => {
    // `updateMany` với điều kiện `usedAt: null` trả 0 dòng nghĩa là request kia
    // vừa giành trước. Đọc-rồi-ghi thay vì làm thế này là token dùng được hai lần.
    const db = createDb(valid(), 0);

    await expect(new VerificationService(db).consume("t", "PASSWORD_RESET")).resolves.toBeNull();
  });
});

describe("VerificationService — destination", () => {
  it("lưu `destination` để biết mã đã gửi tới đâu", async () => {
    const db = createDb(null);

    await new VerificationService(db).issue("u1", "EMAIL_CHANGE", "moi@example.com");

    const created = vi.mocked(db.verificationToken.create).mock.calls[0]![0].data as {
      destination: string;
    };
    expect(created.destination).toBe("moi@example.com");
  });
});
