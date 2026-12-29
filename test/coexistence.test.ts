import assert from "node:assert/strict";
import { it } from "node:test";
import { checkValue, BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { owner, TEST_MODEL_PROVIDER, testModelProvider, testServer } from "@earendil-works/pi-roam/v1/testing";
import { LegacyBoard } from "../src/own.server.ts";
import { AddArgs, Board, Column, LegacyColumn } from "../src/own.ts";
import { stage } from "./fixture.ts";

it("keeps the original five-column schema separate from the current board", () => {
	for (const column of ["backlog", "in-progress", "blocked", "review", "done"]) {
		assert.equal(checkValue(LegacyColumn, column), undefined);
		assert.equal(checkValue(Column, column), undefined);
	}
	for (const invalid of ["idea", "unknown", null, 42]) assert.ok(checkValue(LegacyColumn, invalid));
	assert.equal(checkValue(AddArgs, { title: "Later", column: "idea" }), undefined);
	assert.ok(checkValue(Column, "unknown"));
});

const legacy = process.env.LEGACY_TASKS;
const plugins = legacy ? [await stage(legacy, "original"), await stage(), TEST_MODEL_PROVIDER] : [];
it("imports local.tasks 0.4 once and keeps both boards independent", { skip: !legacy }, async () => {
	const t = await testServer({ plugins }, context);
	try {
		const as = await owner(t, context);
		const pi = await t.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
		await testModelProvider(t, { workspace: pi, by: as, script: ["Ready."] }, context);
		const client = await t.client(as, context);
		await client.root(async (ctx) => {
			const original = await ctx.get(LegacyBoard, {}, { readyTimeout: 5000 });
			const fork = await ctx.get(Board, {});
			await assert.rejects(fork.importLegacy({}, ctx), /no tasks to import/);
			const task = await original.add({ title: "Original", description: "Détail", priority: "urgent" }, ctx);
			const linked = await original.start({ task: task.id }, ctx);
			assert.ok(linked.session);
			await original.move({ task: task.id, column: "done" }, ctx);
			await original.add({ title: "Keep", column: "review" }, ctx);
			const source = await original.list({}, ctx);
			assert.deepEqual(await fork.list({}, ctx), []);
			await fork.importLegacy({}, ctx);
			assert.deepEqual(await fork.list({}, ctx), source);
			assert.equal(await fork.standing({ task: task.id }, ctx), "live");
			await assert.rejects(fork.importLegacy({}, ctx), /not empty/);
			await fork.clearDone({ tasks: [task.id] }, ctx);
			assert.deepEqual(
				await fork.list({}, ctx),
				source.filter((c) => c.id !== task.id),
			);
			assert.deepEqual(await original.list({}, ctx), source);
			assert.equal(await original.standing({ task: task.id }, ctx), "live");
		}, context);
		assert.deepEqual(t.errors, []);
	} finally {
		await t.close(context);
	}
});
