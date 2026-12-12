import { describe, expect, it } from "vitest";
import { fmtCurrency } from "./format";

describe("fmtCurrency", () => {
  it("formats BRL values using pt-BR conventions", () => {
    expect(fmtCurrency(1234.56, "BRL")).toMatch(/R\$\s?1\.234,56/);
  });

  it("formats USD values using en-US conventions", () => {
    expect(fmtCurrency(1234.56, "USD")).toBe("$1,234.56");
  });
});
