// The board: the same cards in the app and the pane beside a chat. Six columns of cards, a
// filter by title above them, New task. A card moves by a drag onto a column or by its own column
// picker; a press on its title opens it. The cards are read from the server's board and followed: a change by anyone,
// a person or an agent, shows as it commits. A move shows at the press and is put right by the server's answer.

import { Button } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, type RolePlaceRow, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	ConfirmPopover,
	ErrorLine,
	NotAvailable,
	SearchField,
	SheetFrame,
	useAction,
	useHeld,
	useMessages,
	useRegistry,
	useRolePlaces,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarTitle } from "@earendil-works/pi-roam/v1/web/chrome";
import { SessionParts } from "@earendil-works/pi-roam/v1/web/transcript";
import { type DragEvent, startTransition, useEffect, useOptimistic, useState } from "react";
import { CardView } from "./card-view.tsx";
import { type Column, changed, columnsOf } from "./cards.ts";
import { inScope } from "./discussions.ts";
import { ColumnIcon } from "./icons.tsx";
import { columns, messages } from "./messages.ts";
import { Board, type Card, type TaskId } from "./own.ts";
import { Pick } from "./pick.tsx";
import { type BoardCalls, TaskForm } from "./task-sheet.tsx";
import styles from "./tasks.module.css";
import { useScope } from "./use-scope.ts";

/** What the app reads of the board. */
const READ = ["cards"] as const;

type Move = { readonly task: TaskId; readonly column: Column };

/** The board once its cards are read, or why it can't be shown. */
const EMPTY: readonly RolePlaceRow[] = [];
const ANY_PLACE = {} as const;
function BoardScreen({ current, places = EMPTY }: { current?: WorkspaceId; places?: readonly RolePlaceRow[] }) {
	const hold = useHeld(Board, {}, READ);
	switch (hold.kind) {
		case "loading":
			return null;
		case "unavailable":
			return (
				<div className={styles.app} data-tasks="unavailable">
					<NotAvailable />
				</div>
			);
		case "failed":
			return (
				<div className={styles.app} data-tasks="failed">
					<ErrorLine text={hold.error} />
				</div>
			);
		case "ready":
			return (
				<BoardView
					places={places}
					key={current}
					current={current}
					board={hold.held.plain}
					cards={hold.held.data.cards}
				/>
			);
	}
}

/** The board in a pane of a session's side area, which insets nothing itself. */
export function BoardPane({ session }: { session: WorkspaceId }) {
	const tree = useRolePlaces(PI_WORKSPACE, ANY_PLACE);
	return (
		<div className={styles.pane} data-tasks-pane="">
			<BoardScreen places={tree.kind === "ready" ? tree.rows : EMPTY} current={session} />
		</div>
	);
}

/** The same live board at the full width of the app. */
export function BoardApp() {
	const { t } = useMessages(messages);
	return (
		<div className={styles.pane} data-tasks-app="">
			<TitleBarTitle title={t("app")} />
			<BoardScreen />
		</div>
	);
}

