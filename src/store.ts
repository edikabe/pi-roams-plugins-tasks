// Only the store writes task rows and session links. Both live views and list() use the same projection.
import {
	arr,
	bool,
	type FacetHost,
	invalid,
	json,
	num,
	type PiRoamPrincipal,
	query,
	type Static,
	str,
	uuidv7,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { changed, newCard, ordered, TASKS_MAX, taskOf, validSnapshot } from "./cards.ts";
import { editLinks } from "./discussions.ts";
import { messages } from "./messages.ts";
import { BoardStore, type Link, Stored } from "./own.server.ts";
import type { Card, Task, TaskId } from "./own.ts";
import { tasksPlugin } from "./plugin.ts";

const Rows = tasksPlugin.table("tasks", {
	version: 1,
	columns: { id: str(), at: num(), card: json(Stored, { version: 1 }) },
	key: ["id"],
});

/**
 * The session a task started: at most one per task; `sent` once the session got the task as its first message.
 */
const Links = tasksPlugin.table("sessions", {
	version: 1,
	// A column carries no bounds: the id's brand alone.
	columns: { task: str<TaskId>(), session: WorkspaceId, at: num(), sent: bool() },
	key: ["task"],
});

const Discussions = tasksPlugin.table("discussions", {
	version: 1,
	columns: { task: str<TaskId>(), discussions: json(arr(WorkspaceId), { version: 1 }) },
	key: ["task"],
});
function contextual(card: Card, discussions?: WorkspaceId[]): Card {
	return discussions?.length ? { ...card, discussions } : card;
}
const noTitle = () => invalid("args", "tasks: a task needs a title", { message: messages.message("noTitle") });
const noTask = (task: string) =>
	invalid("args", `tasks: no task ${task} on the board (it may have been deleted): list the tasks for their ids`, {
		message: messages.message("noTask"),
	});
export const hasSession = () =>
	invalid("args", "tasks: this task has started its session already", { message: messages.message("hasSession") });
/** A stored row's task. */
export const read = (stored: Static<typeof Stored>): Task => taskOf(stored) as Task;

/** `task` with the session it started, where it did, and whether that still waits for its first message. */
const withSession = (task: Task, link: Pick<Link, "session" | "sent"> | undefined): Card =>
	link === undefined ? task : { ...task, session: link.session, ...(link.sent ? {} : { unsent: true }) };

/** The cards of `tasks`, each with its session from `links`, in the order they were made. */
export function cardsOf(
	tasks: readonly Task[],
	links: readonly Link[],
	contexts: readonly { task: TaskId; discussions: WorkspaceId[] }[],
): Card[] {
	const byContext = new Map(contexts.map((c) => [c.task, c.discussions]));
	const byTask = new Map(links.map((link) => [link.task, link]));
	return ordered(tasks.map((task) => contextual(withSession(task, byTask.get(task.id)), byContext.get(task.id))));
}

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(BoardStore, (_params, self) => {
		const rows = self.table(Rows);
		const links = self.table(Links);
		const discussions = self.table(Discussions);
		return {
			discussions: self.queries(
				discussions,
				{ reads: ["task", "discussions"], map: ({ task, discussions }) => ({ task, discussions }) },
				{ all: (_args: object) => query(Discussions) },
			),
			cards: self.queries(
				rows,
				{ reads: ["card"], map: ({ card }) => ({ card }) },
				{ all: (_args: object) => query(Rows) },
			),
			links: self.queries(
				links,
				{ reads: ["task", "session", "sent"], map: ({ task, session, sent }) => ({ task, session, sent }) },
				{ all: (_args: object) => query(Links) },
			),
			list: (_args, ctx) =>
				self.tx(async (tx) => {
					const tasks: Task[] = [];
					for await (const { card } of tx.rows(rows, query(Rows))) tasks.push(read(card));
					const linked: Link[] = [];
					for await (const link of tx.rows(links, query(Links))) linked.push(link);
					const contexts = [];
					for await (const row of tx.rows(discussions, query(Discussions))) contexts.push(row);
					return cardsOf(tasks, linked, contexts);
				}, ctx),
			get: ({ task }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(rows, { id: task });
					if (row === undefined) throw noTask(task);
					return contextual(
						withSession(read(row.card), await tx.get(links, { task })),
						(await tx.get(discussions, { task }))?.discussions,
					);
				}, ctx),
			add: (input, ctx) =>
				self.tx(async (tx) => {
					const card = newCard(input, uuidv7() as TaskId, Date.now());
					if (card === null) throw noTitle();
					let count = 0;
					for await (const _row of tx.rows(rows, query(Rows))) count += 1;
					if (count >= TASKS_MAX)
						throw invalid("args", `tasks: the board is full (${TASKS_MAX} tasks): delete some first`, {
							message: messages.message("boardFull", TASKS_MAX),
						});
					tx.put(rows, { id: card.id, at: card.createdAt, card });
					if (input.attach) tx.put(discussions, { task: card.id, discussions: [input.attach] });
					return contextual(card, input.attach ? [input.attach] : []);
				}, ctx),
			change: ({ task, ...change }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(rows, { id: task });
					if (row === undefined) throw noTask(task);
					const card = changed(read(row.card), change);
					if (card === null) throw noTitle();
					tx.put(rows, { id: card.id, at: card.createdAt, card });
					const before = await tx.get(discussions, { task });
					const ids = editLinks(before?.discussions ?? [], change.attach, change.detach);
					if (change.attach || change.detach) {
						if (ids.length) tx.put(discussions, { task, discussions: ids });
						else tx.delete(discussions, { task });
					}
					return contextual(withSession(card, await tx.get(links, { task })), ids);
				}, ctx),
			remove: ({ task }, ctx) =>
				self.tx(async (tx) => {
					if ((await tx.get(rows, { id: task })) === undefined) throw noTask(task);
					tx.delete(rows, { id: task });
					tx.delete(discussions, { task });
					tx.delete(links, { task });
					return null;
				}, ctx),
			copyIntoEmpty: ({ cards }, ctx) =>
				self.tx(async (tx) => {
					// Recheck the target in the write transaction: two simultaneous imports
					// (or a new card created during the read) must never overwrite work.
					for await (const _row of tx.rows(rows, query(Rows))) {
						throw invalid("args", "tasks: the destination board is not empty", {
							message: messages.message("notEmpty"),
						});
					}
					if (!validSnapshot(cards)) {
						throw invalid("args", "tasks: inconsistent legacy board", {
							message: messages.message("invalidLegacy"),
						});
					}
					for (const { session, unsent, discussions: ids, ...card } of cards) {
						tx.put(rows, { id: card.id, at: card.createdAt, card });
						if (ids?.length) tx.put(discussions, { task: card.id, discussions: ids });
						if (session !== undefined)
							tx.put(links, { task: card.id, session, sent: !unsent, at: card.createdAt });
					}
					return null;
				}, ctx),
			clearDone: ({ tasks }, ctx) =>
				self.tx(async (tx) => {
					for (const task of new Set(tasks)) {
						const row = await tx.get(rows, { id: task });
						if (row === undefined || read(row.card).column !== "done") continue;
						tx.delete(rows, { id: task });
						tx.delete(discussions, { task });
						tx.delete(links, { task });
					}
					return null;
				}, ctx),
			link: ({ task, session }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(rows, { id: task });
					if (row === undefined) throw noTask(task);
					if ((await tx.get(links, { task })) !== undefined) throw hasSession();
					const before = read(row.card);
					const card = changed(before, { column: "in-progress" }) ?? before;
					tx.put(rows, { id: card.id, at: card.createdAt, card });
					tx.put(links, { task, session, at: Date.now(), sent: false });
					return contextual(
						withSession(card, { session, sent: false }),
						(await tx.get(discussions, { task }))?.discussions,
					);
				}, ctx),
			sent: ({ task, session }, ctx) =>
				self.tx(async (tx) => {
					const link = await tx.get(links, { task });
					if (link?.session === session) tx.put(links, { ...link, sent: true });
					return null;
				}, ctx),
			unlink: ({ task, session }, ctx) =>
				self.tx(async (tx) => {
					if ((await tx.get(links, { task }))?.session === session) tx.delete(links, { task });
					return null;
				}, ctx),
		};
	});
}
