import { describe, expect, it } from "vitest";
import { isB3Ticker } from "../lib/brapi";

describe("isB3Ticker", () => {
  it.each(["VALE3", "PETR4", "ITSA4", "EMBJ3", "GRND3", "B3SA3"])("accepts %s", (ticker) => {
    expect(isB3Ticker(ticker)).toBe(true);
  });

  it.each(["AAPL", "MSFT"])("rejects %s", (ticker) => {
    expect(isB3Ticker(ticker)).toBe(false);
  });
});
