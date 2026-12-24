# More ways to use Reading Flow

[Back to the main reading workflow](../README.md#a-simple-reading-workflow)

The batch and page 9 / page 8 examples use a local build based on Reading Flow 1.3.22 in Zotero 11.0 for macOS. Earlier screenshots show 1.3.10 in Zotero 10.0.6. All examples use synthetic papers in isolated libraries.

## Return to two different pages

On page 8, click **Bookmark here**, then read on to page 9. Select the paper in your library and open Reading Flow using the book icon on the right.

**Open last viewed · page 9** resumes reading. Opening the bookmark first would change your last viewed page.

![Open last viewed returns to page 9 of the ten-page PDF](assets/workflows/p9.png)

Back in the library, click **Continue from bookmark · page 8**. Your bookmark stays on page 8 until you move or remove it.

![Continue from bookmark returns to page 8 of the same PDF](assets/workflows/p8.png)

## Without a reading bookmark

With a saved automatic position and no reading bookmark, the panel offers **Continue from last viewed**. In this example it opens page 8 of Sample paper.pdf. A brief page visit can move that automatic position; use the PDF reader’s **Bookmark here** when you want to keep a deliberate return point.

<img src="assets/workflows/automatic-only-detail.png" alt="Actual panel with No reading bookmark, automatic page 8 of 10, and Continue from last viewed page 8" width="625">

*This capture follows Remove bookmark, so session-scoped Undo is also available. A paper that has never had a bookmark uses the same last-viewed action without that Undo control. Without any saved position, the action becomes Open PDF. [Full automatic-only view](assets/workflows/automatic-only.jpg).*

## Change several papers together

1. Select two or more papers in the library. Expand the right pane if it's hidden.
2. Click **Change Reading Status…** below Zotero's **Edit Multiple Items…**. Choose a stage, or **Use Automatic** to let Reading Flow infer the status again.
3. Check the number of papers and click **Apply**. Changing the selection before applying cancels the pending choice.

![Three To Read papers selected with Skimmed chosen in the right pane, ready to apply](assets/workflows/batch-choose.png)

The first three papers now show **Skimmed**. The fourth stays **Reading**. To see these labels, right-click the **Title** header and enable **Status**.

![After Apply, only the three selected papers show Skimmed](assets/workflows/batch-result.png)

You can also right-click the selection and open **Reading Flow**. Use this menu for **Mark as Important** and **Clear Important** without changing the reading stage. [See the right-click menu](assets/workflows/batch-menu.jpg).

The result message reports changed, unchanged, skipped, and failed items. Selecting a parent paper and its PDF does not update that parent twice. Read-only or ineligible items are skipped; batches of 100 or more require confirmation.

## Compare Compact and Icons

First enable the optional combined **Reading Flow** column with Zotero's native column chooser. Open **Settings → Zotero Reading Flow → Reading Flow column density**.

**Compact** keeps the stage symbol, bookmark, automatic position, and PDF activity date together:

![Actual Compact column detail with book symbols and bookmark page 4, automatic position page 8, and activity date](assets/workflows/density-compact-detail.png)

**Icons** shows the stage symbol and independent Important star. Hover over a cell for the full details:

![Actual Icons column detail for the same sample papers, showing books and an independent Important star](assets/workflows/density-icons-detail.png)

*These are the same papers, with the same saved data; the selected row differs. Only the combined column's presentation changed. The separate Status column stays visible in both examples. [Full Compact view](assets/workflows/density-compact.jpg) · [Full Icons view](assets/workflows/density-icons.jpg).*

## Undo a bookmark change

Immediately after **Bookmark here**, **Undo** appears beside it in the PDF toolbar:

![Actual PDF toolbar showing Bookmark here, Undo, and Saved after saving page 4](assets/workflows/bookmark-undo-detail.png)

Use **Undo** to restore the previous bookmark. In the library panel the action is called **Undo bookmark change**. Undo is available for the current app session and will not overwrite a newer bookmark change from another client.

**Remove bookmark** clears the bookmark while keeping the automatic last-viewed position. The panel's **Set reading bookmark here** requires one open PDF for the paper; use the intended PDF's toolbar when several are open. [Full PDF reader capture](assets/workflows/bookmark-undo.jpg).

## Return to automatic status

Right-click the paper → **Reading Flow → Clear Manual Status (Use Automatic)**.

- A paper with a bookmark or recorded PDF activity becomes **Reading (automatic)**.
- Without that evidence, the stage becomes **Unassigned**.
- The bookmark, automatic position, Important flag, and any previously recorded reading start date are retained.

This removes the manual override. It does not mark the paper Read or measure how many pages you read.

<table>
<tr><th>Before: Read (manual)</th><th>After: Reading (automatic)</th></tr>
<tr>
<td><img src="assets/workflows/status-manual-detail.png" alt="Before clearing the manual stage: Read manual, Important, bookmark page 4 and automatic page 3 with two named PDFs" width="350"></td>
<td><img src="assets/workflows/status-automatic-detail.png" alt="After clearing the manual stage: Reading automatic with the same Important flag, dates, pages, and PDF identities" width="350"></td>
</tr>
</table>

*Only the stage's manual override changed. The checked Important flag, dates, bookmark, and automatic position are the same. [Full before view](assets/workflows/status-manual-before.jpg) · [Full after view](assets/workflows/status-automatic-after.jpg).*

## Explore the statistics filters

Open **Tools → Reading Statistics**. **Scope** chooses **Current View** or **Selected Library**. **Activity period** selects retained PDF activity; it does not reconstruct the paper's past status.

Expand **Filter items** to choose **Reading Flow items** or **All items (inventory)**, a stage, and **Important only**. Click an active calendar day to inspect papers with recorded PDF page changes on that date; click it again to clear the date selection.

![Actual statistics filters set to Selected Library, 7 days, Reading, and Important only](assets/workflows/statistics-filters-detail.png)

*These filters leave one matching paper in this sample. [Full filtered dashboard](assets/workflows/statistics-filters.jpg).*

![Actual selected activity day showing Recorded location Unknown, current Reading automatic with Important, and a distinct bookmark page 4 action](assets/workflows/statistics-day-detail.png)

*This paper has activity in two PDFs on the selected day, so **Recorded location** is **Unknown**: the daily record cannot identify a single position. The current status and bookmark action remain separate; the latter returns to the deliberately saved page 4. [Full selected-day dashboard](assets/workflows/statistics-day.jpg).*

**Show in Zotero** selects a paper in the library. The PDF action opens its displayed bookmark or automatic location. **Marked Read** counts your manual Read choices. Status changes alone do not count as PDF activity.

## Several PDFs or an unavailable attachment

A bookmark belongs to one specific PDF. When that PDF and the automatically tracked PDF differ, the panel names the files separately. Use **Bookmark here** inside the PDF you mean to mark.

![Actual panel distinguishing a page 4 bookmark in Sample paper.pdf from last viewed page 3 in Supplement.pdf](assets/workflows/multiple-pdfs-detail.png)

*The bookmark belongs to **Sample paper.pdf**, page 4. The automatic position belongs to **Supplement.pdf**, page 3. Each button opens its own file and position. [Full two-PDF view](assets/workflows/multiple-pdfs.jpg).*

If the bookmarked file is unavailable, its page is not silently applied to a different PDF. If multiple PDFs for one paper are open, the panel's general bookmark button is disabled; each reader's **Bookmark here** still identifies the intended file.

![Actual missing-file state retaining bookmark page 4, labeling Bookmark PDF Unavailable, and offering last viewed page 3 in Supplement.pdf separately](assets/workflows/missing-bookmarked-pdf-detail.png)

*The saved page remains visible, but **The bookmarked PDF file is unavailable on this device** replaces the bookmark-opening action. The separate automatic position can still be opened. This QA file was restored after the capture. [Full unavailable-file view](assets/workflows/missing-bookmarked-pdf.jpg).*

[Back to the README](../README.md) · [Troubleshooting](TROUBLESHOOTING.md) · [Capture provenance](assets/README.md)

## New items update in place

In an isolated English Zotero 10.0.6 library running released Reading Flow 1.3.10, a newly created paper changed from Unassigned to To Read, then Reading, without restarting or selecting another item. Toggling Important also updated its selected row. The panel recorded Reading started but left PDF activity and positions unrecorded because the sample has no PDF.

<img src="assets/workflows/new-item-status-detail.png" alt="Actual newly created Start a new paper row showing Reading and the independent Important star, with no PDF activity" width="900">

[Full new-item result](assets/workflows/new-item-reading-important.jpg). This is a bounded macOS observation, not a claim about every import, sync, or platform scenario.
