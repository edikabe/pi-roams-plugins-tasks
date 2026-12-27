import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { appView, CheckRow, PluginTexts, TaskAltIcon } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { BoardApp, BoardPane } from "./board.tsx";
import { messages } from "./messages.ts";
import { TASKS_SWITCHES, TasksToolsKind } from "./own.ts";
import { TasksApp, TasksPane } from "./own.web.ts";
import { TASKS_NAME } from "./plugin.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	self.contribute(PluginTexts, [
		{
			locale: "fr",
			plugins: {
				"edikabe.tasks": {
					title: TASKS_NAME,
					description:
						"Tableau Kanban bilingue avec sessions liées, outils pour les agents et nettoyage des tâches filtrées.",
				},
			},
		},
	]);
	const entry = { title: messages.message("app"), icon: TaskAltIcon };
	appView(self, { ...entry, id: TasksApp, component: BoardApp });
	self.contribute(SessionParts, [sidePart({ ...entry, token: TasksPane, component: BoardPane })]);
	switchesPage(self, TasksToolsKind, {
		makeRow: CheckRow,
		title: messages.message("app"),
		icon: TaskAltIcon,
		switches: TASKS_SWITCHES,
		note: messages.message("toolsNote"),
		hiddenLine: messages.message("toolsHidden"),
		labels: {
			list: { label: messages.message("toolList") },
			add: { label: messages.message("toolAdd") },
			move: { label: messages.message("toolMove") },
			update: { label: messages.message("toolUpdate") },
			remove: { label: messages.message("toolRemove") },
		},
	});
});
