import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8");
const pantrySource = source.slice(source.indexOf("function Pantry"), source.indexOf("function MealPlan"));

describe("pantry form UI regression", () => {
  it("has accessible brand controls and focuses item name only after a successful submit", () => {
    expect(pantrySource).toContain('const itemNameRef = useRef<HTMLInputElement>(null);');
    expect(pantrySource).toContain('<label>Brand<input');
    expect(pantrySource).toContain('<label className="generic-control" htmlFor="allow-generic">');
    expect(pantrySource).toContain('id="allow-generic" type="checkbox" checked={form.allowGeneric}');
    expect(pantrySource).toContain('<span>Generic</span></label>');
    expect(pantrySource).toContain('ref={itemNameRef}');
    expect(pantrySource).toMatch(/await onCreate\(\{[\s\S]*?itemNameRef\.current\?\.focus\(\);/);
    expect(pantrySource).not.toMatch(/catch \(e\) \{[\s\S]*?itemNameRef\.current\?\.focus/);
  });
});
