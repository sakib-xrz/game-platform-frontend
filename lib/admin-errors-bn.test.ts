import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ADMIN_ERROR_MESSAGES, adminErrorInfo, adminFieldLabel, resolveAdminErrorCode } from "./admin-errors-bn";

const backendCodes = (): string[] => {
  const file = join(__dirname, "..", "..", "game-platform-backend", "src", "errors", "error-codes.ts");
  try {
    const text = readFileSync(file, "utf8");
    const list = text.slice(text.indexOf("ERROR_CODES = ["), text.indexOf("] as const"));
    return [...list.matchAll(/'([A-Z_]+)'/g)].map((match) => match[1]!);
  } catch {
    return [];
  }
};

describe("Bangla admin error messages", () => {
  it("has a Bangla explanation for every backend error code", () => {
    const codes = backendCodes();
    if (!codes.length) return; // backend repo not checked out next to the frontend
    expect(codes.filter((code) => !ADMIN_ERROR_MESSAGES[code])).toEqual([]);
  });

  it("says what happened and what to do next for every code", () => {
    for (const info of Object.values(ADMIN_ERROR_MESSAGES)) {
      expect(info.title.length).toBeGreaterThan(3);
      expect(info.next.length).toBeGreaterThan(3);
      expect(/[ঀ-৿]/.test(info.title + info.next)).toBe(true);
    }
  });

  it("falls back by status and treats no status as a network problem", () => {
    expect(resolveAdminErrorCode(undefined, 401)).toBe("ADMIN_AUTH_REQUIRED");
    expect(resolveAdminErrorCode("UNKNOWN_CODE", 504)).toBe("UPSTREAM_TIMEOUT");
    expect(resolveAdminErrorCode(undefined, 0)).toBe("NETWORK_ERROR");
    expect(adminErrorInfo("BET_CLOSED").title).toBe("বেটিং বন্ধ");
  });

  it("labels nested validation fields in Bangla", () => {
    expect(adminFieldLabel("config.max_daily_loss_coins")).toBe("দৈনিক সর্বোচ্চ লস (কয়েন)");
    expect(adminFieldLabel("options.2.unknown_field")).toBe("unknown field");
  });
});
