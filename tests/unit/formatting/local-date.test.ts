import { afterAll, describe, expect, it } from "vitest";
import { toLocalIsoDate } from "@/lib/formatting/local-date";

const originalTz = process.env.TZ;

afterAll(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

describe("toLocalIsoDate", () => {
  it("UTC日付とずれる時間帯でも利用者のローカル日付を返す", () => {
    process.env.TZ = "Asia/Tokyo";
    // 2026-01-01 05:00 JST。UTCではまだ2025-12-31。
    expect(toLocalIsoDate(new Date(2026, 0, 1, 5, 0, 0))).toBe("2026-01-01");
  });

  it("月日を2桁にゼロ埋めする", () => {
    process.env.TZ = "Asia/Tokyo";
    expect(toLocalIsoDate(new Date(2026, 8, 9, 12, 0, 0))).toBe("2026-09-09");
  });
});
