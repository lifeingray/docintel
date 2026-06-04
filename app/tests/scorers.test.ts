import { describe, expect, it } from "vitest";

import { citedIndices, isRefusal, scoreRagItem } from "../lib/eval/scorers";
import type { SearchHit } from "../lib/mlClient";

function ctx(...ids: string[]): SearchHit[] {
  return ids.map((id, i) => ({
    id: `${id}-${i}`,
    text: "…",
    metadata: { article_id: id, title: id, category: "c", section: "s", source: `data/kb/${id}.md` },
    score: 0.9,
  }));
}

describe("isRefusal / citedIndices", () => {
  it("detects the refusal marker case-insensitively", () => {
    expect(isRefusal("I don't have that in the knowledge base.")).toBe(true);
    expect(isRefusal("Sure, the answer is 60 minutes.")).toBe(false);
  });
  it("extracts inline [n] citation indices", () => {
    expect(citedIndices("foo [1] bar [2][3]")).toEqual([1, 2, 3]);
    expect(citedIndices("no citations here")).toEqual([]);
  });
});

describe("scoreRagItem", () => {
  it("scores a correct refusal as correct", () => {
    const s = scoreRagItem({ refusal: true }, "I don't have that in the knowledge base.", ctx("KB-002"));
    expect(s.refusalCorrect).toBe(true);
    expect(s.citationValid).toBe(true);
    expect(s.retrievalHit).toBeNull();
  });

  it("flags a non-refusal when refusal was expected", () => {
    const s = scoreRagItem({ refusal: true }, "Here you go [1]", ctx("KB-002"));
    expect(s.refusalCorrect).toBe(false);
  });

  it("counts a retrieval hit and valid citation", () => {
    const s = scoreRagItem({ articles: ["KB-001"] }, "Reset link lasts 60 minutes [1]", ctx("KB-001", "KB-003"));
    expect(s.retrievalHit).toBe(true);
    expect(s.citationValid).toBe(true);
  });

  it("flags a retrieval miss when the expected article wasn't retrieved", () => {
    const s = scoreRagItem({ articles: ["KB-099"] }, "Answer [1]", ctx("KB-001"));
    expect(s.retrievalHit).toBe(false);
  });

  it("treats an empty expect as answerable (retrieval n/a); refusal fails it", () => {
    const refused = scoreRagItem({}, "I don't have that in the knowledge base.", ctx("KB-002"));
    expect(refused.retrievalHit).toBeNull();
    expect(refused.citationValid).toBe(false);

    const answered = scoreRagItem({}, "Yes, 30% student discount [1]", ctx("KB-009"));
    expect(answered.citationValid).toBe(true);
  });

  it("rejects an out-of-range citation index", () => {
    const s = scoreRagItem({ articles: ["KB-001"] }, "Answer [2]", ctx("KB-001")); // only 1 context
    expect(s.citationValid).toBe(false);
  });
});
