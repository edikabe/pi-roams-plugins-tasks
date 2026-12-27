// The board: the same cards in the app and the pane beside a chat. Six columns of cards, a
// filter by title above them, New task. A card moves by a drag onto a column or by its own column
// picker; a press on its title opens it. The cards are read from the server's board and followed: a change by anyone,
// a person or an agent, shows as it commits. A move shows at the press and is put right by the server's answer.
//
// A card starts a session (Start session): the server makes it, says the task to it and links the two. From then on
// the card says how the session stands, read from the session's row in Pi (its `activity`: followed, kept by the
// server, so no worker is asked), and a press on that opens the session where Pi opens it (Coding). A session that
// never got the task offers to send it again; one archived or removed says which, and a removed one a new start.

import { Button, IconButton, Link } from "@earendil-works/elanor-react";
import { type Context, type WorkspaceId, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	AddIcon,
	ConfirmPopover,
	ErrorLine,
	NotAvailable,
	SearchField,
	SheetFrame,
	useAction,
	useHeld,
	useLinks,
	useMessages,
	useRegistry,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarTitle } from "@earendil-works/pi-roam/v1/web/chrome";
import { SessionParts, WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import { type DragEvent, startTransition, useEffect, useEffectEvent, useOptimistic, useState } from "react";
import { type Column, changed, columnsOf, sessionState } from "./cards.ts";
import { ColumnIcon, FlagIcon, PlayIcon } from "./icons.tsx";
import { columns, messages, priorities, states } from "./messages.ts";
import { Board, type Card, type TaskId } from "./own.ts";
import { Pick } from "./pick.tsx";
import { type BoardCalls, columnOptions, TaskForm } from "./task-sheet.tsx";
import styles from "./tasks.module.css";

/** What the app reads of the board. */
const READ = ["cards"] as const;

type Move = { readonly task: TaskId; readonly column: Column };

/** The board once its cards are read, or why it can't be shown. */
function BoardScreen() {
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
			return <BoardView board={hold.held.plain} cards={hold.held.data.cards} />;
	}
}

