import { describe, expect, it } from "vitest";
import { normalizePhone, prettyPhone } from "@/lib/phone";
import { savePercent, taka, takaEn, toPaisa } from "@/lib/money";
import { bnDigits, enDigits } from "@/lib/bn";

describe("normalizePhone", () => {
  it.each([
    ["01712345678", "01712345678"],
    ["+8801712345678", "01712345678"],
    ["8801712345678", "01712345678"],
    ["008801712345678", "01712345678"],
    ["01712-345678", "01712345678"],
    ["017 1234 5678", "01712345678"],
    ["০১৭১২৩৪৫৬৭৮", "01712345678"],
    ["1712345678", "01712345678"],
    ["01312345678", "01312345678"],
  ])("%s -> %s", (input, out) => expect(normalizePhone(input)).toBe(out));

  it.each(["01212345678", "0171234567", "017123456789", "abc", "", "+1 202 555 0100"])("rejects %s", (input) =>
    expect(normalizePhone(input)).toBeNull(),
  );

  it("formats for display", () => expect(prettyPhone("01712345678")).toBe("01712-345678"));
});

describe("money", () => {
  it("formats paisa as Bangla taka with Indian grouping", () => {
    expect(taka(125000)).toBe("৳১,২৫০");
    expect(taka(1234567800)).toBe("৳১,২৩,৪৫,৬৭৮");
    expect(taka(12550)).toBe("৳১২৫.৫০");
    expect(taka(0)).toBe("৳০");
  });
  it("formats admin amounts in English digits", () => expect(takaEn(125000)).toBe("৳1,250"));
  it("parses taka input to paisa", () => {
    expect(toPaisa("1,250.50")).toBe(125050);
    expect(toPaisa("১২৫০")).toBe(125000);
    expect(toPaisa(99.99)).toBe(9999);
    expect(toPaisa("")).toBe(0);
  });
  it("computes save percent", () => {
    expect(savePercent(90000, 100000)).toBe(10);
    expect(savePercent(100000, 90000)).toBe(0);
    expect(savePercent(100000, null)).toBe(0);
  });
  it("converts digits both ways", () => {
    expect(bnDigits("2026")).toBe("২০২৬");
    expect(enDigits("২০২৬")).toBe("2026");
  });
});
