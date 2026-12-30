import { describe, expect, it } from "vitest";
import { shortPlace } from "../src/core/format";
import { job } from "./make";

describe("shortPlace", () => {
  const two = job({ id: "two", cities: ["Lahore", "Islamabad"], offices: [{ city: "Islamabad", area: "Gulberg Greens", basis: "company" }] });
  it("never shows another city's area to someone looking at one city", () => {
    expect(shortPlace(two, "Lahore")).toBe("Lahore");
    expect(shortPlace(two, "Islamabad")).toBe("Gulberg Greens");
  });
  it("names the city when the visitor has not chosen one", () => {
    expect(shortPlace(job({ id: "khi", cities: ["Karachi"], offices: [{ city: "Karachi", area: "Clifton", basis: "job" }] }), null)).toBe("Clifton, Karachi");
    expect(shortPlace(two, null)).toBe("Lahore, Islamabad");
  });
  it("says remote when the post names no city", () => expect(shortPlace(job({ id: "home", cities: [], offices: [], workMode: "remote", remoteFromPakistan: "yes" }), null)).toBe("Remote from Pakistan"));
});
