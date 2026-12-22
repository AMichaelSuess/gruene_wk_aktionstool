import { describe, expect, it } from "vitest";
import { failedStatus, STATUS_SENT, unsubscribedName, unsubscribedStatus } from "@/lib/email-log";

describe("email log status", () => {
  it("writes the English values", () => {
    expect(STATUS_SENT).toBe("SENT");
    expect(failedStatus(new Error("Connection closed"))).toBe("FAILED: Connection closed");
    expect(failedStatus("not an error")).toBe("FAILED: Unknown error");
    expect(unsubscribedStatus("Max", "Muster")).toBe("UNSUBSCRIBED: Max Muster");
  });

  it("reads the name back, with a multi-part last name", () => {
    expect(unsubscribedName(unsubscribedStatus("Anna", "von der Heide"))).toEqual({
      firstName: "Anna",
      lastName: "von der Heide",
    });
  });

  it("reads the name after the first colon, whatever the prefix", () => {
    expect(unsubscribedName("ABMELDUNG: Max Muster")).toEqual({ firstName: "Max", lastName: "Muster" });
  });
});
