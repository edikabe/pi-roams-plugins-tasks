import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { after } from "node:test";

// A folder install has no private Pi Roam host inside the plugin. Stage the two
// sources under distinct basenames, just like Pi's own plugin loader does.
export async function stage(source = join(import.meta.dirname, ".."), name = "tasks") {
	const dir = await mkdtemp(join(tmpdir(), "tasks-test-"));
	after(() => rm(dir, { recursive: true, force: true }));
	const dest = join(dir, name);
	await cp(source, dest, {
		recursive: true,
		filter: (path) => ![".git", "node_modules", "test"].includes(basename(path)),
	});
	return dest;
}
