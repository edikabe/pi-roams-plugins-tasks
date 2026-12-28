import assert from "node:assert/strict";
import { it } from "node:test";
import { columnsOf, newCard } from "../src/cards.ts";
import { defaultScope, editLinks, inScope, linkChanges } from "../src/discussions.ts";

it("defaults to all in the app, current in a pane and never matches an absent session", () => {
	assert.equal(defaultScope(), "allTasks");
	assert.equal(defaultScope("a"), "thisDiscussion");
	assert.equal(inScope({}, "thisDiscussion"), false);
	assert.ok(inScope({}, "unlinked"));
	assert.ok(inScope({ discussions: [] }, "unlinked"));
	assert.ok(inScope({}, "allTasks"));
});
it("includes launched sessions and each associated discussion, but no unrelated ones", () => {
	const card = { session: "s", discussions: ["a", "b"] };
	for (const id of ["s", "a", "b"]) assert.ok(inScope(card, "thisDiscussion", id));
	assert.ok(!inScope(card, "thisDiscussion", "c"));
	assert.ok(!inScope({ session: "s" }, "unlinked"));
	assert.ok(!inScope({ discussions: ["a"] }, "unlinked"));
});
it("intersects title and discussion before counting and cleaning completed cards", () => {
	const cards = ["a", "a", "b"].map((id, i) => ({
		...newCard({ title: i === 1 ? "Other" : "Bank", column: "done" }, String(i), 0)!,
		discussions: [id],
	}));
	const done = columnsOf(
		cards.filter((c) => inScope(c, "thisDiscussion", "a")),
		"bank",
	).find((c) => c.column === "done");
	assert.deepEqual(
		done?.cards.map((c) => c.id),
		["0"],
	);
});
it("saves only requested edits and keeps concurrent links without duplicates", () => {
	const before = ["a", "b"];
	assert.deepEqual(linkChanges(before, ["b", "a"]), {});
	const patch = linkChanges(before, ["b", "c"]);
	assert.deepEqual(patch, { attach: "c", detach: ["a"] });
	assert.deepEqual(editLinks([...before, "d", "c"], patch.attach, patch.detach), ["b", "d", "c"]);
	assert.deepEqual(editLinks(before, undefined, ["a", "b"]), []);
	assert.deepEqual(before, ["a", "b"]);
});
