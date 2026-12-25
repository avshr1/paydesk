import { describe, expect, it } from "vitest";
import {
  canTransition,
  displayStatus,
  isEditable,
  isPastDue,
  pastDueCutoff,
  shouldMarkOverdue,
} from "@/lib/invoice-status";

describe("canTransition", () => {
  it.each([
    ["DRAFT", "SENT"],
    ["SENT", "PAID"],
    ["SENT", "OVERDUE"],
    ["OVERDUE", "PAID"],
    ["SENT", "DRAFT"],
    ["OVERDUE", "DRAFT"],
  ] as const)("allows %s → %s", (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  it.each([
    ["DRAFT", "PAID"],
    ["OVERDUE", "SENT"],
    ["PAID", "SENT"],
    ["PAID", "DRAFT"],
  ] as const)("blocks %s → %s", (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });
});

describe("isEditable", () => {
  it("only allows editing drafts", () => {
    expect(isEditable("DRAFT")).toBe(true);
    expect(isEditable("SENT")).toBe(false);
    expect(isEditable("OVERDUE")).toBe(false);
    expect(isEditable("PAID")).toBe(false);
  });
});

describe("isPastDue", () => {
  const dueDate = new Date("2026-11-15T00:00:00Z");

  it("is not past due on the due date itself", () => {
    expect(isPastDue(dueDate, new Date("2026-11-15T23:59:59Z"))).toBe(false);
  });

  it("is past due the day after", () => {
    expect(isPastDue(dueDate, new Date("2026-11-16T00:00:00Z"))).toBe(true);
  });
});

describe("pastDueCutoff", () => {
  it("agrees with isPastDue at the boundary", () => {
    const now = new Date("2026-11-16T00:00:00Z");

    expect(pastDueCutoff(now)).toEqual(new Date("2026-11-15T00:00:00Z"));
    expect(isPastDue(pastDueCutoff(now), now)).toBe(true);
  });
});

describe("displayStatus", () => {
  const dueDate = new Date("2026-11-15T00:00:00Z");
  const onTime = new Date("2026-11-15T20:00:00Z");
  const late = new Date("2026-11-16T00:00:00Z");

  it("shows a late sent invoice as overdue before the daily job runs", () => {
    expect(displayStatus({ status: "SENT", dueDate }, onTime)).toBe("SENT");
    expect(displayStatus({ status: "SENT", dueDate }, late)).toBe("OVERDUE");
  });

  it.each(["DRAFT", "PAID", "OVERDUE"] as const)(
    "leaves %s alone",
    (status) => {
      expect(displayStatus({ status, dueDate }, late)).toBe(status);
    },
  );
});

describe("shouldMarkOverdue", () => {
  const dueDate = new Date("2026-11-15T00:00:00Z");
  const later = new Date("2026-11-20T12:00:00Z");

  it("marks late sent invoices", () => {
    expect(shouldMarkOverdue({ status: "SENT", dueDate }, later)).toBe(true);
  });

  it("ignores drafts, paid, and already-overdue invoices", () => {
    expect(shouldMarkOverdue({ status: "DRAFT", dueDate }, later)).toBe(false);
    expect(shouldMarkOverdue({ status: "PAID", dueDate }, later)).toBe(false);
    expect(shouldMarkOverdue({ status: "OVERDUE", dueDate }, later)).toBe(
      false,
    );
  });

  it("ignores sent invoices that aren't due yet", () => {
    const early = new Date("2026-11-10T12:00:00Z");
    expect(shouldMarkOverdue({ status: "SENT", dueDate }, early)).toBe(false);
  });
});
