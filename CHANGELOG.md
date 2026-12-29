# Changelog

## [0.2.0]

- Filter the board by discussion, by current or parent Pi Roam space (including nested spaces), or by tasks without a discussion. Title search and confirmed cleanup respect the selected scope.
- Automatically link new agent tasks to their discussion. The side pane defaults to the current discussion and lets you opt out when creating a card. The standalone app still opens on all tasks.
- Link a card to multiple discussions and open them from the board without replacing the session started with ▶. Space filters follow moves and distinguish same-name spaces by path.
- Preserve existing task and launch records without a migration. Additional discussion links use a separate table. Existing cards without links can be associated manually.
- Fix compatibility with the five-column `local.tasks` 0.4.0 import protocol while keeping Ideas available on the new board.
- Refresh the English and French guides and screenshots, including instructions for importing from `local.tasks` 0.4.0.

## [0.1.0]

- Standalone Tasks board in the app switcher and beside conversations, with live English and French labels, linked sessions and five agent tools.
- Confirmed cleanup of visible completed tasks. Linked sessions and tasks moved out of Done are preserved.
- Optional, owner-initiated import from `local.tasks` 0.4.0 to an empty board. Storage and agent settings are independent.
