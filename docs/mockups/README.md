# Mockups

Visual references for key screens, exported from the design canvas. They show layout, copy, spacing and colors; they are not production code.

The files use the canvas's component format (`.dc.html`): plain HTML with inline styles inside `<x-dc>`, plus a small script block. Static screens open fine in a browser (ignore the missing `support.js`). Screens marked "data-driven" fill in values from their script block via `{{placeholders}}`, so read their markup and script together rather than opening them.

| File | Screen | Notes |
| --- | --- | --- |
| `Main.dc.html` | Home, light | Data-driven; has a `dark` switch. The light and dark color tokens are in its script block. |
| `HomeDark.dc.html` | Home, dark | Wraps `Main` with `dark` on |
| `HomeEmpty.dc.html` | Home, first time | Static. Import invitation in place of Recent, budgets prompt, sync card |
| `Transactions.dc.html` | Transactions | Data-driven; group by day, account or category, with subtotals and a summary bar |
| `ImportUpload.dc.html` | Import CSV, step 1 | Static |
| `ImportMap.dc.html` | Import CSV, step 2 | Static. Column mapping with a preview of the bank's raw headers |
| `ImportReview.dc.html` | Import CSV, step 3 | Static. Duplicates unchecked by default, inline categories |
| `CreateAccount.dc.html` | Create account | Static |
| `Unlock.dc.html` | Unlock | Static |
| `RecoveryKit.dc.html` | Save Recovery Kit | Static, part of the enable-sync flow |
| `RecoveryConfirm.dc.html` | Confirm Recovery Kit | Data-driven; type back the last group (`4BLZ` in the mockup) |

Shared visual rules (from `docs/design.md`): Nunito, tabular figures for amounts, 12px card corners, 8px control corners, fully rounded progress bars, soft amber for over-budget, no heavy shadows.
