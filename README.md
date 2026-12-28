# Tasks

[Français](README.fr.md) · [Roadmap](https://github.com/edikabe/pi-roam-tasks/blob/main/ROADMAP.md) · A shared Kanban board for Pi Roam. Use it as an app or beside a conversation. Both views follow the same cards live. English and French follow Pi’s language preference, including while a form is open.

## Use the board

- Open **Tasks** in the app switcher (`/?app=edikabe.tasks.app`) or choose **+ → Tasks** beside a chat. Scroll horizontally on narrow screens.
- **New task** accepts a title, description, priority and starting column. Click a title to edit it. Save with Cmd/Ctrl+Enter. Move tasks by dragging or using the card’s column picker.
- Filter by title. **Clear** in **Done** asks for confirmation with the number of matching cards. It **permanently deletes only the visible completed tasks**. The server skips tasks already deleted or moved out of Done. Clear the filter first to include every completed task. Removing a card never stops or deletes a session.
- **Start session** creates a conversation in Global using its defaults, sends the task and ID and moves the card to In progress. Click a session’s status to open it. **Idle** does not mean Done. If delivery fails, **Send again** retries the same message. Archived sessions keep their links; removed sessions can be replaced.

## Filter by discussion

The app opens on **All tasks**. Beside a chat, **This discussion** shows tasks created there by agents, cards linked manually and the card that launched the session. **No discussion** finds cards without either kind of link. Title search and **Clear** apply only to the filtered cards.

New cards in the pane have **Link to this discussion** checked by default. To link an existing card, switch to **All tasks**, open it, check the box and save. Repeat in another chat to keep both links. Click a discussion name on the card to open it. Unlinking never deletes a discussion or undoes a ▶ launch. Filters do not change access rights.

## Migrate from `local.tasks` (optional)

The boards use separate storage and tools. **Import before creating your first card.**

1. Temporarily enable both plugins on the same Pi. The importer was tested with `local.tasks` 0.4.0. Wait for any starts in progress to finish and pause edits on the old board.
2. In the **empty** Tasks app (`edikabe.tasks`), click **Import from local.tasks** and confirm. This takes one snapshot of all cards, regardless of filter. It preserves IDs, titles, descriptions, priorities, columns, creation times, session links and pending delivery. It sends no messages and does not change the original board. It refuses to merge into a nonempty board.
3. Compare the cards and links. Review the new plugin’s agent tool permissions separately, then disable `local.tasks`. No ongoing sync: changes in the new board do not go back to the original. If the original plugin is absent, the import button is hidden.

## Access and agents

One board per Pi, up to 500 tasks in Pi’s store. Only Pi owners can open it. By default **agents across sessions can read and modify the entire board**, even outside the session that created a task. Under **Settings → Agent tools → Tasks**, restrict `edikabe__tasks__tools__list`, `__add`, `__move`, `__update` and `__remove` by place. Starting sessions, importing and bulk cleanup require a person.

## Local setup and verification

Use Pi Roam 1.12 and a compatible Node.js (26.15.1 or later). In Pi’s Plugins settings, add the absolute path to this folder. For development, run `npm ci --ignore-scripts`, `npm run check`, `npm test` and `npm run test:page` in this directory. The browser suite uses Chrome or Chromium (`CHROMIUM_BIN` if needed). Set `LEGACY_TASKS` to a trusted `local.tasks` source directory to include the cross-plugin migration tests in both suites. These tests run isolated servers with synthetic tasks and a simulated model. `TASKS_SHOTS` optionally names an existing screenshot directory.

Independent adaptation by Edikabe of [Oleg Mayhopar’s Tasks 0.4.0](https://github.com/Mayhopar/i-need-to-pi/tree/0796bb3f48fa3e700b0ec544d800ad5156e563fa/tasks). [MIT](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md).
