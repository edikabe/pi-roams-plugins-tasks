import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import * as v1 from "@earendil-works/pi-roam/v1";
import * as server from "@earendil-works/pi-roam/v1/server";
import * as sessions from "@earendil-works/pi-roam/v1/sessions";
import * as testing from "@earendil-works/pi-roam/v1/testing";
import * as worker from "@earendil-works/pi-roam/v1/worker";
import { messages } from "../src/messages.ts";
import * as ownServer from "../src/own.server.ts";
import * as own from "../src/own.ts";
import { stage } from "./fixture.ts";

const ROOT = await stage();

describe("the board on a server", () => {
	const context = v1.BACKGROUND_CONTEXT;
	type Server = Awaited<ReturnType<typeof testing.testServer>>;
	type Harness = Awaited<ReturnType<typeof testing.testHarness>>;
	type Person = Awaited<ReturnType<typeof testing.owner>>;
	let t: Server;
	let h: Harness | undefined;

	beforeEach(async () => {
		t = await testing.testServer({ plugins: [ROOT, testing.TEST_MODEL_PROVIDER] }, context);
	});
	afterEach(async () => {
		try {
			await h?.close(context);
		} finally {
			h = undefined;
			await t?.close(context);
		}
	});

	/** Runs `fn` on the board as `who` holds it, over a link signed in as them (what their page does). */
	async function onBoard<T>(
		who: Person,
		fn: (board: Awaited<ReturnType<typeof held>>, ctx: Parameters<typeof held>[0]) => Promise<T>,
	): Promise<T> {
		const client = await t.client(who, context);
		return client.root(async (ctx) => fn(await held(ctx), ctx), context);
	}
	const held = (ctx: Parameters<Parameters<Server["host"]["root"]>[0]>[0]) => ctx.get(own.Board, {});

	it("lets an owner add, move, change and delete tasks, each change followed", async () => {
		await onBoard(await testing.owner(t, context), async (board, ctx) => {
			const wait = (what: string) => testing.within(what, ctx);
			assert.deepEqual(await v1.until(board.cards, (cards) => cards !== undefined, wait("the empty board")), []);

			const first = await board.add({ title: "  Write the plugin " }, ctx);
			assert.deepEqual(
				[first.title, first.description, first.priority, first.column],
				["Write the plugin", "", "none", "backlog"],
			);
			const second = await board.add(
				{ title: "Check it", description: "by hand", priority: "high", column: "review" },
				ctx,
			);
			await v1.until(board.cards, (cards) => cards?.length === 2, wait("two cards"));
			assert.deepEqual(
				(await board.list({}, ctx)).map(({ id }) => id),
				[first.id, second.id],
			);

			assert.equal((await board.move({ task: first.id, column: "in-progress" }, ctx)).column, "in-progress");
			const changed = await board.update({ task: first.id, priority: "urgent" }, ctx);
			assert.deepEqual(
				[changed.title, changed.priority, changed.column],
				["Write the plugin", "urgent", "in-progress"],
			);
			await assert.rejects(board.update({ task: first.id, title: "   " }, ctx), {
				code: "invalid",
				details: { message: messages.message("noTitle") },
			});
			await assert.rejects(board.move({ task: "nope" as typeof first.id, column: "done" }, ctx), /no task nope/);

			// A form's save: fields and column in one call.
			const saved = await board.update({ task: second.id, title: "Check it twice", column: "done" }, ctx);
			assert.deepEqual([saved.title, saved.priority, saved.column], ["Check it twice", "high", "done"]);

			await board.remove({ task: second.id }, ctx);
			const left = await v1.until(board.cards, (cards) => cards?.length === 1, wait("one card left"));
			assert.deepEqual(left, [changed]);
		});
		assert.deepEqual(t.errors, []);
	});

	it("clears only selected tasks still in Done", async () => {
		await onBoard(await testing.owner(t, context), async (board, ctx) => {
			const done = (title: string) => board.add({ title, column: "done" }, ctx);
			const a = await done("Shown");
			const b = await done("Reopened");
			const c = await done("Filtered out");
			await board.move({ task: b.id, column: "review" }, ctx);
			const tasks = [a.id, b.id];
			await board.clearDone({ tasks }, ctx);
			await board.clearDone({ tasks }, ctx);
			assert.deepEqual(new Set((await board.list({}, ctx)).map((card) => card.id)), new Set([b.id, c.id]));
		});
	});

	it("rejects a partial import and retains the unsent flag on a valid retry", async () => {
		await t.host.root(async (ctx) => {
			const store = await ctx.get(ownServer.BoardStore, {});
			const source = await store.add({ title: "Linked" }, ctx);
			await store.remove({ task: source.id }, ctx);
			const linked = { ...source, session: testing.ids.workspace("pending"), unsent: true };
			await assert.rejects(store.copyIntoEmpty({ cards: [linked, linked] }, ctx), /inconsistent legacy board/);
			assert.deepEqual(await store.list({}, ctx), []);
			await store.copyIntoEmpty({ cards: [linked] }, ctx);
			assert.deepEqual(await store.list({}, ctx), [linked]);
		}, context);
	});

	it("imports nothing when local.tasks is not installed", async () => {
		await onBoard(await testing.owner(t, context), async (board, ctx) => {
			await assert.rejects(board.importLegacy({}, ctx), /could not read local.tasks/);
			assert.deepEqual(await board.list({}, ctx), []);
		});
		assert.deepEqual(t.errors, []);
	});

	it("refuses someone who is no owner", async () => {
		const ann = await testing.person(t, { name: "Ann" }, context);
		await assert.rejects(
			onBoard(ann, (board, ctx) => board.add({ title: "Mine" }, ctx)),
			/owner/,
		);
	});

	it("gives agents the five tools, and an owner sees what they did", async () => {
		h = await testing.testHarness(t, { plugins: [ROOT] }, context);
		h.respond([
			worker.fauxAssistantMessage(
				[
					worker.fauxToolCall("codemode", {
						code:
							'const a = await tools.edikabe__tasks__tools__add({ title: "From an agent", priority: "low" }); ' +
							'const b = await tools.edikabe__tasks__tools__add({ title: "To delete" }); ' +
							'await tools.edikabe__tasks__tools__move({ task: a.id, column: "in-progress" }); ' +
							'await tools.edikabe__tasks__tools__update({ task: a.id, description: "started" }); ' +
							"await tools.edikabe__tasks__tools__remove({ task: b.id }); " +
							"const all = await tools.edikabe__tasks__tools__list({}); " +
							'const none = await tools.edikabe__tasks__tools__list({ column: "done" }); ' +
							"return { all: all.tasks, none: none.tasks.length };",
					}),
				],
				{ stopReason: "toolUse" },
			),
			worker.fauxAssistantMessage([worker.fauxText("Done.")]),
		]);
		assert.equal((await h.ask("Use the board.", context)).status, "done");
		const text = h.results()[0]!.text;
		const answer = JSON.parse(text.slice(text.indexOf("{")));
		assert.equal(answer.none, 0);
		assert.equal(answer.all.length, 1);
		const [task] = answer.all;
		assert.deepEqual(
			[task.title, task.description, task.priority, task.column],
			["From an agent", "started", "low", "in-progress"],
		);

		const cards = await onBoard(await testing.owner(t, context), (board, ctx) =>
			v1.until(board.cards, (now) => now?.length === 1, testing.within("the agent's card", ctx)),
		);
		assert.equal(cards?.[0]?.id, task.id);
		assert.deepEqual(task.discussions, [h.session]);
		assert.deepEqual(cards?.[0]?.discussions, task.discussions);
		assert.deepEqual(t.errors, []);
	});

	it("validates, adds and removes links without replacing the launch session", async () => {
		const who = await testing.owner(t, context);
		const pi = await t.host.root(async (ctx) => (await ctx.get(server.Things, {})).pi({}, ctx), context);
		const provider = await testing.testModelProvider(t, { workspace: pi, by: who, script: ["Ready"] }, context);
		const make = (name: string) =>
			t.host.root(
				async (root) =>
					(
						await server.makeWorkspace(
							await root.get(server.Things, {}),
							sessions.SessionWorkspace,
							{
								workspace: pi,
								name,
								input: { model: { provider, model: testing.ids.model("faux-1"), thinking: "off" } },
								by: { kind: "person", person: who.person },
							},
							root,
						)
					).workspace,
				context,
			);
		const a = await make("First");
		const b = await make("Second");
		await onBoard(who, async (board, ctx) => {
			await assert.rejects(board.add({ title: "Invalid", attach: pi }, ctx), /not a session/);
			const { id: task } = await board.add({ title: "Context", attach: a }, ctx);
			await board.update({ task, attach: b }, ctx);
			const launched = await board.start({ task }, ctx);
			assert.deepEqual(launched.discussions, [a, b]);
			assert.ok(launched.session);
			const moved = await board.move({ task, column: "done" }, ctx);
			assert.deepEqual(moved.discussions, [a, b]);
			const edited = await board.update({ task, detach: [a] }, ctx);
			assert.deepEqual(edited.discussions, [b]);
			assert.equal(edited.session, launched.session);
			const live = await v1.until(
				board.cards,
				(c) => c?.[0]?.discussions?.[0] === b,
				testing.within("updated links", ctx),
			);
			assert.deepEqual(live, [edited]);
			await board.clearDone({ tasks: [task] }, ctx);
			assert.deepEqual(await board.list({}, ctx), []);
		});
	});
	it("starts a session from a task: its first message the task, the card linked and in progress", async () => {
		const who = await testing.owner(t, context);
		const pi = await t.host.root(async (ctx) => (await ctx.get(server.Things, {})).pi({}, ctx), context);
		await testing.testModelProvider(t, { workspace: pi, by: who, script: ["On it."] }, context);

		await onBoard(who, async (board, ctx) => {
			const wait = (what: string) => testing.within(what, ctx);
			const task = await board.add({ title: "Fix the rail", description: "It jumps." }, ctx);
			const started = await board.start({ task: task.id }, ctx);
			assert.equal(started.column, "in-progress");
			assert.ok(started.session !== undefined, "the card names its session");
			assert.equal(started.unsent, undefined, "its session got its first message");
			assert.equal(await board.standing({ task: task.id }, ctx), "live");
			await assert.rejects(board.start({ task: task.id }, ctx), /started its session already/);
			const cards = await v1.until(board.cards, (now) => now?.[0]?.session !== undefined, wait("the linked card"));
			assert.deepEqual(cards, [started]);

			// The session: named by the task, the person's, and answering the task's words.
			const session = v1.sessionOf(started.session);
			const place = await ctx.get(v1.Workspace, { workspace: started.session });
			const info = await v1.until(place.info, (now) => now !== undefined, wait("the session's info"));
			assert.equal(info?.name, "Fix the rail");
			const said = await t.host.root(async (root) => {
				const control = await root.get(sessions.SessionControl, { session });
				for (;;) {
					const answer = await control.answer({ entries: 20 }, root);
					if (answer.state === "idle" && answer.answers.length > 0) return answer.answers;
					await new Promise((done) => setTimeout(done, 100));
				}
			}, wait("the session's answer"));
			assert.equal(said.at(-1)?.text, "On it.");
			// What the card reads of it, with no worker asked: it answered and asks nothing more.
			const activity = await v1.until(
				v1.withTicks(place, "present")!.activity,
				(now) => now?.attention === "none" && typeof now.summary?.answeredAt === "number",
				wait("the session at rest"),
			);
			assert.equal(activity?.attention, "none");

			// Archived, the card keeps its session and Start says why it does nothing; restored, it is as before.
			const move = v1.withTicks(await ctx.get(v1.Workspace, { workspace: pi }), "move")!;
			await move.archiveWorkspace({ workspace: started.session, archived: true }, ctx);
			assert.equal(await board.standing({ task: task.id }, ctx), "archived");
			await assert.rejects(board.start({ task: task.id }, ctx), /session is archived/);
			await move.archiveWorkspace({ workspace: started.session, archived: false }, ctx);
			assert.equal(await board.standing({ task: task.id }, ctx), "live");
			await assert.rejects(board.start({ task: task.id }, ctx), /started its session already/);

			// Removed, the task starts another.
			await move.removeWorkspace({ workspace: started.session }, ctx);
			assert.equal(await board.standing({ task: task.id }, ctx), "removed");
			const again = await board.start({ task: task.id }, ctx);
			assert.ok(again.session !== undefined && again.session !== started.session, "a new session");
			assert.equal(again.unsent, undefined);
			assert.equal(await board.standing({ task: task.id }, ctx), "live");
		});

		assert.deepEqual(t.errors, []);
	});

	it("sends the task again to a session that never got it", async () => {
		const who = await testing.owner(t, context);
		const pi = await t.host.root(async (ctx) => (await ctx.get(server.Things, {})).pi({}, ctx), context);
		const provider = await testing.testModelProvider(t, { workspace: pi, by: who, script: ["On it."] }, context);
		const model = { provider, model: testing.ids.model("faux-1"), thinking: "off" } as const;

		await onBoard(who, async (board, ctx) => {
			const task = await board.add({ title: "Fix the rail" }, ctx);
			// A start that stopped half way: the session made and linked, its first message never sent.
			const session = await t.host.root(async (root) => {
				const things = await root.get(server.Things, {});
				const made = await server.makeWorkspace(
					things,
					sessions.SessionWorkspace,
					{ workspace: pi, name: "Fix the rail", input: { model }, by: { kind: "person", person: who.person } },
					root,
				);
				await (await root.get(ownServer.BoardStore, {})).link({ task: task.id, session: made.workspace }, root);
				return made.workspace;
			}, context);
			const half = await v1.until(
				board.cards,
				(now) => now?.[0]?.session !== undefined,
				testing.within("the half-started card", ctx),
			);
			assert.deepEqual([half?.[0]?.session, half?.[0]?.unsent, half?.[0]?.column], [session, true, "in-progress"]);

			// Start takes it up: the same session, now with its message.
			const started = await board.start({ task: task.id }, ctx);
			assert.deepEqual([started.session, started.unsent], [session, undefined]);
			const said = await t.host.root(
				async (root) => {
					const control = await root.get(sessions.SessionControl, { session: v1.sessionOf(session) });
					for (;;) {
						const answer = await control.answer({ entries: 20 }, root);
						if (answer.state === "idle" && answer.answers.length > 0) return answer.answers;
						await new Promise((done) => setTimeout(done, 100));
					}
				},
				testing.within("the session's answer", ctx),
			);
			assert.equal(said.length, 1, "one message, one answer");
			await assert.rejects(board.start({ task: task.id }, ctx), /started its session already/);
		});
		assert.deepEqual(t.errors, []);
	});

	it("stays the owners' for an Admin of Pi who is no owner", async () => {
		const pi = await t.host.root(async (ctx) => (await ctx.get(server.Things, {})).pi({}, ctx), context);
		const admin = await testing.person(t, { name: "Ada", in: [pi], role: "admin" }, context);
		await assert.rejects(
			onBoard(admin, (board, ctx) => board.list({}, ctx)),
			/owner/,
		);
	});

	it("lets no agent start a session through the board", async () => {
		h = await testing.testHarness(t, { plugins: [ROOT] }, context);
		h.respond([
			worker.fauxAssistantMessage(
				[
					worker.fauxToolCall("codemode", {
						code: 'return Object.keys(tools).filter((name) => name.startsWith("edikabe__tasks__"));',
					}),
				],
				{ stopReason: "toolUse" },
			),
			worker.fauxAssistantMessage([worker.fauxText("Done.")]),
		]);
		assert.equal((await h.ask("Which task tools are there?", context)).status, "done");
		assert.doesNotMatch(h.results()[0]!.text, /start|clearDone|importLegacy/);
	});
});
