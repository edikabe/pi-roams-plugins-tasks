// Board admission, live subscriptions and the methods available to owners and agent tools.
import { allow, constant, defineFacet, forbidden, invalid, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { admitOwner, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { TASKS_MAX } from "./cards.ts";
import { messages } from "./messages.ts";
import { BoardStore, LegacyBoard } from "./own.server.ts";
import { Board, type Card, TASKS_SWITCHES, TasksToolsKind } from "./own.ts";
import { tasksPlugin } from "./plugin.ts";
import { sessionStarter, standingOf } from "./sessions.ts";
import { cardsOf, read, serveStore } from "./store.ts";

/** The agent tools' switches, a value per tools thing. */
const TasksSwitches = tasksPlugin.thingValue(TasksToolsKind, "switches", switchesValue(TASKS_SWITCHES));

export default defineFacet((host) => {
	serveToolSwitches(host, TasksToolsKind, TASKS_SWITCHES, TasksSwitches);
	serveStore(host);
	const start = sessionStarter();
	host.serve(
		Board,
		(_params, _principal, _admitted, self) => {
			const store = self.get(BoardStore, {});
			const runtime = self.registry(ServerRuntime);
			const found = self.liveQuery(store.cards.all, {}, { first: TASKS_MAX });
			const linked = self.liveQuery(store.links.all, {}, { first: TASKS_MAX });
			return {
				cards: self.derive([found, linked], ([{ rows }, { rows: links }]) =>
					cardsOf(
						rows.map(({ card }) => read(card)),
						links,
					),
				),
				list: (args, ctx) => store.list(args, ctx),
				add: (args, ctx) => store.add(args, ctx),
				move: (args, ctx) => store.change(args, ctx),
				update: (args, ctx) => store.change(args, ctx),
				remove: (args, ctx) => store.remove(args, ctx),
				importLegacy: async (_args, ctx) => {
					if (ctx.principal?.kind !== "person")
						throw forbidden("tasks: only a person can import tasks", { message: messages.message("peopleOnly") });
					// Read a single snapshot as the caller, not as the server. No ids or
					// session links supplied by the page, no writes to the original board.
					let cards: Card[];
					try {
						const read = withAbortSignal(AbortSignal.timeout(5000), ctx);
						cards = await (await ctx.get(LegacyBoard, {}, { readyTimeout: 2500 })).list({}, read);
					} catch {
						throw invalid("args", "tasks: could not read local.tasks v2", {
							message: messages.message("noLegacy"),
						});
					}
					if (!cards.length)
						throw invalid("args", "tasks: no tasks to import", { message: messages.message("emptyLegacy") });
					if (cards.length > TASKS_MAX)
						throw invalid("args", "tasks: too many tasks to import", {
							message: messages.message("invalidLegacy"),
						});
					return store.copyIntoEmpty({ cards }, ctx);
				},
				clearDone: (args, ctx) => {
					if (ctx.principal?.kind !== "person")
						throw forbidden("tasks: only a person can clear Done", { message: messages.message("peopleOnly") });
					return store.clearDone(args, ctx);
				},
				standing: async ({ task }, ctx) => standingOf((await store.get({ task }, ctx)).session, ctx),
				start: ({ task }, ctx) => start(runtime.value.host, store, task, ctx),
			};
		},
		{
			// The owners' pages, and any session's worker: the agents' tools call the board through it.
			admit: (params, principal, self) =>
				principal.kind === "worker" ? constant(allow({})) : admitOwner(params, principal, self),
		},
	);
});
