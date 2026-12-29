import type { SpaceScope } from "./spaces.ts";
export type Scope = SpaceScope | "allTasks" | "thisDiscussion" | "unlinked";
export const defaultScope = (current?: string): Scope => (current ? "thisDiscussion" : "allTasks");

/** When the current chat moves out of the selected space, return to that chat rather than the whole board. */
export function resolveScope(selected: Scope, options: readonly { value: Scope }[], current?: string): Scope {
	return options.some((option) => option.value === selected) ? selected : defaultScope(current);
}
export function inScope(
	card: { session?: string | undefined; discussions?: readonly string[] | undefined },
	scope: Scope,
	current?: string,
	members?: ReadonlySet<string>,
) {
	switch (scope) {
		case "allTasks":
			return true;
		case "unlinked":
			return !card.session && !card.discussions?.length;
		case "thisDiscussion":
			return !!current && (card.session === current || !!card.discussions?.includes(current));
		default:
			return (
				!!members &&
				((!!card.session && members.has(card.session)) || !!card.discussions?.some((id) => members.has(id)))
			);
	}
}

// Apply only the form's edits, not a stale snapshot of all links.
export function editLinks<T extends string>(before: readonly T[], add?: T, remove: readonly T[] = []): T[] {
	const result = new Set(before);
	for (const id of remove) result.delete(id);
	if (add) result.add(add);
	return [...result];
}
export function linkChanges<T extends string>(before: readonly T[], after: readonly T[]) {
	const attach = after.find((id) => !before.includes(id));
	const detach = before.filter((id) => !after.includes(id));
	return { ...(attach ? { attach } : {}), ...(detach.length ? { detach } : {}) };
}
