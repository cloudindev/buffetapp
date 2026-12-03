import { describe, expect, it } from "vitest";
import { resolveMenuPrice } from "./pricing";
import { INFINITY_PRICE_RULES, MENU_DEL_DIA_PRICE_RULES, TAKEAWAY_PRICE_RULES, withIds } from "./fixtures";
import { zonedToUtc, localParts } from "@/lib/time";

const TZ = "Europe/Madrid";
const restaurant = { timezone: TZ, holidays: ["2026-12-08", "2026-12-25", "2027-01-01", "2026-04-02"] };
const infinity = { priceRules: withIds(INFINITY_PRICE_RULES, "inf") };
const delDia = { priceRules: withIds(MENU_DEL_DIA_PRICE_RULES, "dia") };
const takeaway = { priceRules: withIds(TAKEAWAY_PRICE_RULES, "tk") };
const at = (date: string, time: string) => zonedToUtc(date, time, TZ);
const price = (menu: typeof infinity, d: Date) => {
  const r = resolveMenuPrice(menu, restaurant, d);
  return r ? [r.adultPrice, r.childPrice, r.label] : null;
};

describe("zonedToUtc / localParts", () => {
  it("round-trips across DST boundaries", () => {
    expect(at("2026-12-05", "21:00").toISOString()).toBe("2026-12-05T20:00:00.000Z");
    expect(at("2026-07-04", "21:00").toISOString()).toBe("2026-07-04T19:00:00.000Z");
    expect(at("2026-03-29", "14:00").toISOString()).toBe("2026-03-29T12:00:00.000Z");
    expect(at("2026-10-25", "14:00").toISOString()).toBe("2026-10-25T13:00:00.000Z");
    expect(localParts(new Date("2026-12-05T20:00:00Z"), TZ)).toMatchObject({ date: "2026-12-05", weekday: 6, hour: 21 });
  });
});

