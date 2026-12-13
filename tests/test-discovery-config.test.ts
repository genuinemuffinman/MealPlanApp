import { describe, expect, it } from "vitest";
import vitestConfig from "../vitest.config";

describe("test discovery scope", () => {
  it("excludes nested worktrees and generated Next output", () => {
    expect(vitestConfig.test?.exclude).toEqual(
      expect.arrayContaining([".worktrees/**", ".next/**"]),
    );
  });
});
