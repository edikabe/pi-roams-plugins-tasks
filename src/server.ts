// Board admission, live subscriptions and the methods available to owners and agent tools.

import {
	allow,
	type Ctx,
	constant,
	defineFacet,
	forbidden,
	invalid,
	type PiRoamPrincipal,
	until,
	Workspace,
	type WorkspaceId,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { admitOwner, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { TASKS_MAX } from "./cards.ts";
import { messages } from "./messages.ts";
import { BoardStore, LegacyBoard } from "./own.server.ts";
import { Board, type Card, TASKS_SWITCHES, TasksToolsKind } from "./own.ts";
import { tasksPlugin } from "./plugin.ts";
import { sessionStarter, standingOf } from "./sessions.ts";
import { cardsOf, read, serveStore } from "./store.ts";

/** Only attach a session the caller can read. Worker links come from the principal instead. */
async function checkDiscussion(id: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) {
	if (ctx.principal?.kind !== "person")
		throw forbidden("tasks: people only", { message: messages.message("peopleOnly") });
	const place = await ctx.get(Workspace, { workspace: id });
	const info = await until(place.info, (v) => v !== undefined, ctx);
	if (info?.kind !== SessionWorkspace.name)
		throw invalid("args", "tasks: not a session", { message: messages.message("unavailable") });
}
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
			const contexts = self.liveQuery(store.discussions.all, {}, { first: TASKS_MAX });
			const linked = self.liveQuery(store.links.all, {}, { first: TASKS_MAX });
			return {
				cards: self.derive([found, linked, contexts], ([{ rows }, { rows: links }, { rows: ids }]) =>
					cardsOf(
						rows.map(({ card }) => read(card)),
						links,
						ids,
					),
				),
				list: (args, ctx) => store.list(args, ctx),
				add: async (args, ctx) => {
					if (ctx.principal?.kind === "worker") return store.add({ ...args, attach: ctx.principal.session }, ctx);
					if (args.attach) await checkDiscussion(args.attach, ctx);
					return store.add(args, ctx);
				},
				move: (args, ctx) => store.change(args, ctx),
				update: async (args, ctx) => {
					if (args.detach && ctx.principal?.kind !== "person")
						throw forbidden("tasks: people only", { message: messages.message("peopleOnly") });
					if (args.attach) await checkDiscussion(args.attach, ctx);
					return store.change(args, ctx);
				},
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
