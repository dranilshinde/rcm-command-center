import { describe, expect, it } from "vitest";
import {
  MAX_PROOF_BYTES,
  fieldSubmissionSchema,
  proofExtension,
  proofFileError,
} from "../field-submission";

const base = {
  claimId: "11111111-1111-4111-8111-111111111111",
  submittedAt: "2026-12-13T12:00:00.000Z",
  externalClaimNo: null,
  notes: null,
  proofPath:
    "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/33333333-3333-4333-8333-333333333333.jpg",
  originalFileName: "stamped-acknowledgement.jpg",
};

describe("field submission rules", () => {
  it("requires an inward reference, recipient and proof for hand delivery", () => {
    const value = {
      ...base,
      channel: "hand_delivery",
      acknowledgementRef: "INW-1042",
      receivedBy: "TPA counter officer",
      courierName: null,
    };
    expect(fieldSubmissionSchema.parse(value)).toMatchObject({
      channel: "hand_delivery",
      acknowledgementRef: "INW-1042",
    });
    expect(fieldSubmissionSchema.safeParse({ ...value, receivedBy: "" }).success).toBe(false);
    expect(fieldSubmissionSchema.safeParse({ ...value, acknowledgementRef: "" }).success).toBe(
      false,
    );
    expect(
      fieldSubmissionSchema.safeParse({ ...value, proofPath: "unrelated/file.jpg" }).success,
    ).toBe(false);
  });

  it("requires a courier name and AWB reference for courier dispatch", () => {
    const value = {
      ...base,
      channel: "courier",
      acknowledgementRef: "AWB78451290IN",
      receivedBy: null,
      courierName: "India Post Speed Post",
    };
    expect(fieldSubmissionSchema.parse(value)).toMatchObject({
      channel: "courier",
      acknowledgementRef: "AWB78451290IN",
    });
    expect(fieldSubmissionSchema.safeParse({ ...value, courierName: null }).success).toBe(false);
    expect(fieldSubmissionSchema.safeParse({ ...value, acknowledgementRef: "A" }).success).toBe(
      false,
    );
  });

  it("accepts only supported proof types and enforces the 10 MB PDF limit", () => {
    expect(proofFileError({ type: "image/jpeg", size: 4_000_000 })).toBeNull();
    expect(proofFileError({ type: "application/pdf", size: MAX_PROOF_BYTES })).toBeNull();
    expect(proofFileError({ type: "application/pdf", size: MAX_PROOF_BYTES + 1 })).toContain(
      "10 MB",
    );
    expect(proofFileError({ type: "image/gif", size: 1000 })).toContain("JPG");
    expect(proofExtension("image/jpeg")).toBe("jpg");
    expect(proofExtension("application/pdf")).toBe("pdf");
  });
});
