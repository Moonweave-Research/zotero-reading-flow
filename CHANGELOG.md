# Changelog

## 1.3.23 - 2026-12-24

- Keep library rows visible while Zotero loads reading data. Empty PDF positions now stay blank, and narrow columns show the start of a saved location.
- Give Status more space in new layouts while respecting saved column widths.
- Show how to resume a PDF, return to a bookmark and change several papers together in the illustrated guide.

## 1.3.22 - 2026-12-07

- Change the reading status of several selected papers from the right pane or the Reading Flow context menu. Overlapping batches run in command order.
- Keep the batch control with its own library tab or window in Zotero 11 beta, and remove it when its pane unloads.
- Restore open PDF tabs without recording a visit or marking the PDF Read. Deliberate reading resumes normal tracking.

## 1.3.21 - 2026-11-23

- Use one Mark as Read when closing a tab setting for PDFs and web snapshots. The existing choices are preserved, and automatic completion is off by default.
- With snapshot completion enabled, close the active tab at the end after at least 15 seconds of continuous viewing. Switches to other tabs, a restored tab that has not been deliberately selected, and moves to a new window do not trigger completion.
- A foreground PDF visit now advances a new-paper To Read preset to Reading, matching snapshots. Explicit statuses stay in place. Closing a PDF on its final page still works with the PDF option enabled.
- Prevent automatic Read on attachment removal and when another reader for the item remains open or is reopened before the mark is saved.

## 1.3.20 - 2026-11-21

- A new-item To Read default advances to Automatic (Reading) when you open a saved snapshot in Zotero or switch to its loaded tab. Background loads and session restore preserve the default. Previously saved statuses and explicit choices, including choosing To Read again, keep their priority.
- Recheck the new-item preference before a queued save. Capture the live PDF page before the tab closes so eligible automatic Read still works when a database transaction delays the close notification.
- Store new To Read defaults in v8 metadata. Use Reading Flow 1.3.20 or later on every device that edits those records.

## 1.3.19 - 2026-11-21

- Record the page actually visited in a split PDF or a second reader for the same attachment. Keep bookmarks and reading status independent.
- Put each preference description beside its control and report saved-search actions in the settings window. Avoid writing a previous new-item default if the setting changes while items are loading.
- Explain why To Read can remain selected after opening a snapshot and how to switch that item to Automatic.
- Report PDF actions in the statistics section that initiated them. Reopen statistics from the remaining library window when the original window closes in Zotero 11 beta.

## 1.3.18 - 2026-11-15

- Filter Reading Statistics by one exact parent-item tag, including automatic tags, within the selected view or library. Combine it with dataset, status, Important and activity-period filters without editing item data.
- Keep selected absent tags as empty results, disclose successful/stale tag conditions, and wrap long tag names. Verify native saved-search and collection scopes together with private group records.

## 1.3.17 - 2026-11-15

- Keep group-library reading records private to the local Zotero profile instead of shared Extra, including read-only groups. Preserve My Library storage and leave existing shared metadata untouched. Group records are not synced between devices.
- Use private records throughout status controls, Important, bookmarks, PDF/snapshot tracking, automatic completion and statistics. Explain their scope in the pane and avoid Extra-based group sidebar searches.

## 1.3.16 - 2026-11-15

- Add an off-by-default automatic Read option for loaded PDF tabs closed on their final visible page. Manual stages, other open readers for the same item, unknown locations, snapshots, EPUBs, and app shutdown do not trigger automatic completion.
- Label automatic Read separately from manual Read, keep Marked Read statistics manual-only, and provide Clear automatic Read in the item pane. Clearing preserves PDF positions, bookmarks, snapshot openings and manual choices.
- Persist automatic completion in v7 metadata only when the rule runs. The released 1.3.15 writer refuses v7 edits without changing bytes; all editing devices need 1.3.16 or a later v7-capable client for those records. Turning the option off stops future marks without rewriting existing records.

## 1.3.15 - 2026-11-15

