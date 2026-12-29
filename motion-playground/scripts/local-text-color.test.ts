import assert from "node:assert/strict";
import test from "node:test";
import { localTextColor, nextTextColorRevision } from "../src/overlay/localTextColor";

const defaults = { color: "#ddeeff" };

test("unchanged card color inherits the global text color", () => {
  assert.equal(localTextColor({ color: "#ddeeff" }, defaults), undefined);
});

test("an explicit card choice wins even when it equals the card default", () => {
  assert.equal(localTextColor({ color: "#ddeeff", __localTextColor: true }, defaults), "#ddeeff");
});

test("custom colors in older documents remain local overrides", () => {
  assert.equal(localTextColor({ color: "#2244aa" }, defaults), "#2244aa");
});

test("effects without a text color control do not acquire a local override", () => {
  assert.equal(localTextColor({ color: "#2244aa", __localTextColor: true }, {}), undefined);
});

test("a later global edit overrides an earlier card edit", () => {
  assert.equal(localTextColor({ color: "#2244aa", __localTextColor: true, __textColorRev: 10 }, defaults, "#b31818", 11), undefined);
});

test("a later card edit overrides the global color again", () => {
  assert.equal(localTextColor({ color: "#2244aa", __localTextColor: true, __textColorRev: 12 }, defaults, "#b31818", 11), "#2244aa");
});

test("rapid edits receive strictly increasing revisions", () => {
  const next = nextTextColorRevision({ inkColorRev: 50, cards: [{ params: { __textColorRev: 51 } }] }, [52]);
  assert.ok(next > 52);
});
