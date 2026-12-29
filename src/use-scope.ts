import type { RolePlaceRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useMessages, useNames } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo, useState } from "react";
import { defaultScope, resolveScope, type Scope } from "./discussions.ts";
import { messages } from "./messages.ts";
import type { Option } from "./pick.tsx";
import { ancestors, spaceLabels, spaceMembers, spaceValue } from "./spaces.ts";
export function useScope(places: readonly RolePlaceRow[], current: WorkspaceId | undefined) {
	const { t } = useMessages(messages);
	const [selected, setScope] = useState<Scope>(defaultScope(current));
	const names = useNames();
	const parents = useMemo(() => ancestors(places, current), [places, current]);
	const options: Option<Scope>[] = [{ value: "allTasks", label: t("allTasks") }];
	if (current) {
		options.push({ value: "thisDiscussion", label: t("thisDiscussion") });
		const labels = spaceLabels(parents.map((step) => names.place(step.kind, step.name)));
		parents.forEach((step, index) => {
			const label = labels[index]!;
			options.push({
				value: spaceValue(step.workspace),
				label: index === 0 ? t("thisSpace", label) : t("parentSpace", label),
			});
		});
	}
	options.push({ value: "unlinked", label: t("unlinked") });
	const scope = resolveScope(selected, options, current);
	useEffect(() => {
		if (scope !== selected) setScope(scope);
	}, [scope, selected]);
	const members = useMemo(
		() =>
			scope === "thisDiscussion" || scope === "allTasks" || scope === "unlinked"
				? undefined
				: spaceMembers(places, scope),
		[scope, places],
	);
	return { scope, setScope, options, members };
}
