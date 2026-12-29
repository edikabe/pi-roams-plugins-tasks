import assert from "node:assert/strict";
import { it } from "node:test";
import { columnsOf, newCard } from "../src/cards.ts";
import { inScope, resolveScope } from "../src/discussions.ts";
import { ancestors, spaceLabels, spaceMembers, spaceValue } from "../src/spaces.ts";

const row = (workspace: string, ...parents: string[]) => ({
	workspace,
	name: "Same name",
	path: [...parents, workspace].map((workspace) => ({ workspace })),
});
const rows = [
	row("root"),
	row("a", "root"),
	row("b", "root", "a"),
	row("c", "root"),
	row("here", "root", "a", "b"),
	row("other", "root", "a"),
	row("outside", "root", "c"),
];
it("offers only the containing spaces nearest first, including Global, by ID not name", () => {
	assert.deepEqual(
		ancestors(rows, "here").map((r) => r.workspace),
		["b", "a", "root"],
	);
	assert.deepEqual(ancestors(rows), []);
	assert.deepEqual(ancestors(rows, "unknown"), []);
	assert.deepEqual(ancestors([row("root"), row("chat", "root")], "chat"), [row("root")]);
	assert.deepEqual(
		ancestors(
			rows.filter((r) => r.workspace !== "a"),
			"here",
		).map((r) => r.workspace),
		["b", "root"],
	);
	assert.deepEqual(ancestors([{ workspace: "x", path: [] }], "x"), []);
});
it("matches direct and nested sessions once via either link; excludes unrelated and unavailable cards", () => {
	const scope = spaceValue("a");
	const members = spaceMembers(rows, scope);
	const cards = [
		{ session: "here" },
		{ discussions: ["other", "here"] },
		{ session: "outside", discussions: ["here"] },
		{ session: "outside" },
		{},
		{ discussions: ["missing"] },
	];
	assert.deepEqual(
		cards.filter((c) => inScope(c, scope, "here", members)),
		cards.slice(0, 3),
	);
	assert.equal(inScope(cards[0]!, scope, "here"), false);
	assert.equal(spaceMembers(rows, spaceValue("missing")).size, 0);
	assert.equal(
		cards.filter((c) => inScope(c, spaceValue("root"), "here", spaceMembers(rows, spaceValue("root")))).length,
		4,
	);
});
it("follows moves and renames without changing stored cards or leaking hidden Done cards into cleanup", () => {
	const scope = spaceValue("b");
	const moved = rows.map((r) =>
		r.workspace === "other" ? row("other", "root", "a", "b") : { ...r, name: "Renamed" },
	);
	const cards = ["here", "other", "outside", "here"].map((session, i) => ({
		...newCard({ title: i === 3 ? "Hidden" : "Match", column: "done" }, String(i), 0)!,
		session,
	}));
	function visible(tree: typeof rows) {
		const members = spaceMembers(tree, scope);
		return columnsOf(
			cards.filter((c) => inScope(c, scope, "here", members)),
			"match",
		)
			.find((c) => c.column === "done")
			?.cards.map((c) => c.id);
	}
	assert.deepEqual(visible(rows), ["0"]);
	assert.deepEqual(visible(moved), ["0", "1"]);
	assert.deepEqual(visible(rows), ["0"]);
});

it("keeps valid filters, falls back to this discussion after a move and never expands to all in a pane", () => {
	const options = [
		{ value: "allTasks" },
		{ value: "thisDiscussion" },
		{ value: "unlinked" },
		{ value: spaceValue("a") },
	] as const;
	for (const { value } of options) assert.equal(resolveScope(value, options, "chat"), value);
	assert.equal(resolveScope(spaceValue("lost"), options, "chat"), "thisDiscussion");
	assert.equal(resolveScope(spaceValue("lost"), [], "chat"), "thisDiscussion");
	assert.equal(resolveScope("thisDiscussion", [{ value: "allTasks" }, { value: "unlinked" }]), "allTasks");
});
it("shows a visible path for repeated names only, without mutating the order", () => {
	assert.deepEqual(spaceLabels([]), []);
	assert.deepEqual(spaceLabels(["Design", "Global"]), ["Design", "Global"]);
	const names = ["Design", "Studio", "Studio", "Global"] as const;
	assert.deepEqual(spaceLabels(names), ["Design", "Global › Studio › Studio", "Global › Studio", "Global"]);
	assert.deepEqual(spaceLabels(["A", "B", "A"]), ["A › B › A", "B", "A"]);
});
