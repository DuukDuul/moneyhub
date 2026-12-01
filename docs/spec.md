# MoneyHub v1 spec (approved)

Currency THB. Dates are local calendar dates stored as `YYYY-MM-DD` (no timezone shift), shown `dd/mm/yyyy`, Gregorian year. Money is stored as integer satang. Light/dark follows the OS.

## 1. Data
- Contribution: id, date, amount (> 0), status `invested` | `planned`. Deposits only: no withdrawals, dividends or fees.
- Balance: id, date, amount (>= 0). Total Dime balance typed by the user; every update is kept as history.
- Settings: CP day/month (default 7 January), CP base year (2025), yearly target (10%), last backup time.
- Stored on the device in IndexedDB. No server, accounts, analytics or push notifications.

## 2. Calculations (src/core, pure functions)
- Current cost = sum of `invested` contributions dated today or earlier.
- A planned item counts as invested only after the user confirms it (amount and date editable first).
- Profit = latest balance - current cost; percent = profit / current cost. No balance or zero cost: show no value.

### Check point (CP)
- Happens every year on the chosen day/month, indefinitely. First CP is in 2027 (the older one in the Excel is dropped).
- years = CP year - 2025 (2027 = 2, 2028 = 3). Changing the CP day/month does not change this.
- target = cumulative cost up to and including the CP date x (1 + rate)^years, rounded to satang.
- Deliberately applies to the whole cost regardless of deposit date (the user's intended simple rule).
- Future CP: cost includes invested + planned. CP on or before today: invested only.
- A year without plans keeps the last cumulative cost.
- CP reached: compare with the latest balance dated on or before the CP date and show that balance's date; none = "No balance".
- Future CP: compare with the latest balance; show progress %, shortfall, planned deposits remaining until the CP, and growth still needed (shortfall - planned deposits, min 0).
- Show the next 5 CPs, with "Show more".

## 3. Screens (approved mockup)
1. Hub: "MoneyHub", settings icon, 2-column menu of 6 tiles: Investment (active); Income & Expense, Monthly Budget, Bills, Net Worth, Savings Goals ("Coming soon").
2. Investment: balance, profit and %, cost; "Update balance"; next CP card with date, progress bar, %, target; links to Records and Check points; primary "Add investment".
3. Records: Planned section (confirm action) and Invested section (with cumulative cost); add, edit, delete with confirmation.
4. Check points: card per CP with years, date, target, cost, and the comparison fields above.
5. Add/edit investment: amount, quick amounts, date, status.
6. Settings: import Excel, back up to file, restore, last backup, yearly target, CP day/month.

Updating the balance and viewing its history use a simple form/list in the same style.

## 4. Excel import and backup
- Read the first sheet, columns Date and Value only; other columns are formulas and ignored.
- Dates may be Excel serials or `dd/mm/yyyy` text. Known typo: text `07/02/0207` becomes `2027-02-07`. Any other invalid row is reported to the user, never silently dropped or guessed.
- On import, date after today = planned, otherwise invested. Show a preview before saving. Importing twice must not duplicate rows silently.
- Backup: one versioned JSON file with all data. Restore validates first, previews counts, asks before replacing, and is all-or-nothing.

## 5. Platform
- GitHub Pages, installable on iPhone, fully usable offline after first load. Request persistent storage.

## Later (not v1)
Income & Expense, Monthly Budget, Bills, Net Worth, Savings Goals.
