# Tasks

[Français](README.fr.md) · [More Pi Roam plugins](https://edikabe.github.io/pi-roam-plugins/) · [Roadmap](https://github.com/edikabe/pi-roam-tasks/blob/main/ROADMAP.md)

**Start a Pi session from a Kanban card.** Write the task once, press ▶ and Pi sends the title and description to a new session. The card moves to **In progress** and shows the session’s status. Click it to jump back into the conversation.

![Tasks in Pi Roam: six Kanban columns, an urgent blocked task, linked sessions and a Clear button in Done.](docs/screenshots/kanban-en.png)

## Quick start

In **Plugins → Add plugin**, paste:

```text
git:github.com/edikabe/pi-roam-tasks
```

Open **Tasks** in the app switcher for the full board, or choose **+ → Tasks** beside a chat. Both views update live. Select **New task**, give it a title and press **⌘/Ctrl + Enter** to save.

## Filter by discussion

The app opens on **All tasks**. Beside a chat, **This discussion** shows tasks created there by agents, cards linked manually and the card that launched the session. **No discussion** finds cards without either kind of link. Title search and **Clear** apply only to the filtered cards.

New cards in the pane have **Link to this discussion** checked by default. To link an existing card, switch to **All tasks**, open it, check the box and save. Repeat in another chat to keep both links. Click a discussion name on the card to open it. Unlinking never deletes a discussion or undoes a ▶ launch. Filters do not change access rights.

## Filter by space

In the side pane, choose **This space** or a parent space to include discussions in all its subspaces. This uses the Pi Roam hierarchy, not the folder on disk. A card appears once if any linked discussion belongs to that branch. When two spaces share a name, their paths distinguish them. Moving a discussion updates the view automatically. If the selected space no longer contains the open chat, the filter returns to **This discussion**. **Global** includes accessible discussions, while **All tasks** also includes unlinked cards.

## Work with your agents

- **Plan in six columns.** Set a priority, then drag a card from Idea to Done or use its column menu on mobile.
- **See what needs you.** A session can be working, waiting for you or idle. An idle session doesn’t mark the task done: you can still review the result.
- **Update the board from chat.** Try asking Pi: “List the blocked tasks, then move ‘Fix expired share links’ to Review.”
- **Clear finished work selectively.** Filter by title, then choose **Clear** in **Done**. Confirm the count to permanently delete only matching completed cards. Linked sessions stay intact.

## Migrate from `local.tasks` (optional)

The boards use separate storage and tools. **Import before creating your first card.**

1. Temporarily enable both plugins on the same Pi. The importer was tested with `local.tasks` 0.4.0. Wait for any starts in progress to finish and pause edits on the old board.
2. In the **empty** Tasks app (`edikabe.tasks`), click **Import from local.tasks** and confirm. This takes one snapshot of all cards, regardless of filter. It preserves IDs, titles, descriptions, priorities, columns, creation times, session links and pending delivery. It sends no messages and does not change the original board. It refuses to merge into a nonempty board.
3. Compare the cards and links. Review the new plugin’s agent tool permissions separately, then disable `local.tasks`. No ongoing sync: changes in the new board do not go back to the original. If the original plugin is absent, the import button is hidden.

## Access and storage

Pi stores one board with up to 500 tasks. Only Pi owners can open it. **By default, agents in all sessions can read and change the entire board.** Limit their tools by workspace under **Settings → Agent tools → Tasks**. Starting a session from a card and clearing completed tasks in bulk require a person.

The interface follows Pi’s language preference (English or French). Requires Pi Roam 1.12 or later in the 1.x series.

## Development

With Node.js 26.15.1 or later and Chrome or Chromium installed, run `npm ci --ignore-scripts`, `npm run check`, `npm test` and `npm run test:page`. Set `CHROMIUM_BIN` if needed. Tests use isolated Pi servers, sample cards and a simulated model.

Adapted by Edikabe from [Tasks by Oleg Mayhopar](https://github.com/Mayhopar/i-need-to-pi/tree/0796bb3f48fa3e700b0ec544d800ad5156e563fa/tasks). [MIT license](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md).