function BoardView({
	places,
	board,
	cards,
	current,
}: {
	places: readonly RolePlaceRow[];
	current: WorkspaceId | undefined;
	readonly board: BoardCalls;
	readonly cards: readonly Card[];
}) {
	const { t } = useMessages(messages);
	const hasLegacy = useRegistry(SessionParts)?.some(
		(part) => part.slot === "side" && part.part === "local.tasks.pane",
	);
	const { scope, setScope, options, members } = useScope(places, current);
	const [query, setQuery] = useState("");
	const [opened, setOpened] = useState<TaskId>();
	const [dragging, setDragging] = useState<TaskId>();
	const [over, setOver] = useState<Column>();
	const sheet = useSheet();
	const action = useAction(board);

	// A move as the person made it, until the server's cards say the same (or it was refused: then it goes back).
	const [shown, guess] = useOptimistic(cards, (now, move: Move) =>
		now.map((card) => (card.id === move.task ? (changed(card, { column: move.column }) ?? card) : card)),
	);
	const move = (task: TaskId, column: Column) => {
		if (shown.find((card) => card.id === task)?.column === column) return;
		startTransition(async () => {
			guess({ task, column });
			// `overlap`: a second card moved while the first's call is out goes too.
			await action.overlap((ctx) => board.move({ task, column }, ctx));
		});
	};

	const openedCard = opened === undefined ? undefined : cards.find((card) => card.id === opened);
	const { close } = sheet;
	const editing = sheet.isOpen("task");
	// A task deleted elsewhere while its sheet is open leaves nothing to edit.
	useEffect(() => {
		if (editing && openedCard === undefined) close();
	}, [editing, openedCard, close]);

	const drop = (column: Column) => (event: DragEvent) => {
		event.preventDefault();
		setOver(undefined);
		if (dragging !== undefined) move(dragging, column);
		setDragging(undefined);
	};

	return (
		<section aria-label={t("app")} className={styles.app} data-tasks="ready">
			<header className={styles.head}>
				<div className={styles.filter}>
					<SearchField
						autoFocus={false}
						clearLabel={t("clearFilter")}
						data={{ "data-tasks-filter": "" }}
						onChange={setQuery}
						placeholder={t("filter")}
						value={query}
					/>
				</div>
				<Pick label={t(current ? "scope" : "appScope")} value={scope} onPick={setScope} options={options} />
				{hasLegacy && cards.length === 0 ? (
					<ConfirmPopover
						act={t("importAct")}
						title={t("importTitle")}
						text={t("importText")}
						data={{ "data-tasks-import-confirm": "" }}
						onConfirm={async (ctx) => {
							await board.importLegacy({}, ctx);
							setQuery("");
							setScope("allTasks");
						}}
						trigger={
							<Button data-tasks-import="" hierarchy="tertiary">
								{t("importButton")}
							</Button>
						}
					/>
				) : null}
				<Button data-tasks-new="" iconStart={<AddIcon />} onClick={() => sheet.open("new")}>
					{t("newTask")}
				</Button>
			</header>
			<ErrorLine text={action.error} />
			<div className={styles.columns}>
				{columnsOf(
					shown.filter((card) => inScope(card, scope, current, members)),
					query,
				).map(({ column, cards: inside }) => (
					<section
						aria-label={t(columns[column])}
						className={styles.column}
						data-over={over === column ? "" : undefined}
						data-tasks-column={column}
						key={column}
						onDragLeave={(event) => {
							if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(undefined);
						}}
						onDragOver={(event) => {
							if (dragging === undefined) return;
							event.preventDefault();
							event.dataTransfer.dropEffect = "move";
							if (over !== column) setOver(column);
						}}
						onDrop={drop(column)}
					>
						<h2 className={styles.columnHead}>
							<ColumnIcon column={column} />
							<span>{t(columns[column])}</span>
							<span className={styles.count}>{t("count", inside.length)}</span>
							{column === "done" && inside.length > 0 ? (
								<ConfirmPopover
									key={JSON.stringify(inside.map((card) => card.id))}
									act={t("delete")}
									data={{ "data-tasks-clear-confirm": "" }}
									onConfirm={async (ctx) => {
										await board.clearDone({ tasks: inside.map((card) => card.id) }, ctx);
									}}
									text={t("clearText")}
									title={t("clearTitle", inside.length)}
									trigger={
										<Button data-tasks-clear="" hierarchy="tertiary" semantic="negative">
											{t("clear")}
										</Button>
									}
								/>
							) : null}
						</h2>
						<div className={styles.cards}>
							{inside.map((card) => (
								<CardView
									board={board}
									card={card}
									dragging={dragging === card.id}
									key={card.id}
									onDrag={setDragging}
									onDragEnd={() => {
										setDragging(undefined);
										setOver(undefined);
									}}
									onMove={move}
									onOpen={() => {
										setOpened(card.id);
										sheet.open("task");
									}}
								/>
							))}
							{inside.length === 0 ? (
								<p className={styles.empty}>
									{scope === "allTasks" && query.trim() === "" ? t("empty") : t("noMatch")}
								</p>
							) : null}
						</div>
					</section>
				))}
			</div>
			{sheet.isOpen("new") ? (
				<SheetFrame onClose={sheet.close} title={t("newTask")}>
					<TaskForm current={current} board={board} card={undefined} onDone={sheet.close} />
				</SheetFrame>
			) : null}
			{editing && openedCard !== undefined ? (
				<SheetFrame onClose={sheet.close} title={t("task")}>
					<TaskForm current={current} board={board} card={openedCard} key={openedCard.id} onDone={sheet.close} />
				</SheetFrame>
			) : null}
		</section>
	);
}
