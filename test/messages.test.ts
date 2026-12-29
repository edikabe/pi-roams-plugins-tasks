import assert from "node:assert/strict";
import { it } from "node:test";
import { createLanguage } from "@earendil-works/pi-roam/v1";
import { COLUMNS, PRIORITIES } from "../src/cards.ts";
import { columns, messages, priorities, states } from "../src/messages.ts";

it("keeps catalog signatures in sync and renders shared states in the reader’s language", () => {
	const catalogs = messages.translations;
	assert.deepEqual(
		catalogs.map((c) => c.locale),
		["en", "fr"],
	);
	const signatures = (texts: Record<string, unknown>) =>
		Object.entries(texts)
			.map(([key, v]) => [key, typeof v, typeof v === "function" ? v.length : 0])
			.sort();
	assert.deepEqual(signatures(catalogs[0].messages), signatures(catalogs[1].messages));
	const language = (locale: string) =>
		createLanguage(locale, { catalogs: new Map(), own: new Map(), locales: [] }, () => {});
	let current = language("en");
	const t = messages.reading(() => current);
	assert.equal(t("app"), "Tasks");
	assert.equal(t("appScope"), "Filter by discussion link");
	const full = messages.message("boardFull", 500);
	assert.deepEqual(
		COLUMNS.map((k) => t(columns[k])),
		["Idea", "Backlog", "In progress", "Blocked", "Review", "Done"],
	);
	assert.equal(t("clearTitle", 1), "Delete 1 completed task?");
	assert.match(t.render(full), /500 tasks/);
	current = language("fr-CA");
	assert.equal(t("appScope"), "Filtrer par lien avec une discussion");
	assert.equal(t("app"), "Tasks");
	assert.deepEqual(
		COLUMNS.map((k) => t(columns[k])),
		["Idées", "À faire", "En cours", "Bloquées", "À vérifier", "Terminées"],
	);
	assert.deepEqual(
		PRIORITIES.map((k) => t(priorities[k])),
		["Sans priorité", "Urgente", "Haute", "Moyenne", "Basse"],
	);
	assert.equal(t(states.idle), "Au repos");
	assert.equal(t("clearTitle", 2), "Supprimer 2 tâches terminées ?");
	assert.match(t.render(full), /500 tâches/);
	current = language("de");
	assert.equal(t("clear"), "Clear");
});