- Derive automatic Reading after a loaded web snapshot opens, while preserving every manual stage. Closing a snapshot never marks it Read.
- Show Last snapshot opened separately from PDF activity. Snapshot openings do not create page positions, bookmarks, PDF activity history, or inferred reading-start dates.
- Write v6 metadata only when snapshot opening is recorded. Released 1.3.14 refuses edits to v6 records and preserves their bytes; every editing device needs 1.3.15 or a later snapshot-capable client for those items. Existing PDF-only records keep their current schema.

## 1.3.14 - 2026-11-11

- Keep the latest automatic PDF position and activity time when pending observations finish out of order.
- Set reading bookmarks and track automatic positions in the last focused split PDF pane.
- Report successful bookmark saves accurately when another observer edits unrelated Extra fields, and retain Undo.
- Keep the last successful statistics filters and stale warning after a refresh fails.
- Sort recently viewed PDFs by their last activity time within the selected period.
- Suppress cancelled PDF-action errors after selecting a different paper, and keep PDF lookup and actions working when reopening Reading Flow on the same paper.
- Cancel obsolete startup work and drain pending column registration when disabling or re-enabling the plugin.

This update retains the existing metadata format and preferences. Automatic PDF positions and reading bookmarks remain separate; Read is still a manual choice.

## 1.3.13 - 2026-11-09

- Keep bookmark save and Undo feedback accurate if another PDF toolbar fails to refresh. A rejected write still reports failure.

## 1.3.12 - 2026-11-09

- Finish draining PDF writes when a timer is cancelled during shutdown.
- Keep the statistics list’s expand and collapse control responsive after rerenders.
- Record only positions observed that day and keep confirmed final pages readable in the calendar.
- Resolve newly saved automatic positions by Zotero attachment key. Existing local-ID records remain readable without a bulk migration.

## 1.3.11 - 2026-11-08

