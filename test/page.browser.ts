import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import * as v1 from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import * as server from "@earendil-works/pi-roam/v1/server";
import * as sessions from "@earendil-works/pi-roam/v1/sessions";
import * as testing from "@earendil-works/pi-roam/v1/testing";
import * as ownServer from "../src/own.server.ts";
import * as own from "../src/own.ts";
import { stage } from "./fixture.ts";

const ROOT = await stage();
const legacy = process.env.LEGACY_TASKS ? await stage(process.env.LEGACY_TASKS, "original") : undefined;
const SHOTS = process.env.TASKS_SHOTS;

const skip = testing.BROWSER_SKIP;

const card = (title: string, column?: string) =>
	`[...document.querySelectorAll('${column === undefined ? "" : `[data-tasks-column="${column}"] `}[data-tasks-card]')]` +
	`.find((card) => card.textContent.includes(${JSON.stringify(title)}))`;

const COMPOSER = `document.querySelector('[role="textbox"][aria-label="Message"]')`;
const READY = `document.querySelector('[data-tasks-pane] [data-tasks="ready"]') !== null`;

for (const look of ["desktop-light", "desktop-dark", "phone-light"] as const) {
	describe(`the board on a page (${look})`, { skip }, () => {
		const context = v1.BACKGROUND_CONTEXT;
		let page: Awaited<ReturnType<typeof testing.openPage>>;
		const shot = async (name: string) => {
			if (SHOTS !== undefined) await page.browser.screenshot(`${SHOTS}/${look}-${name}.png`);
		};

		let beside: string;
		const withLegacy = look === "desktop-light" && legacy !== undefined;
		const language = async (value: string) => {
			const client = await page.server.client(page.as, context);
			await client.root(
				async (root) =>
					(await root.get(MyPreferences, { key: "pi.chrome.language" })).set({ version: 1, value }, root),
				context,
			);
		};

		/** A session named `name`, whose model answers `answer`. */
		const makeSession = async (name: string, answer: string) => {
			const pi = await page.server.host.root(async (ctx) => (await ctx.get(server.Things, {})).pi({}, ctx), context);
			const provider = await testing.testModelProvider(
				page.server,
				{ workspace: pi, by: page.as, script: [answer] },
				context,
			);
			const model = { provider, model: testing.ids.model("faux-1"), thinking: "off" } as const;
			return page.server.host.root(async (root) => {
				const made = await server.makeWorkspace(
					await root.get(server.Things, {}),
					sessions.SessionWorkspace,
					{ workspace: pi, name, input: { model }, by: { kind: "person", person: page.as.person } },
					root,
				);
				return made.workspace;
			}, context);
		};

		/** Opens the cases' session with the board beside its chat, by the pane's address. */
		const openBoard = async () => {
			await page.open(`/at/w/${beside}/-/~side/edikabe.tasks.pane?app=pi.coding.app`);
			await page.browser.wait(READY);
		};

		// The legacy pane also has the label Tasks. Pick our entry by its stable id.
		const addBoard = async (shown: () => Promise<void> = async () => {}) => {
			const { browser } = page;
			await browser.click("[data-coding-add]");
			const item = '[data-coding-add-item="edikabe.tasks.pane"]';
			await browser.wait(`document.querySelector('${item}')?.textContent.trim() === 'Tasks'`);
			await shown();
			await browser.click(item);
			await browser.wait(READY);
		};

		before(async () => {
			page = await testing.openPage(
				{
					plugins: [ROOT, testing.TEST_MODEL_PROVIDER, ...(withLegacy ? [legacy] : [])],
					as: testing.owner,
					viewport: look.startsWith("phone") ? testing.PHONE : testing.DESKTOP,
					colorScheme: look.endsWith("dark") ? "dark" : "light",
				},
				context,
			);
			beside = await makeSession("Board", "Here.");
			await language("en");
			// The upstream plugin's only catalog is English. Use that locale for the
			// coexistence run; switch language on every standalone board instead.
			if (withLegacy)
				await page.browser.call("Emulation.setUserAgentOverride", {
					userAgent: await page.browser.evaluate("navigator.userAgent"),
					acceptLanguage: "en-US,en",
				});
			await openBoard();
		});
		after(async () => {
			await page?.close(context);
		});

		/** Picks `label` in the open picker. */
		const pick = async (label: string, opened?: () => Promise<void>) => {
			const option = `[...document.querySelectorAll('[role="option"]')].find((o) => o.textContent === ${JSON.stringify(label)})`;
			await page.browser.wait(`${option} !== undefined`);
			await page.browser.evaluate(`${option}.setAttribute("data-test-option", ${JSON.stringify(label)})`);
			await page.browser.settled(`[data-test-option="${label}"]`);
			await opened?.();
			await page.browser.click(`[data-test-option="${label}"]`);
			// Closed: gone, or kept hidden.
			await page.browser.wait(
				`[...document.querySelectorAll('[role="option"]')].every((o) => !o.checkVisibility())`,
			);
		};

		const selectScope = async (label: string) => {
			await page.browser.click('[aria-label="Filter by discussion or space"]');
			await pick(label);
		};
		const boardOf = (ctx: Parameters<Parameters<typeof page.server.host.root>[0]>[0]) => ctx.get(own.Board, {});

		it(
			withLegacy
				? "imports from local.tasks and clears only visible cards"
				: "switches languages live, confirms cleanup and keeps hidden tasks",
			async () => {
				const { browser: b } = page;
				const client = await page.server.client(page.as, context);
				assert.equal(await b.evaluate(`!!document.querySelector('[data-tasks-import]')`), withLegacy);
				await client.root(async (ctx) => {
					const target = withLegacy ? await ctx.get(ownServer.LegacyBoard, {}) : await boardOf(ctx);
					for (const title of ["Test A", "Test B", "Hidden"])
						await target.add({ title, column: "done", priority: "high" }, ctx);
				}, context);
				if (!withLegacy) {
					assert.match(await b.text('[aria-label="Filter by discussion or space"]'), /This discussion/);
					await selectScope("No discussion");
				}
				if (withLegacy) {
					await b.click("[data-tasks-import]");
					await b.click("[data-tasks-import-confirm] [data-things-confirm-go]");
				}
				await b.wait(`document.querySelectorAll('[data-tasks-card]').length===3`);
				assert.equal(await b.evaluate(`!!document.querySelector('[data-tasks-import]')`), false);
				await b.type("[data-tasks-filter]", "Test");
				await b.wait(`document.querySelectorAll('[data-tasks-card]').length===2`);
				if (!withLegacy) {
					await language("fr");
					await b.wait(`document.querySelector('[data-tasks-clear]')?.textContent.includes('Nettoyer')`);
					assert.match(await b.text('[aria-label="Filtrer par discussion ou espace"]'), /Sans discussion/);
					assert.match(await b.text("[data-tasks-new]"), /Nouvelle tâche/);
					assert.match(await b.text('[data-tasks-column="done"]'), /Haute/);
					await b.evaluate(`document.querySelector('[data-tasks-clear]').scrollIntoView({inline:'end'})`);
					await b.click("[data-tasks-clear]");
					await b.wait(`document.body.innerText.includes('Supprimer 2 tâches terminées ?')`);
					await b.settled("[data-tasks-clear-confirm]");
					await shot("clear-fr");
					await b.click("[data-tasks-clear-confirm] [data-things-confirm-cancel]");
					await b.wait(`document.querySelector('[data-tasks-clear-confirm]')===null`);
					assert.equal(await b.evaluate(`document.querySelectorAll('[data-tasks-card]').length`), 2);
					await language("en");
				} else {
					await b.evaluate(`document.querySelector('[data-tasks-clear]').scrollIntoView({inline:'end'})`);
				}
				await b.wait(`document.querySelector('[data-tasks-clear]')?.textContent.includes('Clear')`);
				await b.click("[data-tasks-clear]");
				await b.wait(`document.body.innerText.includes('Delete 2 completed tasks?')`);
				await b.click("[data-tasks-clear-confirm] [data-things-confirm-go]");
				await b.wait(`!document.querySelector('[data-tasks-clear]')`);
				await b.click('[aria-label="Clear the filter"]');
				await b.wait(`${card("Hidden", "done")}!==undefined`);
				await client.root(async (ctx) => {
					const board = await boardOf(ctx);
					const remaining = await board.list({}, ctx);
					assert.deepEqual(
						remaining.map((c) => c.title),
						["Hidden"],
					);
					await board.remove({ task: remaining[0]!.id }, ctx);
				}, context);
				assert.deepEqual(b.errors, []);
				assert.deepEqual(page.server.errors, []);
				await openBoard();
			},
		);

		it("adds, moves, filters, changes and deletes a task", async () => {
			const { browser } = page;
			await browser.wait(`document.querySelector('[data-tasks="ready"]') !== null`);
			assert.equal(
				await browser.evaluate(`document.querySelectorAll('[data-tasks-column]').length`),
				6,
				"six columns",
			);
			// Beside the chat: the session still shows, and the rail has no row of the board's.
			if (!look.startsWith("phone")) {
				await browser.wait(`${COMPOSER}?.checkVisibility() === true`);
				assert.equal(await browser.evaluate(`document.querySelector('a[data-coding-thing]')`), null);
			}
			await shot("1-empty");

			// New task, saved by its button.
			await browser.click("[data-tasks-new]");
			await browser.type("[data-tasks-title]", "Write the report");
			await browser.type("[data-tasks-description]", "Short and true.");
			assert.ok(await browser.evaluate(`document.querySelector("[data-tasks-attach]").checked`));
			await shot("2-new");
			await browser.click("[data-tasks-save]");
			await browser.wait(`${card("Write the report", "backlog")} !== undefined`);
			await browser.wait(`document.querySelector('[data-tasks-title]') === null`);

			await browser.wait(`document.querySelector("[data-tasks-discussion]")?.textContent === "Board"`);
			// A second one, urgent, saved by Ctrl+Enter.
			await browser.click("[data-tasks-new]");
			await browser.type("[data-tasks-title]", "Call the bank");
			await browser.click("[aria-label='Priority']");
			await pick("Urgent");
			await browser.click("[data-tasks-title]");
			await browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", modifiers: 2 });
			await browser.call("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", modifiers: 2 });
			await browser.wait(`${card("Call the bank", "backlog")}?.querySelector('[data-priority="urgent"]') != null`);
			await browser.wait(`document.querySelector('[data-tasks-title]') === null`);
			await shot("3-two-cards");

			// The filter.
			await browser.type("[data-tasks-filter]", "bank");
			await browser.wait(`${card("Write the report")} === undefined && ${card("Call the bank")} !== undefined`);
			await shot("4-filtered");
			await browser.click('[aria-label="Clear the filter"]');
			await browser.wait(`${card("Write the report")} !== undefined`);

			// The card's own column picker.
			await browser.evaluate(`${card("Call the bank")}.setAttribute("data-test-pick", "")`);
			await browser.click("[data-test-pick] [aria-label^='Column of']");
			await pick("In progress", () => shot("5-picker"));
			await browser.wait(`${card("Call the bank", "in-progress")} !== undefined`);
			await shot("6-moved");

			// A drag onto a column (a mouse: not on a phone). The pane is narrow: the card's column is brought to its start,
			// which leaves the next one's near edge in view to drop on.
			if (!look.startsWith("phone")) {
				await browser.evaluate(
					`document.querySelector('[data-tasks-column="in-progress"]').scrollIntoView({ inline: "start", block: "nearest" })`,
				);
				const blocked = await browser.box('[data-tasks-column="blocked"]');
				await browser.drag(
					'[data-tasks-column="in-progress"] [data-tasks-card]',
					blocked.x + 40,
					blocked.y + 120,
					() => shot("6a-dragging"),
				);
				await browser.wait(`${card("Call the bank", "blocked")} !== undefined`);
				await shot("6b-dropped");
			}

			// The task opened, changed and saved.
			await browser.evaluate(`${card("Write the report")}.setAttribute("data-test-open", "")`);
			await browser.click("[data-test-open] button");
			await browser.wait(`document.querySelector('[data-tasks-title]')?.value === "Write the report"`);
			await shot("7-opened");
			// Someone else changes another field while the sheet is open: the save leaves it theirs.
			const opened = await browser.evaluate<string>(
				`document.querySelector("[data-test-open]").getAttribute("data-tasks-card")`,
			);
			const elsewhere = await page.server.client(page.as, context);
			const task = opened as Parameters<Awaited<ReturnType<typeof boardOf>>["update"]>[0]["task"];
			await elsewhere.root(
				async (ctx) =>
					(await boardOf(ctx)).update({ task, description: "Changed elsewhere.", priority: "low" }, ctx),
				context,
			);
			await browser.wait(`${card("Write the report")}?.querySelector('[data-priority="low"]') != null`);
			await browser.type("[data-tasks-title]", " today");
			await browser.click("[data-tasks-save]");
			await browser.wait(`${card("Write the report today", "backlog")} !== undefined`);
			await browser.wait(`document.querySelector('[data-tasks-title]') === null`);
			const kept = await elsewhere.root(async (ctx) => (await boardOf(ctx)).list({}, ctx), context);
			assert.deepEqual(
				kept
					.filter(({ id }) => id === task)
					.map(({ title, description, priority }) => [title, description, priority]),
				[["Write the report today", "Changed elsewhere.", "low"]],
			);

			// Deleted, after the question.
			await browser.evaluate(`${card("Write the report today")}.setAttribute("data-test-open", "")`);
			await browser.click("[data-test-open] button");
			await browser.click("[data-tasks-delete]");
			await shot("8-delete");
			await browser.evaluate(
				`[...document.querySelectorAll('button')].filter((b) => b.textContent === "Delete").at(-1).setAttribute("data-test-confirm", "")`,
			);
			await browser.click("[data-test-confirm]");
			await browser.wait(`${card("Write the report today")} === undefined`);
			await browser.wait(`document.querySelector('[data-tasks-title]') === null`);
			await shot("9-end");

			assert.equal(await browser.evaluate(`document.querySelectorAll('[data-tasks-card]').length`), 1);
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(page.server.errors, []);
		});

		it("starts a session from a card, says how it stands and opens it", async () => {
			const { browser } = page;
			const pi = await page.server.host.root(async (ctx) => (await ctx.get(server.Things, {})).pi({}, ctx), context);
			await testing.testModelProvider(page.server, { workspace: pi, by: page.as, script: ["On it."] }, context);
			await openBoard();
			await browser.wait(`document.querySelector('[data-tasks="ready"]') !== null`);

			await browser.click("[data-tasks-start]");
			await browser.wait(`${card("Call the bank", "in-progress")}?.querySelector('[data-tasks-session]') != null`);
			await shot("10-started");
			await browser.wait(`document.querySelector('[data-tasks-session="idle"]') !== null`);
			await shot("11-idle");
			assert.equal(await browser.evaluate(`document.querySelector('[data-tasks-start]')`), null);

			// Its session archived, the card says so and offers no start; restored, it links again.
			const session = await browser.evaluate<string>(
				`new URL(document.querySelector('[data-tasks-session]').href).pathname`,
			);
			const id = session.split("/").filter(Boolean).at(-1) as import("@earendil-works/pi-roam/v1").WorkspaceId;
			type Move = v1.WithTicks<typeof v1.Workspace, ["move"]>;
			const onPi = async (act: (move: Move, ctx: Parameters<Move["archiveWorkspace"]>[1]) => Promise<unknown>) => {
				const client = await page.server.client(page.as, context);
				await client.root(async (ctx) => {
					await act(v1.withTicks(await ctx.get(v1.Workspace, { workspace: pi }), "move")!, ctx);
				}, context);
			};
			await onPi((move, ctx) => move.archiveWorkspace({ workspace: id, archived: true }, ctx));
			await browser.wait(`document.querySelector('[data-tasks-session="archived"]') !== null`);
			assert.equal(await browser.evaluate(`document.querySelector('[data-tasks-start]')`), null);
			await shot("11a-archived");
			await onPi((move, ctx) => move.archiveWorkspace({ workspace: id, archived: false }, ctx));
			await browser.wait(`document.querySelector('a[data-tasks-session]') !== null`);

			// Removed, the card says so and starts another.
			await onPi((move, ctx) => move.removeWorkspace({ workspace: id }, ctx));
			await browser.wait(`document.querySelector('[data-tasks-session="removed"]') !== null`);
			await shot("11b-removed");
			await browser.click("[data-tasks-start]");
			await browser.wait(`document.querySelector('a[data-tasks-session="idle"]') !== null`);
			assert.notEqual(
				await browser.evaluate(`new URL(document.querySelector('[data-tasks-session]').href).pathname`),
				session,
			);

			await browser.click("[data-tasks-session]");
			await browser.wait(
				`document.querySelector('[data-tasks]') === null && document.body.innerText.includes("On it.")`,
			);
			assert.ok(
				await browser.evaluate(`document.body.innerText.includes("Call the bank")`),
				"the session shows the task as its first message",
			);
			await shot("12-session");

			assert.deepEqual(await browser.leave(), []);
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(page.server.errors, []);
		});

		it("offers to send the task again where its session never got it", async () => {
			const { browser } = page;
			const pi = await page.server.host.root(async (ctx) => (await ctx.get(server.Things, {})).pi({}, ctx), context);
			const provider = await testing.testModelProvider(
				page.server,
				{ workspace: pi, by: page.as, script: ["On it."] },
				context,
			);
			const model = { provider, model: testing.ids.model("faux-1"), thinking: "off" } as const;
			const client = await page.server.client(page.as, context);
			const task = await client.root(
				async (ctx) => (await ctx.get(own.Board, {})).add({ title: "Half started" }, ctx),
				context,
			);
			await page.server.host.root(async (root) => {
				const made = await server.makeWorkspace(
					await root.get(server.Things, {}),
					sessions.SessionWorkspace,
					{
						workspace: pi,
						name: "Half started",
						input: { model },
						by: { kind: "person", person: page.as.person },
					},
					root,
				);
				await (await root.get(ownServer.BoardStore, {})).link({ task: task.id, session: made.workspace }, root);
			}, context);

			await openBoard();
			await selectScope("All tasks");
			const mine = `[data-tasks-card="${task.id}"]`;
			await browser.wait(`document.querySelector('${mine} [data-tasks-session="unsent"]') !== null`);
			await shot("13-unsent");
			await browser.click(`${mine} [data-tasks-start]`);
			await browser.wait(`document.querySelector('${mine} [data-tasks-session="idle"]') !== null`);
			assert.equal(await browser.evaluate(`document.querySelector('${mine} [data-tasks-start]')`), null);

			assert.deepEqual(await browser.leave(), []);
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(page.server.errors, []);
		});

		it("opens beside a session's chat from the area's +, and once", async () => {
			const { browser } = page;
			const session = await makeSession("Beside", "Here.");
			await page.open(`/at/w/${session}?app=pi.coding.app`);
			await browser.wait(`${COMPOSER} !== null`);
			await shot("14-session");
			await addBoard(() => shot("16-plus"));

			// Still that session, its chat where it was, the board in a pane of its area.
			assert.match(
				await browser.evaluate<string>("location.pathname"),
				new RegExp(`${session}/-/~side/edikabe\\.tasks\\.pane$`),
			);
			const width = await browser.evaluate<number>(
				`document.querySelector('[data-tasks-pane]').getBoundingClientRect().width`,
			);
			if (!look.startsWith("phone")) {
				assert.ok(await browser.evaluate(`${COMPOSER}.checkVisibility()`), "the chat's composer is still in view");
				assert.ok(width >= 300 && width <= 640, `a narrow pane (${width}px)`);
			}

			// The board works at that width: a task added, moved by its picker, filtered.
			await browser.click("[data-tasks-pane] [data-tasks-new]");
			await browser.type("[data-tasks-title]", "In a pane");
			await browser.click("[data-tasks-save]");
			await browser.wait(`${card("In a pane", "backlog")} !== undefined`);
			await browser.wait(`document.querySelector('[data-tasks-title]') === null`);
			await browser.evaluate(`${card("In a pane")}.setAttribute("data-test-pick", "")`);
			await browser.click("[data-test-pick] [aria-label^='Column of']");
			await pick("In progress");
			await browser.wait(`${card("In a pane", "in-progress")} !== undefined`);
			await browser.type("[data-tasks-pane] [data-tasks-filter]", "nothing like it");
			await browser.wait(`${card("In a pane")} === undefined`);
			await browser.click('[data-tasks-pane] [aria-label="Clear the filter"]');
			await browser.wait(`${card("In a pane")} !== undefined`);
			await shot("15-beside");
			assert.ok(
				await browser.evaluate(
					`(() => { const pane = document.querySelector('[data-tasks-pane]').getBoundingClientRect(); ` +
						`const columns = document.querySelector('[data-tasks-pane] [data-tasks-column]').parentElement; ` +
						`const head = document.querySelector('[data-tasks-pane] [data-tasks-new]').getBoundingClientRect(); ` +
						`return pane.bottom <= innerHeight + 1 && columns.scrollWidth > columns.clientWidth && head.right <= pane.right && head.left >= pane.left; })()`,
				),
				"the pane fits the window, its columns scroll sideways, New task is inside it",
			);

			// Closed, it is in the "+" again; open, its address shows it and opens no second one.
			await browser.click('[aria-label="Close Tasks"]');
			await browser.wait(`document.querySelector('[data-tasks-pane]') === null`);
			await addBoard();
			await page.open(`/at/w/${session}/-/~side/edikabe.tasks.pane?app=pi.coding.app`);
			await browser.wait(READY);
			await new Promise((done) => setTimeout(done, 300));
			assert.equal(await browser.evaluate(`document.querySelectorAll('[data-tasks-pane]').length`), 1);
			assert.match(await browser.evaluate<string>("location.pathname"), new RegExp(`${session}/-/~side/`));

			assert.deepEqual(await browser.leave(), []);
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(page.server.errors, []);
		});
		it("opens the same board full screen and edits it without a session", async () => {
			const { browser: b } = page;
			await page.open("/?app=edikabe.tasks.app");
			await b.wait(`document.querySelector('[data-tasks-app] [data-tasks="ready"]')!==null`);
			await b.wait(`${card("In a pane", "in-progress")}!==undefined`);
			assert.match(await b.text('[aria-label="Filter by discussion link"]'), /All tasks/);
			if (!look.startsWith("phone")) {
				assert.ok(
					await b.evaluate(
						`document.querySelector('[data-tasks-column="done"]').getBoundingClientRect().right <= innerWidth`,
					),
					"all six columns fit on desktop",
				);
			}
			await b.click("[data-tasks-new]");
			await b.type("[data-tasks-title]", "From the app");
			if (!withLegacy) {
				await language("fr");
				await b.wait(`document.querySelector('[data-tasks-save]')?.textContent.includes('Ajouter la tâche')`);
				assert.equal(await b.evaluate(`document.querySelector('[data-tasks-title]').value`), "From the app");
			}
			await b.click("[data-tasks-save]");
			await b.wait(`${card("From the app", "backlog")}!==undefined`);
			await b.wait(`!document.querySelector('[data-tasks-title]')`);
			if (!withLegacy)
				assert.match(await b.text('[aria-label="Filtrer par lien avec une discussion"]'), /Toutes les tâches/);
			await shot("app");
			await language("en");
			await openBoard();
			await b.wait(`${card("Call the bank")}!==undefined`);
			assert.ok(await b.evaluate(`${card("From the app")}===undefined`));
			await selectScope("All tasks");
			await b.wait(`${card("From the app", "backlog")}!==undefined`);
			await b.evaluate(`${card("From the app")}.querySelector('button').setAttribute('data-open-global','')`);
			await b.click("[data-open-global]");
			await b.click("[data-tasks-attach]");
			await b.click("[data-tasks-save]");
			await b.wait(`!document.querySelector('[data-tasks-title]')`);
			await selectScope("This discussion");
			await b.wait(`${card("From the app")}?.querySelector('[data-tasks-discussion]')?.textContent==='Board'`);
			await page.open("/?app=edikabe.tasks.app");
			// A session link should leave this app for the conversation in Coding.
			await b.wait(`document.querySelector('a[data-tasks-session]') !== null`);
			await b.evaluate(`document.querySelector('a[data-tasks-session]').scrollIntoView({inline:"center"})`);
			await b.click("a[data-tasks-session]");
			await b.wait(`!document.querySelector('[data-tasks-app]') && document.body.innerText.includes("On it.")`);
			// Let the composer finish acquiring the test model before tearing down its page.
			await b.wait(`document.body.innerText.includes("faux-1")`);
			assert.deepEqual(await b.leave(), []);
			assert.deepEqual(b.errors, []);
			assert.deepEqual(page.server.errors, []);
		});
		it("shows current and parent spaces and follows moves without reloading", async () => {
			const { browser: b } = page;
			await language("en");
			const pi = await page.server.host.root(async (ctx) => (await ctx.get(server.Things, {})).pi({}, ctx), context);
			const make = (workspace: v1.WorkspaceId, name: string) =>
				page.server.host.root(
					async (ctx) =>
						(
							await server.makeWorkspace(
								await ctx.get(server.Things, {}),
								Project,
								{ workspace, name, input: { folder: ROOT }, by: { kind: "person", person: page.as.person } },
								ctx,
							)
						).workspace,
					context,
				);
			const outer = await make(pi, "Studio");
			const top = await make(outer, "Studio");
			const sub = await make(top, "Design");
			const here = await makeSession("Here", "Yes");
			const other = await makeSession("Other", "Yes");
			const client = await page.server.client(page.as, context);
			const move = (workspace: v1.WorkspaceId, from: v1.WorkspaceId, to: v1.WorkspaceId) =>
				client.root(
					async (ctx) =>
						v1
							.withTicks(await ctx.get(v1.Workspace, { workspace: from }), "move")!
							.moveWorkspace({ workspace, to }, ctx),
					context,
				);
			await move(here, pi, sub);
			await move(other, pi, top);
			await client.root(async (ctx) => {
				const board = await boardOf(ctx);
				await board.add({ title: "Inside", attach: here }, ctx);
				await board.add({ title: "Outside", attach: other }, ctx);
			}, context);
			beside = here;
			await openBoard();
			await b.wait(`${card("Inside")}!==undefined`);
			await selectScope("Space: Global › Studio");
			await b.wait(`${card("Outside")}!==undefined`);
			await selectScope("Space: Global › Studio › Studio");
			await b.wait(`${card("Outside")}!==undefined && ${card("Inside")}!==undefined`);
			await selectScope("This space: Design");
			await b.wait(`${card("Outside")}===undefined && ${card("Inside")}!==undefined`);
			await move(other, top, sub);
			await b.wait(`${card("Outside")}!==undefined`);
			await language("fr");
			await b.wait(`document.body.innerText.includes('Cet espace : Design')`);
			await move(here, sub, pi);
			await b.wait(`document.body.innerText.includes('Cette discussion') && ${card("Outside")}===undefined`);
			assert.deepEqual(b.errors, []);
			assert.deepEqual(page.server.errors, []);
		});
	});
}
