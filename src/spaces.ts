// Use live, readable paths only. No folder names or membership snapshots are stored on cards.
type Step = { readonly workspace: string };
type Place = Step & { readonly path: readonly Step[] };
export type SpaceScope = `space:${string}`;
export function ancestors<T extends Place>(rows: readonly T[], current?: string) {
	const path = rows.find((row) => row.workspace === current)?.path;
	if (!path || path.at(-1)?.workspace !== current) return [];
	const visible = new Map(rows.map((row) => [row.workspace, row]));
	return path
		.slice(0, -1)
		.reverse()
		.flatMap((step) => visible.get(step.workspace) ?? []);
}
export function spaceMembers(rows: readonly Place[], scope: SpaceScope) {
	const id = scope.slice("space:".length);
	return new Set(rows.filter((row) => row.path.some((step) => step.workspace === id)).map((row) => row.workspace));
}
export function spaceValue(id: string): SpaceScope {
	return `space:${id}`;
}

/** Names are already localized and restricted to visible ancestors, nearest first. */
export function spaceLabels(names: readonly string[]): string[] {
	const seen = new Set<string>();
	const repeated = new Set<string>();
	for (const name of names) {
		if (seen.has(name)) repeated.add(name);
		seen.add(name);
	}
	return names.map((name, index) => (repeated.has(name) ? names.slice(index).reverse().join(" › ") : name));
}