- Record the visible PDF position after the reader finishes loading, including reopening at the same saved page without a page-change event (#43).
- Keep manual reading stages unchanged and identify the automatic status option as `Automatic (Reading)` or `Automatic (Unassigned)`. Reaching the final page or closing a tab never marks Read.

## 1.3.10 - 2026-10-26

### Fixed

- Isolate the Reading Flow section from the shared item pane’s intrinsic width calculation so its content cannot widen neighboring sections.
- Keep long PDF filenames within the panel and wrap bookmark/resume buttons without clipping enlarged text.

### Verification

- Add Gecko layout regression checks for four record states, three panel widths, two font sizes, collapsed/expanded details, and PDF-toolbar save/Undo.
- These checks exercise production rendering in a synthetic host. The Windows Zotero 10.0.6 report in issue #39 has not been verified on a Windows desktop; confirmation from the reporter is requested. No metadata format or preference changes are included.

## 1.3.9 - 2026-10-25

### Added

- Record when an item is explicitly marked Reading and show it separately from the latest PDF page activity. Starting Reading again updates the date; existing records are not backfilled.

### Changed

- Rename per-item and dashboard activity dates to **Last PDF activity** so page-position saves are not presented as proof of reading.

## 1.3.8 - 2026-10-25

### Added

- Explicit reading bookmarks with Bookmark here, Continue from bookmark, Remove bookmark, and session-scoped Undo.
- Attachment-key bookmark identity and previous-writer refusal checks for the v4 record format.

### Changed

- Separate manual reading status, independent Important, automatic last viewed, and deliberately saved reading bookmarks.
- Present page locations and activity dates consistently across the list, panel, and statistics; reaching the last page does not mark Read.
- Clarify retained history and manual Marked Read statistics; keep detailed position history optional.
- Refresh the Reading Flow section after navigation and improve narrow/enlarged-text layouts.
- Replace outdated documentation and screenshots with an English visual feature guide.
- Shorten bookmark and last-viewed labels in list columns while preserving full text in tooltips and accessibility labels.

### Fixed

- Refresh library status rows immediately after a manual status or Important change in the Reading Flow pane.

Real delivery between two devices remains unverified. Use compatible bookmark clients on all editing devices.

# 1.3.6 - 2026-08-28

### Added

- Added an explicit `Unassigned` state, `Clear Manual Status (Use Automatic)`, and a separate `Restart as To Read` action.
- Added an opt-in default status for newly added papers; the default remains `Unassigned` and performs no writes.
- Added large-batch confirmation and visible changed/not-changed/skipped/failed summaries, including PDF-to-parent normalization and read-only skips.
- Added a prominent, library-scoped control for creating and removing the native `Reading Flow — Tracked Papers` Saved Search, including current-library status and clear placement guidance.

### Fixed

- Renamed plugin-owned legacy `Reading Flow Metadata` Saved Searches to the clearer `Reading Flow — Tracked Papers` name when detected.
- Untouched library items no longer appear as `To Read` or enter the tracked reading set solely because an empty metadata line exists.
- Manual `Read` no longer fabricates measured completion, progress, or remaining-page coverage.
- `Reset Progress (Keep Manual Status)` now states its exact behavior, preserves manual status, and is a no-op without progress/resume data, while concurrent unrelated `Extra` changes are merged and competing Reading Flow metadata is preserved.
- Fixed Zotero 10 selected-library statistics and flushes pending PDF position updates before plugin/window shutdown.
- Unified fractional and legacy page-based progress resolution across displayed status, statistics, and completion history.
- Fixed all Reading Flow settings to use Zotero's global preference keys, including the previously ineffective new-item default.
- Made the new-item default prospective, atomic, history-free, and `dateModified`-preserving; historical sync items and every occupied Reading Flow namespace are preserved.
- Preserved duplicate, malformed, and future-version Reading Flow metadata instead of collapsing or overwriting it.
- Aligned completion color with the 95% completion threshold and exposed manual versus automatic status in tooltip/accessibility text.
- Deferred custom-column registration until Zotero's main item tree is mounted, preventing a clean-profile startup race.

# 1.3.5 - 2026-08-24

### Fixed

- Skip page-change tracking safely when Zotero's private Reader registry is unavailable instead of allowing the add-on observer to throw.
- Limit automatic progress tracking to PDF attachments so EPUB and snapshot positions are not stored as ambiguous page progress.

### Changed

- Added a public-release asset check that compares the tagged build with the published XPI and both tagged and `latest` update metadata.

# 1.3.4 - 2026-08-24

### Changed

- Declared compatibility with Zotero `10.0.*` after a Zotero 10 activation and Reader API compatibility check on macOS ARM64.
- Updated release verification so the packaged manifest and auto-update metadata must remain constrained to Zotero `10.0.*`.

### Documentation

- Updated installation and troubleshooting guidance for the Zotero 10 update channel.

# 1.3.3 - 2026-08-23

### Fixed

- Serialized same-item progress, status, and reset transitions so concurrent updates compose from the latest parent-item metadata instead of overwriting one another.
- Hardened failed-save rollback and cache invalidation so newer external `Extra` changes are preserved and stale cached state does not become the basis for a later write.
- Prevented delayed Reader saves from restoring progress after a newer reset, and skipped queued writes or refreshes during add-on shutdown.
- Scoped Reading Statistics day-detail cache ownership to the active dashboard lifecycle so closing an older window cannot discard a newer window's snapshot.

### Documentation

- Added a public comparison of Detailed columns, Compact Reading Flow, and Icons only using verified Zotero 9.0.6 captures.
- Clarified that Zotero's native chooser owns column visibility and that Compact/Icons changes only the optional composite column's content.
- This release does not change the stored Reading Flow schema or introduce private Zotero API dependencies.

# 1.3.2 - 2026-08-23

### Added

- Added an optional `Reading Flow` composite column, enabled only through Zotero's native column chooser, with **Compact** (status icon plus progress/date) and **Icons** (icon only) density modes.
- Added intuitive status icons: 📙 `To Read`, 📖 `Reading`, 📘 `Skimmed`, 📗 `Read`, and ⭐ `Important`.

### Fixed

- Reading Statistics now comes to the front on first open instead of appearing behind the library window.
- Never-read `To Read` items now show `Not started` in Compact mode instead of ambiguous missing-progress text.
- The composite column sorts recently read items first with never-read items last, while tooltips and accessible names preserve the full status, progress, and last-read meaning in both density modes.
- Registering, showing, hiding, or changing the density of the optional column preserves the existing `Progress`, `Status`, and `Last Read` layout and uses Zotero's safe native column behavior without automatic layout changes.

# 1.3.1 - 2026-08-23

### Added

- Selecting an active day in the Reading Statistics activity calendar now shows every matching paper, its recorded location, current status, last recorded update, and explicit `Show in Zotero` or `Resume` actions.

### Fixed

- Calendar drill-down results now retain the exact dashboard scope, reading-set dataset, and status filter that produced the selected snapshot.
- Serialized unit execution prevents the generated dashboard bundle from racing its deterministic packaging check.

# 1.3.0 - 2026-07-29

### Added

- Added a modeless **Reading Statistics** dashboard from the global **Tools** menu and the existing Reading Flow context menu; both entries reuse one window.
- Added `Current View` and `Entire Library` scopes plus `Reading set (tracked)` (default) and `All papers (inventory)` datasets for status composition, progress distribution, and known remaining-page coverage.
- Added bounded reading history with `7d`, `30d`, `90d`, `1y`, and `All time` views, including an activity calendar, papers with progress activity, unique first completions, and a semantic Recent Progress table.
- Added user-selected `Show in Zotero` and `Resume` actions to Recent Progress; Resume reuses the existing saved-page Reader path and never chooses a paper automatically.

### Changed

- Reading Flow now stores version-2 bounded daily history alongside its existing item metadata when progress is recorded.
- `All time` reports lifetime completion totals while clearly limiting detailed activity and progress views to retained history.
- Existing version-1 metadata remains readable, and unrelated `Extra` content remains preserved.
- The dashboard now uses a clean white default appearance with subtle neutral boundaries while preserving semantic status colors and system dark appearance.
- History-free libraries keep current statistics visible and show one onboarding message instead of presenting existing progress as past activity.
- Recent Progress initially shows eight rows and can expand in memory to all matching papers without adding persistent event records.

# 1.2.2 - 2026-07-19

### Fixed

- Preserve reset protection when Zotero item modification notifications invalidate cached Reading Flow data.
- Fail release-profile verification when the installed add-on version differs from the XPI under test.

# 1.2.1 - 2026-07-19

### Fixed

- Refresh cached Reading Flow data after external or synchronized Zotero item modifications.
- Retry temporarily dirty items before skipping a Reading Flow write.
- Restore the focused `Progress`, `Status`, and `Last Read` workflow and remove the experimental Flow/priority UI introduced in 1.2.0.

# 1.1.18 - 2026-07-19

### Fixed

- Updated release and auto-update metadata to use the canonical `Moonweave-Research/zotero-reading-flow` repository directly.
- Added release verification for the plugin Homepage metadata.
- Synchronized package and lockfile version metadata.

# 1.1.17 - 2026-07-19

### Fixed

- Added the repository URL to the plugin metadata so Zotero displays it under Homepage in the Add-ons manager.

# 1.1.16 - 2026-06-03

### Fixed

- Allow installation on source/self-built Zotero (version strings like `9.0.SOURCE.<hash>`, e.g. Arch Linux packages). Lowered `strict_min_version` from `9.0` to `8.999`, matching Zotero's recommended `prev_major.999` pattern — non-standard version strings sort below `9.0` under Gecko version comparison and were wrongly rejected as incompatible. (#3)

# 1.1.15 - 2026-06-03

### Added

- New plugin icon: an open book inside a progress ring that flows through the semantic status colors (to-read → reading → skimmed → read), shown in the Zotero Add-ons manager. Ships 48px and 96px (HiDPI) variants.

# 1.1.14 - 2026-05-12

### Fixed

- Prevented delayed reader progress saves from restoring progress after `Reset Reading Progress`.
- Avoided optimistic cache state when Zotero item saves fail, keeping UI state aligned with persisted metadata.
- Updated release and update URLs to the canonical `moonweave/zotero-reading-flow` GitHub repository.
- Corrected README `Last Read` examples to match the compact labels shown by the plugin.

# 1.1.13 - 2026-04-26

### Fixed

- Fixed inflated PDF page counts when Zotero reader internals report a conflicting page total, preferring stable cached or attachment metadata instead.

# 1.1.12 - 2026-04-26

### Changed

- Polished README setup guidance for first-time users, with practical research workflow examples.
- Removed unfinished experimental menu/popover features from code and tests, so only shipped behavior remains.
- Added `npm run check:release-profile` for reproducible install/profile validation before shipping.

# 1.1.11 - 2026-04-26

### Fixed

- Fixed `Resume Reading` menu label rendering and total-page context using live-reader precedence and reader-aware fallback paths.
- Hardened page-count resolution to ignore unrealistic totals so short PDFs no longer report inflated `400`-page counts from stale metadata.
- Added direct and native-menu fallback coverage for readable label updates to prevent blank submenu items.
- Rebuilt verify-safe XPI and changelog/docs release metadata for `1.1.11`.

# 1.1.10 - 2026-04-26

### Fixed

- Fixed Resume Reading labels so page context now includes totals from valid sources and the menu title remains visible even when native menu label setters differ.
- Fixed page-count source selection to prefer current reader values and filter out unrealistic totals before persisting/using it, preventing inflated `400`-page fallbacks for short PDFs.
- Added menu label fallback behavior that writes labels through `menuElem` when direct API label updates are not available.

# 1.1.9 - 2026-04-26

### Fixed

- Improved Resume Reading context label for direct PDF items by using parent flow data for `/ N` when available and PDF metadata as fallback, so PDF items selected directly now keep stable page context.

## 1.1.8 - 2026-04-26

### Fixed

- Improved Resume Reading menu behavior: now shows the resumable page (and total pages when available) with localized menu labels, and falls back cleanly when no resumable state is available.
- Added best-effort page count capture from PDF metadata for menu context and saved flow data.
- Hardened Resume Reading menu label rendering across native menu paths with direct label and l10n fallback handling.

## 1.1.7 - 2026-04-26

### Fixed

- Added explicit native-menu label fallbacks for all `Reading Flow` submenu actions so labels render reliably in Zotero context menus.
- Made menu commands use Zotero's command context, preserving the selected item for resume, status, and reset actions.

## 1.1.3 - 2026-04-25

### Fixed

- Fixed PDF progress tracking to prefer the live reader page index over stale saved page indices.
- Fixed Progress column rendering so the progress bar stays within the actual Zotero column width.

## 1.1.2 - 2026-04-25

### Fixed

- Fixed first-install column visibility so `Progress`, `Status`, and `Last Read` are shown automatically without manual column enabling.
- Hardened first-run column initialization against delayed `itemsView` startup timing and main-window load ordering.
- Added unit coverage for delayed `itemsView` availability and Zotero-window timer fallback during first-run initialization.

## 1.1.1 - 2026-04-23

### Fixed

- Fixed progress/status/last-read column layout so custom cell contents scale with the Zotero item-tree column width.
- Removed fixed/static custom-column widths to allow user resizing without distorting the progress bar.

## 1.1.0 - 2026-04-23

### Added

- Added normalized Reading Flow data handling in `src/flowData.ts`.
- Added recent-attachment-aware progress display.
- Added `Progress`, `Status`, and `Last Read` item-tree columns.
- Added the `Reading Flow` item context menu for status changes and progress reset.
- Added packaged Fluent locale strings.
- Added unit tests for flow data normalization, merge behavior, status inference, and relative date formatting.
- Added `npm run verify` with typecheck, unit tests, build, and XPI/update validation.
- Added `updates.json` generation during build.

### Changed

- Replaced the legacy `prefs.html` packaging path with `prefs.xhtml`.
- Removed the runtime dependency on `zotero-plugin-toolkit`.
- Constrained Zotero compatibility to `9.0.*` until newer versions are tested.
- Hardened startup and shutdown paths for Zotero 9.

### Fixed

- Fixed progress display for multi-attachment items by preferring the most recently read attachment.
- Fixed reset behavior so progress can be intentionally cleared.
- Fixed release packaging checks to reject missing locale files, mismatched versions, stale hashes, source files, and removed Zotero APIs.

## 1.0.0 - Private build

- Initial local prototype for Zotero 9 reading progress and visual organization.
