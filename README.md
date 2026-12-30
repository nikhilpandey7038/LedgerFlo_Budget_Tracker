# LedgerFlow — Budget Tracker with Live Summary

**InternCircle Fullstack Web Development · Project 09**

A responsive, zero-dependency budget tracker built with semantic HTML, modern CSS, and vanilla JavaScript. Every KPI card, chart bar, ratio graphic, and entry row is driven from a single source of truth (`entries` array) and persisted safely in `localStorage`.

## Features

- **Add, Edit & Delete Entries**: Record `income` and `expense` entries with categories, dates, positive INR amounts (up to 2 decimal places), and optional notes.
- **Inline Form Validation**: Custom error messages displayed directly beneath each field (`role="alert"`, `aria-invalid`, `aria-describedby`) with focus moved to the first invalid control.
- **Live Totals with Safe Math**: Uses `Array.prototype.reduce` and integer paise conversion (`Math.round(amount * 100)`) to avoid floating-point rounding drift. Formatted with `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`.
- **Charts Built Without Libraries**:
  - **Income vs. Expenses Ratio Bar** rendered with inline SVG (`<title>`, `<desc>`, `role="img"`, and clipped pill segments).
  - **Spending by Category** horizontal bar chart rendered with semantic HTML/CSS width percentages, colour swatches, INR amounts, percentage shares, and an accessible text summary.
- **Newest-First Entries Ledger**: Entries are sorted by date descending (then creation time descending). Income and expense items are differentiated by text badges (`Income` / `Expense`), directional symbols (`↗` / `↙`), explicit `+` / `−` signs, and colour accents — never by colour alone.
- **Filter & Search**: Filter entries by type (`All`, `Income`, `Expense`), category dropdown, and keyword search.
- **Undo Delete & Inline Clear Confirmation**: Deleting an entry shows a toast with an **Undo** action; clearing all entries asks for inline confirmation without blocking browser popups.
- **Safe Persistence (`localStorage`)**: Saves on every change and loads inside `try/catch` with schema validation. First visit seeds **10 invented sample entries** (never real financial data).

## Project Files

| File | Purpose |
| --- | --- |
| `index.html` | Semantic markup, accessible form, KPI cards, SVG ratio bar, chart container, and entries ledger |
| `styles.css` | Editorial light-mode design system, CSS custom properties, responsive breakpoints, and tabular numerals |
| `app.js` | Application state, integer-paise arithmetic, validation, DOM rendering, charting, and `localStorage` |
| `README.md` | Project overview, verification checklist, and submission instructions |

## Data Model

Each item in the `entries` array follows this structure:

```js
{
  id: "sample-01",
  type: "expense", // "income" | "expense"
  category: "Food & Groceries",
  amount: 1180,
  date: "2026-12-21", // YYYY-MM-DD
  note: "Fresh vegetables & coffee", // optional
  createdAt: 1766318284000
}
```

## How to Run Locally

1. Open this folder in **VS Code**.
2. Start **Live Server** (`index.html` → *Open with Live Server*), or open `index.html` directly in any modern browser.
3. Use **DevTools → Application → Local Storage** to inspect or clear the `ledgerflow_budget_entries_v1` key during testing.

## Submission Checklist

- [x] Only valid positive amounts, dates, and categories can be added
- [x] Totals (`Income`, `Spending`, `Balance`) stay accurate without floating-point drift
- [x] SVG ratio bar and category horizontal bar chart update immediately
- [x] Entries can be edited and deleted (with undo)
- [x] Data survives a page reload via `localStorage` inside `try/catch`
- [x] Income and expenses are conveyed with text badges, icons, signs, and colour
- [x] Chart includes accessible labels (`role="img"`, `<title>`, `<desc>`) and text summary
- [x] Pre-loaded with 10 invented sample entries for immediate preview/screenshots
- [x] Responsive across desktop, tablet, and mobile viewports

> **Note:** Never enter real financial information. All sample entries in this project use invented amounts.