describe("resolveMenuPrice — Infinity", () => {
  it.each([
    ["Mon lunch", "2026-11-30", "13:00", [1890, 1290]],
    ["Tue lunch", "2026-12-01", "14:30", [1890, 1290]],
    ["Wed lunch last minute", "2026-12-02", "16:29", [1890, 1290]],
    ["Fri lunch", "2026-12-04", "13:30", [1890, 1290]],
    ["Mon dinner", "2026-11-30", "20:00", [2490, 1290]],
    ["Thu dinner", "2026-12-03", "23:00", [2490, 1290]],
    ["Fri dinner", "2026-12-04", "21:00", [2690, 1490]],
    ["Sat lunch", "2026-12-05", "13:30", [2690, 1490]],
    ["Sat dinner (E2E)", "2026-12-05", "21:00", [2690, 1490]],
    ["Sun lunch", "2026-12-06", "14:00", [2690, 1490]],
    ["Sun dinner", "2026-12-06", "22:00", [2690, 1490]],
    ["Holiday Tue lunch (Inmaculada)", "2026-12-08", "14:00", [2690, 1490]],
    ["Holiday Tue dinner", "2026-12-08", "21:00", [2690, 1490]],
    ["Holiday eve Mon lunch keeps weekday price", "2026-12-07", "14:00", [1890, 1290]],
    ["Holiday Fri (Navidad) lunch", "2026-12-25", "14:00", [2690, 1490]],
    ["Holiday Thursday (Jueves Santo) dinner", "2026-04-02", "21:00", [2690, 1490]],
  ])("%s", (_name, date, time, expected) => {
    expect(price(infinity, at(date, time))?.slice(0, 2)).toEqual(expected);
  });

  it("returns null outside service hours", () => {
    expect(price(infinity, at("2026-12-02", "17:00"))).toBeNull();
    expect(price(infinity, at("2026-12-02", "12:59"))).toBeNull();
    expect(price(infinity, at("2026-12-02", "23:30"))).toBeNull();
  });

  it("is correct the day DST starts (Sat 28 Mar → Sun 29 Mar 2026)", () => {
    expect(price(infinity, at("2026-03-28", "21:00"))?.slice(0, 2)).toEqual([2690, 1490]);
    expect(price(infinity, at("2026-03-29", "13:00"))?.slice(0, 2)).toEqual([2690, 1490]);
    // Monday after DST: 13:00 local = 11:00Z; a UTC-based implementation would say "closed"
    expect(price(infinity, new Date("2026-03-30T11:00:00Z"))?.slice(0, 2)).toEqual([1890, 1290]);
  });

  it("is correct the day DST ends (Sun 25 Oct 2026)", () => {
    expect(price(infinity, new Date("2026-10-25T12:00:00Z"))?.slice(0, 2)).toEqual([2690, 1490]); // 13:00 local
    expect(price(infinity, new Date("2026-10-26T12:00:00Z"))?.slice(0, 2)).toEqual([1890, 1290]); // Mon 13:00 local
    expect(price(infinity, new Date("2026-10-26T11:30:00Z"))).toBeNull(); // Mon 12:30 local
  });

  it("highest priority wins on overlap", () => {
    const menu = {
      priceRules: [
        ...withIds(INFINITY_PRICE_RULES, "inf"),
        { id: "promo", label: "Promo", daysOfWeek: [6], startTime: "20:00", endTime: "23:30", onHolidays: "ANY" as const, excludeHolidayEve: false, adultPrice: 1990, childPrice: 990, infantPrice: 0, priority: 99 },
      ],
    };
    expect(resolveMenuPrice(menu, restaurant, at("2026-12-05", "21:00"))?.id).toBe("promo");
    expect(resolveMenuPrice(menu, restaurant, at("2026-12-05", "14:00"))?.label).toBe("Fin de semana");
  });

  it("supports overnight windows (service belongs to previous day)", () => {
    const menu = {
      priceRules: [
        { id: "late", label: "Tarde-noche Sábado", daysOfWeek: [6], startTime: "20:00", endTime: "01:00", onHolidays: "ANY" as const, excludeHolidayEve: false, adultPrice: 3000, childPrice: 1500, infantPrice: 0, priority: 1 },
      ],
    };
    expect(resolveMenuPrice(menu, restaurant, at("2026-12-06", "00:30"))?.id).toBe("late"); // Sunday 00:30 → Saturday service
    expect(resolveMenuPrice(menu, restaurant, at("2026-12-06", "01:30"))).toBeNull();
    expect(resolveMenuPrice(menu, restaurant, at("2026-12-07", "00:30"))).toBeNull(); // Monday 00:30 → Sunday
  });

  it("includeHolidayEve matches eves regardless of weekday", () => {
    const menu = {
      priceRules: [
        { id: "eve", label: "Vísperas", daysOfWeek: [5], includeHolidayEve: true, startTime: "20:00", endTime: "23:30", onHolidays: "ANY" as const, excludeHolidayEve: false, adultPrice: 2690, childPrice: 1490, infantPrice: 0, priority: 1 },
      ],
    };
    expect(resolveMenuPrice(menu, restaurant, at("2026-12-07", "21:00"))?.id).toBe("eve"); // Monday, eve of 8 Dec
    expect(resolveMenuPrice(menu, restaurant, at("2026-11-30", "21:00"))).toBeNull(); // plain Monday
  });
});

describe("resolveMenuPrice — Menú del día", () => {
  it("applies Monday–Thursday lunch", () => {
    expect(price(delDia, at("2026-12-02", "14:00"))?.[0]).toBe(1690);
    expect(price(delDia, at("2026-12-03", "14:00"))?.[0]).toBe(1690);
  });
  it("does not apply on Friday, weekends, dinner, holidays or holiday eves", () => {
    expect(price(delDia, at("2026-12-04", "14:00"))).toBeNull();
    expect(price(delDia, at("2026-12-05", "14:00"))).toBeNull();
    expect(price(delDia, at("2026-12-02", "21:00"))).toBeNull();
    expect(price(delDia, at("2026-12-08", "14:00"))).toBeNull(); // holiday
    expect(price(delDia, at("2026-12-07", "14:00"))).toBeNull(); // eve of holiday
    expect(price(delDia, at("2026-12-31", "14:00"))).toBeNull(); // Thu, eve of 1 Jan 2027
    expect(price(delDia, at("2026-04-01", "14:00"))).toBeNull(); // Wed, eve of Jueves Santo
  });
});

describe("resolveMenuPrice — Takeaway", () => {
  it("applies every day", () => {
    expect(price(takeaway, at("2026-12-08", "20:00"))?.[0]).toBe(2790);
    expect(price(takeaway, at("2026-12-02", "13:00"))?.[0]).toBe(2790);
  });
});
