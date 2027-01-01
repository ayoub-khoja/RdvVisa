import { describe, expect, it } from "vitest";
import { renderTone, TONES } from "@/lib/alarm-tones";

const RATE = 48_000;

describe.each(TONES)("sonnerie $id", ({ id, seconds }) => {
  const samples = renderTone(id, RATE);

  it("est forte, sans saturer ni claquer quand elle recommence", () => {
    const loudest = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    expect(samples.length).toBe(seconds * RATE);
    expect(loudest).toBeGreaterThan(0.85);
    expect(loudest).toBeLessThanOrEqual(0.91);
    expect(Math.abs(samples.reduce((sum, value) => sum + value, 0) / samples.length)).toBeLessThan(0.01);
    expect(Math.abs(samples[0]! - samples.at(-1)!)).toBeLessThan(0.1);
  });

  it("ne laisse jamais une demi-seconde de silence", () => {
    for (let from = 0; from + RATE / 2 <= samples.length; from += RATE / 10) {
      const part = samples.subarray(from, from + RATE / 2);
      expect(Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / part.length)).toBeGreaterThan(0.05);
    }
  });
});
