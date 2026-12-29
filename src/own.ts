// What the plugin's facets share: a task as it is stored and as it goes over the wire, the board that pages and
// agents' workers hold, and the agent tools kind whose switches say which of the tools a place's agents get.

import {
	arr,
	type Brand,
	bool,
	method,
	num,
	obj,
	oneOf,
	opt,
	Server,
	type Static,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { COLUMNS, DESCRIPTION_MAX, PRIORITIES, TASKS_MAX, TITLE_MAX } from "./cards.ts";
import { TASKS_NAME, tasksPlugin } from "./plugin.ts";

/** A task's id: made by the server when the task is added. */
export type TaskId = Brand<string, "edikabe.tasks.task">;
export const TaskId = str<TaskId>({ min: 1, max: 200 });
export const ClearDoneArgs = obj({ tasks: arr(TaskId, { min: 1, max: TASKS_MAX }) });

export const Column = oneOf(...COLUMNS);
export const Priority = oneOf(...PRIORITIES);

const TASK = {
	id: TaskId,
	title: str(),
	description: str(),
	priority: Priority,
	column: Column,
	createdAt: num(),
};

/** A task as the board reads its stored row (cards.ts's `Task`, its id branded). */
export const Task = obj(TASK);
export type Task = Static<typeof Task>;

/**
 * A task as the board shows it: its row, the session it started once it did (the session's workspace), and `unsent`
 * while that session has not got its first message (Start sends it again).
 */
export const Card = obj({
	...TASK,
	discussions: opt(arr(WorkspaceId)),
	session: opt(WorkspaceId),
	unsent: opt(bool()),
});
export type Card = Static<typeof Card>;

/** How a task's session stands in Pi (cards.ts's `SessionStanding`). */
export const Standing = oneOf("none", "live", "archived", "removed");

const Title = str({ min: 1, max: TITLE_MAX });
const Description = str({ max: DESCRIPTION_MAX });

/** What `add` takes: a title, and what else differs from a plain task in the backlog. */
const addFields = {
	title: Title,
	description: opt(Description),
	priority: opt(Priority),
	column: opt(Column),
};
export const AddArgs = obj(addFields);
export const LinkedAdd = obj({ ...addFields, attach: opt(WorkspaceId) });

/** What the agents' `update` tool takes: the task and only the fields to change (its column is `move`'s). */
export const UpdateArgs = obj({
	task: TaskId,
	title: opt(Title),
	description: opt(Description),
	priority: opt(Priority),
});

/** What a change takes: the task, and only the fields to change, its column among them. */
const changeFields = {
	task: TaskId,
	title: opt(Title),
	description: opt(Description),
	priority: opt(Priority),
	column: opt(Column),
};

export const LinkedChange = obj({ ...changeFields, attach: opt(WorkspaceId), detach: opt(arr(WorkspaceId)) });

// The legacy protocol checks the entire v2 contract, even though import only calls list.
// Never derive this enum from the current board: local.tasks 0.4.0 has no Idea column.
export const LegacyColumn = oneOf("backlog", "in-progress", "blocked", "review", "done");
const LegacyCard = obj({ ...TASK, column: LegacyColumn, session: opt(WorkspaceId), unsent: opt(bool()) });
const LegacyAdd = obj({ ...addFields, column: opt(LegacyColumn) });
const LegacyChange = obj({ ...changeFields, column: opt(LegacyColumn) });

export const baseBoard = {
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { cards: arr(LegacyCard) },
	methods: {
		/** Every task, in the order they were made. */
		list: method(obj({}), arr(LegacyCard)),
		add: method(LegacyAdd, LegacyCard),
		move: method(obj({ task: TaskId, column: LegacyColumn }), LegacyCard),
		/** Changes the fields given; the page's form sends a column with them, the agents' tool none. */
		update: method(LegacyChange, LegacyCard),
		remove: method(obj({ task: TaskId })),
		/**
		 * Starts a session for a task, as the person calling: a new session in Pi named by the task's title, its first
		 * message the title, the description and the task's id; the task is linked to it and moved to In progress. For a
		 * task whose session never got that message, sends it again; for one whose session was removed, starts anew.
		 * Refused where the session has its message, or is archived.
		 */
		start: method(obj({ task: TaskId }), LegacyCard),
		/** How a task's session stands, asked when its card can no longer read it. */
		standing: method(obj({ task: TaskId }), Standing),
	},
} as const;

/** A separate board and storage namespace, never a replacement server for local.tasks. */
export const Board = tasksPlugin.remote("board", {
	version: 2,
	...baseBoard,
	state: { cards: arr(Card) },
	methods: {
		...baseBoard.methods,
		list: method(obj({}), arr(Card)),
		add: method(LinkedAdd, Card),
		move: method(obj({ task: TaskId, column: Column }), Card),
		update: method(LinkedChange, Card),
		start: method(obj({ task: TaskId }), Card),
		clearDone: method(ClearDoneArgs),
		importLegacy: method(obj({})),
	},
});

/** The agents' tools, one switch each, in the order Settings shows them. */
export const TASKS_SWITCHES = ["list", "add", "move", "update", "remove"] as const;

/** The agent tools kind: one seeded in Pi, so every session's agents get the tools unless a place switches them off. */
export const TasksToolsKind = tasksPlugin.thing("tools", toolSwitches(TASKS_SWITCHES, TASKS_NAME));
