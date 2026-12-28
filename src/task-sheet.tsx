// A task's form, in a sheet: a new task (title, description, priority, the column it starts in) or one opened from
// its card (the same fields, and Delete, which asks first). Cmd/Ctrl+Enter saves. Saving an opened task sends, in
// one call, only the fields the person changed since the sheet opened: the form keeps the card as it was then and
// compares with that, so a field someone else changed meanwhile and the form never touched stays theirs.

import { Button, Field, Form, Input, Stack, TextArea } from "@earendil-works/elanor-react";
import type { Context, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ConfirmPopover, ErrorLine, type Owned, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
	COLUMNS,
	type Column,
	cleanTitle,
	DESCRIPTION_MAX,
	isSave,
	PRIORITIES,
	type Priority,
	saveChange,
	TITLE_MAX,
} from "./cards.ts";
import { DiscussionLink } from "./discussion-link.tsx";
import { editLinks, linkChanges } from "./discussions.ts";
import { columns, messages, priorities } from "./messages.ts";
import type { Card, TaskId } from "./own.ts";
import { type Option, Pick } from "./pick.tsx";
import styles from "./tasks.module.css";

export function columnOptions(t: ReturnType<typeof messages.in>): readonly Option<Column>[] {
	return COLUMNS.map((value) => ({ value, label: t(columns[value]) }));
}

/** The board's calls a form makes. */
export type BoardCalls = Owned & {
	add(
		args: { attach?: WorkspaceId; title: string; description: string; priority: Priority; column: Column },
		ctx: Context,
	): Promise<unknown>;
	move(args: { task: TaskId; column: Column }, ctx: Context): Promise<unknown>;
	update(
		args: {
			task: TaskId;
			attach?: WorkspaceId;
			detach?: WorkspaceId[];
			title?: string;
			description?: string;
			priority?: Priority;
			column?: Column;
		},
		ctx: Context,
	): Promise<unknown>;
	importLegacy(args: Record<string, never>, ctx: Context): Promise<unknown>;
	clearDone(args: { tasks: TaskId[] }, ctx: Context): Promise<unknown>;
	remove(args: { task: TaskId }, ctx: Context): Promise<unknown>;
	start(args: { task: TaskId }, ctx: Context): Promise<unknown>;
	standing(args: { task: TaskId }, ctx: Context): Promise<"none" | "live" | "archived" | "removed">;
};

/**
 * The form of `card`, or of a new task without one; `onDone` once it saved or deleted, unless the form has gone by
 * then (its sheet closed while the call was out: whatever is open now is not its to close).
 */
export function TaskForm({
	current,
	card,
	board,
	onDone,
}: {
	current: WorkspaceId | undefined;
	readonly card: Card | undefined;
	readonly board: BoardCalls;
	readonly onDone: () => void;
}) {
	const { t } = useMessages(messages);
	const priorityOptions = PRIORITIES.map((value) => ({ value, label: t(priorities[value]) }));
	// The card as it was when the form opened: what the fields start from and what a save compares with.
	const [opened] = useState(card);
	const [ids, setIds] = useState(() => editLinks(opened?.discussions ?? [], opened ? undefined : current));
	const links = linkChanges(opened?.discussions ?? [], ids);
	const [title, setTitle] = useState(opened?.title ?? "");
	const [description, setDescription] = useState(opened?.description ?? "");
	const [priority, setPriority] = useState<Priority>(opened?.priority ?? "none");
	const [column, setColumn] = useState<Column>(opened?.column ?? "backlog");
	const action = useAction(board);
	const shown = useRef(true);
	useEffect(() => {
		shown.current = true;
		return () => {
			shown.current = false;
		};
	}, []);
	const done = () => {
		if (shown.current) onDone();
	};

	const clean = cleanTitle(title);
	const draft = { title, description, priority, column };
	const change = opened === undefined ? null : saveChange(opened, draft);
	const ready =
		clean !== null && (opened === undefined || (change !== null && Object.keys({ ...change, ...links }).length > 0));

	const save = async () => {
		if (clean === null || !ready) return;
		const result = await action.run(async (ctx) =>
			opened === undefined
				? board.add({ ...draft, ...links, title: clean }, ctx)
				: board.update({ task: opened.id, ...change, ...links }, ctx),
		);
		if (result.kind === "done") done();
	};

	return (
		<Form
			aria-label={card === undefined ? t("newTask") : t("task")}
			onFormSubmit={() => void save()}
			onKeyDown={(event) => {
				const { key, metaKey, ctrlKey } = event;
				if (!isSave({ key, metaKey, ctrlKey, isComposing: event.nativeEvent.isComposing })) return;
				event.preventDefault();
				void save();
			}}
		>
			<Stack align="stretch" gap="medium">
				<Field.Root>
					<Field.Label>{t("title")}</Field.Label>
					<Input
						autoFocus={card === undefined}
						data-tasks-title=""
						maxLength={TITLE_MAX}
						onValueChange={setTitle}
						value={title}
					/>
				</Field.Root>
				<Field.Root>
					<Field.Label>{t("description")}</Field.Label>
					<TextArea
						className={styles.description}
						data-tasks-description=""
						maxLength={DESCRIPTION_MAX}
						onValueChange={setDescription}
						rows={8}
						value={description}
					/>
				</Field.Root>
				<div className={styles.picks}>
					<Labelled label={t("column")}>
						<Pick label={t("column")} onPick={setColumn} options={columnOptions(t)} value={column} />
					</Labelled>
					<Labelled label={t("priority")}>
						<Pick label={t("priority")} onPick={setPriority} options={priorityOptions} value={priority} />
					</Labelled>
				</div>
				{current && current !== card?.session ? (
					<label className={styles.linkRow}>
						<span>{t("attach")}</span>
						<input
							type="checkbox"
							data-tasks-attach=""
							checked={ids.includes(current)}
							onChange={(event) =>
								setIds(event.target.checked ? editLinks(ids, current) : editLinks(ids, undefined, [current]))
							}
						/>
					</label>
				) : null}
				{ids
					.filter((id) => id !== current)
					.map((id) => (
						<div key={id} className={styles.linkRow}>
							<DiscussionLink id={id} />
							<Button type="button" hierarchy="tertiary" onClick={() => setIds(editLinks(ids, undefined, [id]))}>
								{t("detach")}
							</Button>
						</div>
					))}
				<ErrorLine text={action.error} />
				<div className={styles.actions}>
					{card === undefined ? null : (
						<ConfirmPopover
							act={t("delete")}
							onConfirm={async (ctx) => {
								await board.remove({ task: card.id }, ctx);
								done();
							}}
							text={card.session === undefined ? t("deleteText") : t("deleteLinked")}
							title={t("deleteTitle")}
							trigger={
								<Button data-tasks-delete="" hierarchy="tertiary" semantic="negative">
									{t("delete")}
								</Button>
							}
						/>
					)}
					<span className={styles.hint}>{card === undefined ? t("addHint") : t("saveHint")}</span>
					<Button data-tasks-save="" disabled={!ready} pending={action.pending} type="submit">
						{card === undefined ? t("add") : t("save")}
					</Button>
				</div>
			</Stack>
		</Form>
	);
}

/** A picker under its name: a group, not a field (a field lends its one control its label; a dropdown has its own). */
function Labelled({ label, children }: { readonly label: string; readonly children: ReactNode }) {
	return (
		<div className={styles.labelled}>
			<span className={styles.label}>{label}</span>
			{children}
		</div>
	);
}