/** The board in a pane of a session's side area, which insets nothing itself. */
export function BoardPane() {
	return (
		<div className={styles.pane} data-tasks-pane="">
			<BoardScreen />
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

function BoardView({ board, cards }: { readonly board: BoardCalls; readonly cards: readonly Card[] }) {
	const { t } = useMessages(messages);
	const hasLegacy = useRegistry(SessionParts)?.some(
		(part) => part.slot === "side" && part.part === "local.tasks.pane",
	);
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
				{hasLegacy && cards.length === 0 ? (
					<ConfirmPopover
						act={t("importAct")}
						title={t("importTitle")}
						text={t("importText")}
						data={{ "data-tasks-import-confirm": "" }}
						onConfirm={async (ctx) => {
							await board.importLegacy({}, ctx);
							setQuery("");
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
				{columnsOf(shown, query).map(({ column, cards: inside }) => (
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
								<p className={styles.empty}>{query.trim() === "" ? t("empty") : t("noMatch")}</p>
							) : null}
						</div>
					</section>
				))}
			</div>
			{sheet.isOpen("new") ? (
				<SheetFrame onClose={sheet.close} title={t("newTask")}>
					<TaskForm board={board} card={undefined} onDone={sheet.close} />
				</SheetFrame>
			) : null}
			{editing && openedCard !== undefined ? (
				<SheetFrame onClose={sheet.close} title={t("task")}>
					<TaskForm board={board} card={openedCard} key={openedCard.id} onDone={sheet.close} />
				</SheetFrame>
			) : null}
		</section>
	);
}

/**
 * One card: its title (a press opens the task), its column's picker, Start session or how its session stands, and its
 * priority where it has one.
 */
function CardView({
	board,
	card,
	dragging,
	onDrag,
	onDragEnd,
	onMove,
	onOpen,
}: {
	readonly board: BoardCalls;
	readonly card: Card;
	readonly dragging: boolean;
	readonly onDrag: (task: TaskId) => void;
	readonly onDragEnd: () => void;
	readonly onMove: (task: TaskId, column: Column) => void;
	readonly onOpen: () => void;
}) {
	const { t } = useMessages(messages);
	// The card's own call: one card's start never makes another's busy.
	const starting = useAction(board);
	const start = () => void starting.run((ctx) => board.start({ task: card.id }, ctx));
	return (
		<article
			className={styles.card}
			data-dragging={dragging ? "" : undefined}
			data-tasks-card={card.id}
			draggable
			onDragEnd={onDragEnd}
			onDragStart={(event) => {
				event.dataTransfer.setData("text/plain", card.title);
				event.dataTransfer.effectAllowed = "move";
				onDrag(card.id);
			}}
		>
			<button className={styles.open} onClick={onOpen} type="button">
				<span className={styles.titleText}>{card.title}</span>
			</button>
			<div className={styles.foot}>
				<Pick
					label={t("columnOf", card.title)}
					onPick={(column) => onMove(card.id, column)}
					options={columnOptions(t)}
					quiet
					value={card.column}
				/>
				{card.session === undefined ? (
					<StartButton
						label={t("startFor", card.title)}
						onStart={start}
						pending={starting.pending}
						title={t("start")}
					/>
				) : (
					<SessionLink
						board={board}
						onStart={start}
						pending={starting.pending}
						session={card.session}
						task={card.id}
						unsent={card.unsent === true}
					/>
				)}
				{card.priority === "none" ? null : (
					<span className={styles.priority} data-priority={card.priority}>
						<FlagIcon />
						{t(priorities[card.priority])}
					</span>
				)}
			</div>
			<ErrorLine text={starting.error} />
		</article>
	);
}

/** Start session, or one of its second tries: the play button, named for a screen reader and by its tooltip. */
function StartButton({
	label,
	title,
	pending,
	onStart,
}: {
	readonly label: string;
	readonly title: string;
	readonly pending: boolean;
	readonly onStart: () => void;
}) {
	return (
		<IconButton aria-label={label} data-tasks-start="" disabled={pending} onClick={onStart} title={title}>
			<PlayIcon />
		</IconButton>
	);
}

/** What a card reads of its session. */
const ACTIVITY = ["activity"] as const;

type SessionLinkProps = {
	readonly board: BoardCalls;
	readonly task: TaskId;
	readonly session: WorkspaceId;
	/** The session never got the task as its first message: Start sends it again. */
	readonly unsent: boolean;
	readonly pending: boolean;
	readonly onStart: () => void;
};

/**
 * How a card's session stands, as a link to it, with a second try where it never got its first message. A read that
 * failed says so and nothing more; a session the page can no longer read is asked about on the server (`Gone`).
 */
function SessionLink(props: SessionLinkProps) {
	const { t } = useMessages(messages);
	const { session, unsent, pending, onStart } = props;
	const hold = useWorkspace(session, ACTIVITY);
	const links = useLinks();
	switch (hold.kind) {
		case "loading":
			return null;
		case "failed":
			return <Plain state="unavailable" />;
		case "unavailable":
			return <Gone {...props} />;
		case "ready": {
			const state = sessionState(hold.held.data.activity);
			const label = unsent ? t("notSent") : t(states[state]);
			return (
				<>
					<Link
						aria-label={t("sessionLabel", label)}
						className={styles.session}
						data-tasks-session={unsent ? "unsent" : state}
						href={links.href(
							{ kind: "workspace", workspace: session },
							{ kind: "app", app: CodingApp, piece: [] },
						)}
						title={t("openSession")}
					>
						<WorkingMark working={!unsent && state === "working"} />
						{label}
					</Link>
					{unsent ? (
						<StartButton label={t("retry")} onStart={onStart} pending={pending} title={t("sendAgain")} />
					) : null}
				</>
			);
		}
	}
}

/** What a card says of a session it can't link to. */
type PlainState = "archived" | "removed" | "unavailable";
function Plain({ state }: { readonly state: PlainState }) {
	const { t } = useMessages(messages);
	return (
		<span className={styles.session} data-tasks-session={state}>
			{t(state)}
		</span>
	);
}

/**
 * A session the page can no longer read: archived (it can be restored, so the card keeps it), removed (the card may
 * start another), or out of the reader's reach. The server says which, asked once when the read is lost.
 */
function Gone({ board, task, session, pending, onStart }: SessionLinkProps) {
	const action = useAction(board);
	const { t } = useMessages(messages);
	const [answer, setAnswer] = useState<{ readonly session: WorkspaceId; readonly state: PlainState }>();
	const ask = useEffectEvent((signal: AbortSignal) =>
		action.overlap((given: Context) => board.standing({ task }, withAbortSignal(signal, given))),
	);
	useEffect(() => {
		const aborted = new AbortController();
		void ask(aborted.signal).then((result) => {
			if (aborted.signal.aborted) return;
			const state =
				result.kind === "done" && (result.value === "archived" || result.value === "removed")
					? result.value
					: "unavailable";
			setAnswer({ session, state });
		});
		return () => aborted.abort();
	}, [session]);
	if (answer === undefined || answer.session !== session) return null;
	return (
		<>
			<Plain state={answer.state} />
			{answer.state === "removed" ? (
				<StartButton label={t("restartLabel")} onStart={onStart} pending={pending} title={t("restart")} />
			) : null}
		</>
	);
}
