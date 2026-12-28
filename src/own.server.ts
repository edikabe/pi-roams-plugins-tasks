// What only the plugin's server code shares: a task as its row is stored, a task's link to its session, and the
// store's own contract (held by the board in server.ts, and by the tests, which set up a half-made start through it).

import {
	arr,
	bool,
	method,
	num,
	obj,
	plugin,
	queries,
	type Static,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { TASKS_MAX } from "./cards.ts";
import { baseBoard, Card, ClearDoneArgs, LinkedAdd, LinkedChange, TaskId } from "./own.ts";
import { tasksPlugin } from "./plugin.ts";

/**
 * A task as its row is stored: a schema of its own, plain values with no bounds and no lists, so a change of the
 * wire's (a column added, a bound moved) is no change of stored data. Read through `taskOf`.
 */
export const Stored = obj({
	id: str(),
	title: str(),
	description: str(),
	priority: str(),
	column: str(),
	createdAt: num(),
});

export const Link = obj({ task: TaskId, session: WorkspaceId, sent: bool() });
export type Link = Static<typeof Link>;

/** A task and the session meant: a write that names both changes nothing once the task has another session. */
const OfSession = obj({ task: TaskId, session: WorkspaceId });

// This contract is only held, never served. No dependency on the old plugin at startup.
export const LegacyBoard = plugin("local.tasks").remote("board", { version: 2, ...baseBoard });

export const DiscussionRow = obj({ task: TaskId, discussions: arr(WorkspaceId) });
export const BoardStore = tasksPlugin.local("store", {
	version: 2,
	params: {},
	members: {
		cards: queries(obj({ card: Stored }), { all: obj({}) }),
		discussions: queries(DiscussionRow, { all: obj({}) }),
		links: queries(Link, { all: obj({}) }),
		list: method(obj({}), arr(Card)),
		get: method(obj({ task: TaskId }), Card),
		add: method(LinkedAdd, Card),
		change: method(LinkedChange, Card),
		remove: method(obj({ task: TaskId })),
		clearDone: method(ClearDoneArgs),
		copyIntoEmpty: method(obj({ cards: arr(Card, { min: 1, max: TASKS_MAX }) })),
		/** Links a task to the session it started and moves it to In progress; refused where it has one. */
		link: method(OfSession, Card),
		/** Notes that the task's session got its first message. */
		sent: method(OfSession),
		/** Forgets the task's session (it was removed). */
		unlink: method(OfSession),
	},
});
