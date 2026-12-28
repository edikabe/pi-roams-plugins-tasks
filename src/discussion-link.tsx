import { Link } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { useLinks, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import styles from "./tasks.module.css";

const INFO = ["info"] as const;
export function DiscussionLink({ id }: { id: WorkspaceId }) {
	const hold = useWorkspace(id, INFO);
	const links = useLinks();
	const { t } = useMessages(messages);
	if (hold.kind === "loading") return null;
	if (hold.kind !== "ready") return <span>{t("unavailable")}</span>;
	const name = hold.held.data.info.name || t("openSession");
	return (
		<Link
			className={styles.discussion}
			data-tasks-discussion=""
			title={name}
			href={links.href({ kind: "workspace", workspace: id }, { kind: "app", app: CodingApp, piece: [] })}
		>
			{name}
		</Link>
	);
}
