<div align="center">

<img src=".github/assets/zotero-reading-flow-mark-512.png" alt="Reading Flow logo" width="72">

# Zotero Reading Flow

**Keep your place, even when you skip ahead.**

[![Latest release](https://img.shields.io/github/v/release/Moonweave-Research/zotero-reading-flow?label=release)](https://github.com/Moonweave-Research/zotero-reading-flow/releases/latest) [![Verify](https://github.com/Moonweave-Research/zotero-reading-flow/actions/workflows/verify.yml/badge.svg)](https://github.com/Moonweave-Research/zotero-reading-flow/actions/workflows/verify.yml) [![Zotero](https://img.shields.io/badge/Zotero-9%20%7C%2010%20%7C%2011-blue)](https://www.zotero.org/download/) [![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[Install](#install) · [How it works](#a-simple-reading-workflow) · [Reading statistics](#reading-statistics) · [Questions](#questions) · [Build from source](#build-from-source)

</div>

Reading Flow helps you return to the page you meant to keep. Leave a **reading bookmark**, browse another section, and come back without losing your place. See that bookmark, your last viewed page, and your chosen reading status directly in Zotero.

> [!IMPORTANT]
> Version **1.3.23**. The overview below shows 1.3.10 on Zotero 10.0.6. See [batch editing on Zotero 11](docs/VISUAL_GUIDE.md#change-several-papers-together). [Install the latest release](https://github.com/Moonweave-Research/zotero-reading-flow/releases/latest).

![Actual English Zotero library showing To Read, Reading, Skimmed, Read, and Unassigned with Important states beside the Reading Flow panel](docs/assets/reading-status-library.jpg)

*See each reading stage in the library, with Important kept separate. All captures use separate test libraries with synthetic papers. Click an overview image to inspect it, or use the detail views below.*

## Install

1. Download **`zotero-reading-flow.xpi`** from the [latest published release](https://github.com/Moonweave-Research/zotero-reading-flow/releases/latest), or [build from source](#build-from-source).
2. In Zotero, open **Tools → Plugins**.
3. Open the gear menu, choose **Install Plugin From File…**, and select the `.xpi`.
4. Restart Zotero after installing or updating.

Supports **Zotero 9, 10 and 11**. Use Zotero's plugin installer for updates so the registered version matches the package.

### Try it with one PDF

Open a PDF and click **Bookmark here**. Go to another page, then select the paper in your library and click the book icon on the right. **Continue from bookmark** takes you back to the page you saved. **Open last viewed** takes you to the page you visited most recently.

A blank **Bookmark / Last Viewed** cell is normal before you open a PDF or save a bookmark. If the column is narrow, drag its header divider to widen it. If **Status** is missing, right-click **Title** and check **Status**.

To [change several papers together](docs/VISUAL_GUIDE.md#change-several-papers-together), select them and click **Change Reading Status…** on the right. Closing a tab won't mark it **Read** unless you enable **Mark as Read when closing a tab** in **Settings → Zotero Reading Flow**.

<details>
<summary>First setup: show the library columns</summary>

Right-click a **column heading** in the library, such as **Title**, and choose **Bookmark / Last Viewed**, **Status**, or **Last PDF Activity**. The combined **Reading Flow** column is optional and must be enabled separately. Column choices are saved by Zotero.

<img src="docs/assets/workflows/column-chooser-detail.png" alt="Actual native column menu listing Bookmark / Last Viewed, Status, Last PDF Activity, and Reading Flow; this QA example has Status and Reading Flow checked" width="445">

*The checkmarks show this sample’s column choices, not a required layout. [Full column-menu capture](docs/assets/workflows/column-chooser.jpg).*

</details>

## At a glance

| What you want to know | Where it appears | What it means |
| --- | --- | --- |
| Reading stage and Important flag | [Library row](docs/assets/reading-status-library.jpg) or the Reading Flow panel | The stage is your choice; Important is independent. |
| Page to return to | [Bookmark here](docs/assets/reading-bookmark-button.jpg), then the [panel](docs/assets/reading-bookmark-panel.jpg) | A bookmark changes only when you set or remove it. |
| Most recently viewed page | Library row or panel | Saved automatically when you visit a PDF page; a brief visit counts. |
| When you started Reading | [Reading started example](docs/assets/reading-started.png) | Recorded when you choose Reading, or a Reading default is applied to a new item; earlier dates are not guessed. |
| PDF activity and manual Read count | [Reading Statistics](#reading-statistics) | PDF activity describes saved page positions. **Marked Read** counts manual choices; optional automatic completion is counted separately. |
| Papers with Reading Flow data | [Tracked-papers list](docs/assets/reading-list-sidebar.jpg) | A native Zotero Saved Search, not a folder for one status. |

**A page visit is not proof that you read it.** Reading Flow does not calculate pages read or mark an item Read when you reach the last page.

## A simple reading workflow

### 1. Choose a reading stage

Select a paper and open its panel: click the **book-shaped Reading Flow icon** on the right, or right-click the paper → **Reading Flow → View Reading Flow**. Then choose **Status**. Choose **Reading** when you start; the panel records **Reading started**. The date updates if you start Reading again. Existing items are not backfilled because their earlier start date cannot be inferred reliably.

<img src="docs/assets/detail-panel-shortcut.png" alt="Actual book-shaped Reading Flow shortcut on Zotero's right-hand sidebar" width="72">

*This shortcut opens the panel; the library’s changing book symbols are separate.*

**Look for the open book.** In the optional combined **Reading Flow** column, changing **To Read → Reading** changes the orange closed-book symbol to an open book: **📙 → 📖**. The separate **Status** column spells out the stage, as shown in this close-up:

<table>
<tr><th>Status column — actual screenshot detail</th><th>Combined Reading Flow column — icon key</th></tr>
<tr>
<td><img src="docs/assets/detail-status-stages.png" alt="Enlarged Status column showing Unassigned with Important, Read, To Read, Reading with Important, Reading, and Skimmed" width="190"></td>
<td>
<img src="docs/assets/detail-reading-icons.svg" alt="Enlarged icon key illustration: orange closed book for To Read changes to an open book for Reading" width="420">
<p><strong>📙 To Read</strong> — saved for later</p>
<p><strong>📖 Reading</strong> — currently reading</p>
<p><strong>📘 Skimmed</strong> — skimmed, with the stage chosen by you</p>
<p><strong>📗 Read</strong> — marked Read by you</p>
<p><strong>⭐ Important</strong> — an independent flag that can accompany any stage</p>
</td>
</tr>
</table>

*The icon key explains the current symbols; it is not a second screenshot. Enable the optional **Reading Flow** column with Zotero's native column chooser to see the books. The separate **Status** column uses text labels. Zotero's item-type icon beside the paper title stays the same. Book emoji artwork varies by operating system.*

**Unassigned** means no stage has been chosen or inferred. **Reading (automatic)** can appear after PDF activity or a bookmark when no manual stage is set; the open book alone does not tell you whether the stage was set manually. Check the panel's Status label for that distinction. Reaching the last page alone does not change the book to **Read**. The optional completion rule also requires closing that PDF tab.

**A start date is separate from PDF activity:**

![Reading Flow showing Reading started separately from Last PDF activity, bookmark, and automatic last-viewed position](docs/assets/reading-started.png)

*This English 1.3.10 capture shows an item without a PDF. Its manually recorded start date is present while PDF activity and page positions are not.*

### 2. Save the page you want to return to

Open a PDF and choose **Bookmark here** in the **upper-right PDF toolbar, near Aa**. This saves a reading bookmark at the current page. No reading mode or timer needs to be switched on.

<img src="docs/assets/detail-bookmark-button.png" alt="Enlarged actual PDF toolbar: Bookmark here immediately to the left of Aa" width="370">

*This is the button to look for inside the PDF reader.*

<details>
<summary>Locate it in the full PDF reader window</summary>

![Actual Zotero PDF reader with the Bookmark here button in the upper-right toolbar and the PDF open at page 4](docs/assets/reading-bookmark-button.jpg)

</details>

### 3. Browse freely

Jump to the references, inspect a figure, or look at another page. Reading Flow updates **Last viewed (automatic)** while keeping your reading bookmark in place.

| What you see | What it means |
| --- | --- |
| **Reading bookmark** | A page you deliberately saved. Only a bookmark action changes it. |
| **Last viewed (automatic)** | The most recently displayed PDF page, including a brief visit. |
| **Status** | Your chosen stage, or **Reading (automatic)** when a bookmark or recorded PDF activity exists without a manual stage. |

**Neither a bookmark nor an automatic position measures pages read.** Visiting the last page does not mark a paper **Read**. Page numbers refer to positions in the PDF file; printed page labels may differ.

### 4. Continue from your bookmark

Return to the library, select the paper, and click the **book-shaped Reading Flow icon** on the right. You can also right-click the paper and choose **Reading Flow → View Reading Flow**.

Choose **Continue from bookmark** to return to your marked page. **Open last viewed** takes you to the automatic position instead. Without a bookmark, the primary action continues from the last viewed position, or opens the PDF when no saved position is available. [See the automatic-only example](docs/VISUAL_GUIDE.md#without-a-reading-bookmark).

<img src="docs/assets/detail-bookmark-actions.png" alt="Enlarged actual panel: bookmark at page 4 of 10, automatic last viewed at page 8 of 10, and separate buttons to open each position" width="504">

*In this example, **Continue from bookmark · page 4** returns to the page you saved; **Open last viewed · page 8** returns to the page you browsed afterward. **Remove bookmark** clears the bookmark, leaving the automatic position available.*

<details>
<summary>See the Reading Flow panel</summary>

![Zotero 10 Reading Flow panel showing a bookmark at page 4, an automatic position at page 8, and separate actions for each location](docs/assets/reading-bookmark-panel.jpg)

*The 1.3.10 panel separates **Reading started**, **Last PDF activity**, your bookmark at page 4, and the automatic position at page 8. Neither position measures pages read.*

</details>

**Changed your mind?** Use **Undo** after setting a bookmark, or **Remove bookmark** in the panel. Undo is available during the current app session and does not overwrite a newer bookmark change from another client.

## Organize your reading

- **Choose a stage:** `To Read`, `Reading`, `Skimmed`, or `Read`. Set it in the panel or the paper's **Reading Flow** context menu. **Important** is a separate flag, so a paper can be both **Read** and **Important**.
- **Keep automatic status:** choose **Clear Manual Status (Use Automatic)** in the context menu to remove your manual override. Untouched items remain **Unassigned**.
- **Change several papers at once:** select the papers and choose **Change Reading Status…** in the right pane. You can also right-click the selection and choose a status under **Reading Flow**.
- **Scan the library:** use Zotero's native column chooser to show **Bookmark / Last Viewed**, **Status**, **Last PDF Activity**, or the optional combined **Reading Flow** column. Column visibility and layout stay under Zotero's control.
- **Choose a density:** in **Settings → Zotero Reading Flow**, **Compact** shows a status icon with position and activity date; **Icons** keeps the status icon with full information in its tooltip. This changes only the optional combined column.
- **Create a reading list:** **Settings → Zotero Reading Flow → Add to Sidebar** creates one native **Reading Flow — Tracked Papers** Saved Search per selected editable library.
- **Set a default for new items:** **Default status for new papers** starts at **No preset**. Choosing a default affects eligible items added afterward; it does not rewrite the existing library.

## Reading list and settings

For the smaller controls and less frequent tasks, see the **[visual guide](docs/VISUAL_GUIDE.md)**: [batch status changes](docs/VISUAL_GUIDE.md#change-several-papers-together), [Compact vs Icons](docs/VISUAL_GUIDE.md#compare-compact-and-icons), [bookmark Undo](docs/VISUAL_GUIDE.md#undo-a-bookmark-change), [automatic status](docs/VISUAL_GUIDE.md#return-to-automatic-status), [statistics filters](docs/VISUAL_GUIDE.md#explore-the-statistics-filters), and [multiple or missing PDFs](docs/VISUAL_GUIDE.md#several-pdfs-or-an-unavailable-attachment).

<details>
<summary>Compare the actual Compact and Icons columns</summary>

**Compact — stage, saved positions, and activity date:**

<img src="docs/assets/workflows/density-compact-detail.png" alt="Actual English Zotero Compact column showing bookmark 4/10, last viewed 8/10, book symbols, and activity date" width="700">

**Icons — stage and Important symbols; hover for details:**

<img src="docs/assets/workflows/density-icons-detail.png" alt="The same English Zotero rows in Icons mode showing books and the independent Important star" width="700">

*Both captures use Reading Flow 1.3.10. The same saved data is shown in two display modes, with a different row selected; the separate Status column is unchanged.*

</details>

Open **Settings → Zotero Reading Flow** to add **Reading Flow — Tracked Papers**, choose the optional combined column's density, or set a default for future eligible additions. **No preset** leaves new items untouched. Existing items keep their current data.

<img src="docs/assets/workflows/settings-controls-detail.png" alt="Actual settings detail showing Compact column density and Unassigned status for newly added papers" width="600">

*Earlier settings layout. The current pane labels the empty preset No preset. Display changes apply to the optional combined column. The new-item default applies only to future eligible additions. [Full settings window](docs/assets/reading-flow-settings.jpg).*

<details>
<summary>See the tracked-papers list in Zotero</summary>

![Actual English Zotero library with the Reading Flow tracked-papers Saved Search selected and papers in multiple reading stages](docs/assets/reading-list-sidebar.jpg)

*The selected Saved Search includes papers with Reading Flow metadata. It is not a folder for one status. Untouched, unassigned papers stay outside it; an unassigned paper with Important metadata can appear.*

</details>

## Optional automatic completion

Under **Settings → Zotero Reading Flow**, **Mark as Read when closing a tab** lets you choose **Off**, **PDFs only**, **Web snapshots only**, or **PDFs and web snapshots**. It starts at **Off** on a fresh profile.

For items using Automatic status, close a PDF on its actual final page, or close a web snapshot while its end is visible after at least 15 seconds in the active tab. A short snapshot that fits in the reader counts as being at the end. Another reader for the item must be closed. Manual stages are preserved.

The pane labels the result **Automatic (Read)** and shows **Automatically marked Read**. **Clear automatic Read** removes that mark while preserving manual choices, bookmarks, PDF history and snapshot openings. Statistics keep **Marked Read** manual-only and show **Automatic Read** separately. This is an automation rule, not proof of reading.

Turning the option off stops future marks but does not remove saved ones. Only recording an automatic completion upgrades an item to v7. Every editing device needs 1.3.16 or a later v7-capable client for upgraded items; released 1.3.15 preserves those bytes but cannot edit them. Items without automatic completion keep their existing format.

## Reading statistics

**Snapshot support (1.3.15):** a loaded web snapshot opening can derive **Reading (automatic)** when no manual stage is set. **Last snapshot opened** is separate from PDF activity; snapshots do not create PDF page positions or calendar activity. Snapshot activity requires v6 or newer metadata. A new-item To Read default uses v8 and keeps that format after an opening. Use Reading Flow 1.3.20 or later on every device that edits those records. Earlier versions, including 1.3.19, preserve v8 records and show them as unavailable.

<img src="docs/assets/workflows/statistics-position-detail.png" alt="Actual statistics row: reading bookmark page 4 of 10, automatic last viewed page 8 of 10, Last PDF activity 2026-10-26 14:01, and Reading automatic with Important" width="920">

[Open the full statistics dashboard](docs/assets/reading-bookmarks-statistics.jpg).

*In this 1.3.10 capture, you bookmarked page 4 and looked at page 8. The item is **Reading (automatic) · Important** and **Marked Read** is 0. Neither reaching a page nor setting a bookmark marks a paper Read.*

Open **Tools → Reading Statistics**, or right-click a paper and choose **Reading Flow → View Current View Statistics**.

The dashboard brings together **reading bookmarks, automatic positions, last PDF activity, and status**. Its calendar shows days with recorded PDF page changes. Select an active day to inspect the matching papers; **Show in Zotero** selects a paper, and the PDF action opens the displayed bookmark or saved position.

- **Check Scope first.** A newly opened dashboard starts at **Current View**. Choose **Selected Library** for the whole active library. Reopening an existing statistics window preserves its filters.
- **Tag filter (1.3.18).** Open **Filter items → Tag** to select one exact parent-item tag, including automatic tags. It combines with Items, Status, Important and the activity period. Attachment-only tags do not match the parent. To use a saved search or collection, select it in Zotero, keep **Current View**, then Refresh; **Selected Library** uses the whole selected library. A tag absent from the new scope stays selected and gives an empty result until cleared.
- **Use the activity period for activity.** Current status and position describe the item now. The period controls which retained activity is shown.
- **Treat Marked Read as your judgment.** It counts papers explicitly marked **Read**, not papers that reached the last page.
- **Expand details when needed.** **Position history** contains available daily farthest-position comparisons and reset counts. **Status and saved positions** contains the optional breakdowns.

Detailed PDF activity history retains at most **366 days**; older or legacy activity may be missing. A brief visit can update the last PDF position, but that does not prove the page was read.

<details>
<summary>See the filters and a selected activity day</summary>

Choose a scope, expand **Filter items**, then combine a stage with **Important only**:

<img src="docs/assets/workflows/statistics-filters-detail.png" alt="Actual English statistics controls: Selected Library, 7 days, Reading Flow items, Reading, and Important only" width="770">

Click an active calendar day to see its matching papers. The PDF action identifies the saved bookmark separately:

<img src="docs/assets/workflows/statistics-day-detail.png" alt="Actual selected activity day showing Recorded location Unknown, current Reading automatic with Important, and a separate bookmark page 4 action" width="714">

*This sample has one matching paper, with activity in two PDFs that day. **Recorded location: Unknown** means the daily record cannot identify a single PDF position. **Current status** describes the paper now; the bookmark action still returns to page 4. [More filter examples and full-window captures](docs/VISUAL_GUIDE.md#explore-the-statistics-filters).*

</details>

## Questions

### Why does a paper stay To Read after I open its PDF?

A manual status stays until you change it. In the Reading Flow panel's **Status** menu, choose **Automatic (Reading)** or **Automatic (Unassigned)** to let recorded PDF activity determine the status. Reading Flow 1.3.11 also records opening a loaded PDF at the same saved page ([#43](https://github.com/Moonweave-Research/zotero-reading-flow/issues/43)). Neither opening nor changing a page marks it Read. Choose **Read** yourself when you finish.


### Does it decide whether I actually read a page?

No. It records navigation and a bookmark you explicitly choose. A short visit counts as an automatic position update; time spent on a page does not prove that you read it. Set **Read** yourself.

### Will it change my PDFs or replace my existing records?

PDF files are not modified. For My Library, Reading Flow keeps its data in one `ReadingFlow:` line in the parent item's **Extra** field and preserves unrelated Extra content. Existing automatic positions are not converted into reading bookmarks. Disabling or uninstalling the plugin leaves its metadata in place.

### Can I use it in a group library?

Since 1.3.17, group libraries use **your private local record**, including read-only groups. Status, Important, bookmarks, PDF activity, snapshot openings and optional automatic Read are saved only in your Zotero profile. They do not change the shared item or another member's record. Existing ReadingFlow lines in shared Extra are ignored and left unchanged; they are not imported as your own activity.

Group records **do not sync between devices**. They are stored in `reading-flow-private.json` in the Zotero profile directory, not the data directory. Include this file in profile backups. Disabling or uninstalling leaves it in place. Deleted or departed group records are retained locally for recovery; this patch does not publish or migrate them. The Extra-based sidebar search cannot list private group records; use **Reading Statistics → Tracked papers** within the selected group instead. My Library continues to use Extra and Zotero metadata sync.

### Does it sync between devices?

For My Library, the Extra record follows Zotero's metadata sync. Private group records stay in this profile. Bookmarks and automatic positions saved by 1.3.12 identify the PDF by its Zotero attachment key. Use 1.3.12 or newer on each device for automatic resume, and make sure the PDF is available there. Earlier automatic positions use local IDs and continue to work where the saved ID matches. Opening the PDF records a new position using its key.

Use **1.3.8 or newer** on every device that needs to read or edit bookmark records. **Reading started** records require **1.3.9 or newer** on every device that needs to view or edit them. Version 1.3.8 preserves those newer records but shows them as unsupported, without their details or editing controls. Actual device-to-device delivery has **not yet been verified**; attachment-key resolution, supported-client round trips, and previous-writer refusal have been tested.

### What if a paper has several PDFs, or a file is missing?

A bookmark belongs to its specific PDF. The panel distinguishes that file from the automatically tracked PDF when they differ. A missing bookmarked file is reported as unavailable; its page is not silently applied to another attachment. With several open PDFs for one paper, use **Bookmark here** inside the intended PDF.

### What does Reset tracked PDF positions clear?

**Reading Flow → Advanced → Reset tracked PDF positions** clears automatic current and maximum positions. It preserves the reading bookmark, manual status, Important flag, reading start date, last PDF activity, and retained history. To clear the bookmark, use **Remove bookmark** in the panel.

### Where is Bookmark here? Why are my columns missing?

**Bookmark here** appears inside the PDF reader, not the library toolbar. Check that **1.3.8 or newer** is installed and restart after updating. For hidden columns, use the library's native column chooser. The optional combined **Reading Flow** column must be enabled manually.

Position tracking supports **PDFs**. Manual status and Important also work for items without a PDF; EPUB positions are not tracked. For other problems, see [Troubleshooting](docs/TROUBLESHOOTING.md) or [report an issue](https://github.com/Moonweave-Research/zotero-reading-flow/issues).

## Build from source

Requires **Node.js 22**, npm, Git, `zip`, and `unzip`. Clone with history: verification uses a pinned previous client to check that old writers preserve new bookmark records.

```bash
git clone https://github.com/Moonweave-Research/zotero-reading-flow.git
cd zotero-reading-flow
npm ci
npm run verify
```

Install the resulting **`zotero-reading-flow.xpi`** through **Tools → Plugins → Install Plugin From File…**, then restart Zotero. Verification runs TypeScript checks, unit tests, the XPI build, package/update-manifest checks, and previous-writer compatibility checks. Generated artifacts are ignored by Git.

For maintainers: [documentation index](docs/README.md) · [release process](docs/RELEASE.md) · [release notes](CHANGELOG.md) · [test-profile checker](scripts/check-release-profile.js). Reading Flow has no separate reading-data upload service; plugin updates use its declared GitHub release channel. Zotero's own sync and network behavior are separate.
