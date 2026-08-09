import { describe, expect, it } from "vitest";
import {
  DEFAULT_BASE_SPEED,
  baseSpeedAfterSession,
  baseSpeedToCruiseMultiplier,
  cruiseMultiplierToBaseSpeed,
} from "./cruise.js";

describe("cruise speed conversion", () => {
  it("maps the 300 WPM-equivalent baseline to 1.00×", () => {
    expect(baseSpeedToCruiseMultiplier(DEFAULT_BASE_SPEED)).toBe(1);
    expect(baseSpeedToCruiseMultiplier(420)).toBeCloseTo(1.4);
  });

  it("stores a reached multiplier as an absolute WPM-equivalent", () => {
    expect(cruiseMultiplierToBaseSpeed(1.24)).toBeCloseTo(372);
    expect(baseSpeedAfterSession(300, 1.24, true)).toBeCloseTo(372);
  });

  it("keeps the previous cruise after an interrupted session", () => {
    expect(baseSpeedAfterSession(360, 0.8, false)).toBe(360);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "falls back safely for an invalid value: %s",
    (value) => {
      expect(baseSpeedToCruiseMultiplier(value)).toBe(1);
      expect(cruiseMultiplierToBaseSpeed(value)).toBe(DEFAULT_BASE_SPEED);
    },
  );
});
