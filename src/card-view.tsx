// A card starts a session (Start session): the server makes it, says the task to it and links the two. From then on
// the card says how the session stands, read from the session's row in Pi (its `activity`: followed, kept by the
// server, so no worker is asked), and a press on that opens the session where Pi opens it (Coding). A session that
// never got the task offers to send it again; one archived or removed says which, and a removed one a new start.

import { IconButton, Link } from "@earendil-works/elanor-react";
import { type Context, type WorkspaceId, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { ErrorLine, useAction, useLinks, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useEffectEvent, useState } from "react";
import { type Column, sessionState } from "./cards.ts";
import { DiscussionLink } from "./discussion-link.tsx";
import { FlagIcon, PlayIcon } from "./icons.tsx";
import { messages, priorities, states } from "./messages.ts";
import type { Card, TaskId } from "./own.ts";
import { Pick } from "./pick.tsx";
import { type BoardCalls, columnOptions } from "./task-sheet.tsx";
import styles from "./tasks.module.css";

/**
 * One card: its title (a press opens the task), its column's picker, Start session or how its session stands, and its
 * priority where it has one.
 */
export function CardView({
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
			{card.discussions?.map((id) => (
				<DiscussionLink key={id} id={id} />
			))}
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
