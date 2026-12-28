# Puzzle Journey Tracker

A lightweight, responsive Duolingo-style puzzle event tracker and exact probability calculator built with plain HTML, CSS, and JavaScript. There is no backend, build step, account, API key, or dependency to install.

## Run locally

Because the app is static, either option works:

1. Open `index.html` directly in a browser, or
2. Serve the folder with any static server. For example, with Python installed:

   ```bash
   python -m http.server 8000
   ```

   Then visit <http://localhost:8000>.

Progress is stored automatically in the browser's `localStorage` for this site. The Export JSON button creates a backup file; Import JSON restores one.

## Use the tracker

- Edit the number in any puzzle row to change its baseline progress. Add or remove puzzles as needed. Use the pencil icon beside a puzzle name to rename it; names are display-only and never change progress or history.
- Every new piece (normal or duplicate-converted) is pending until you place it. Use **Piece assignment** to put each pending piece on an incomplete puzzle. Completed puzzles cannot be selected. Pieces you do not place stay pending across refreshes, and **Unassign** returns a placed piece to pending.
- Enter one daily report per local calendar date. A report records lessons and duplicate rewards; normal rewards and duplicate conversions are recalculated in date order. Use **Edit** to correct a report.
- Change event rules in **Event settings**. Existing progress and daily history are retained while derived calculations update.
- The dashboard always shows actual tracker values. Use the pencil icon beside **Duplicate inventory** to correct your real carried duplicate count (0 up to one below the conversion threshold); the change is saved locally, updates the progress toward the next guaranteed piece and completion odds, and applies to later daily reports.
- Use **What-if simulator** to test another probability, lesson schedule, duplicate inventory, or pieces-needed target. Simulator inputs are stored separately from actual data and only change the simulated scenario, comparison, and projection results; they never alter the dashboard, real duplicate inventory, recorded progress, or daily history. Select **Use tracker values** to leave simulation mode.
- The scenario table uses the binomial distribution and includes each possible duplicate count for the current number of lesson opportunities. The simulator handles 0% and 100% duplicate probabilities deterministically.

## Mathematical model

For `n` remaining lesson opportunities, duplicate probability `p`, and `k` future duplicates:

`P(D = k) = C(n, k) × p^k × (1 - p)^(n-k)`

For each outcome, normal new rewards are `n - k`. Guaranteed new pieces are:

`floor((current duplicate inventory + k) / duplicate conversion threshold)`

The completion probability is the sum of the probabilities for all outcomes where normal plus guaranteed new pieces meet the remaining-piece target. The model uses normalized binomial probabilities calculated from logarithmic recurrence, not random simulation. Pending pieces are already obtained, so they reduce the pieces still needed by the calculator exactly once; they count toward puzzle progress and completion only after they are placed on a puzzle, and placed pieces never push a puzzle above its target.

## Deploy free with GitHub Pages

1. Create a new GitHub repository.
2. Upload `index.html`, `styles.css`, `app.js`, and `README.md` to the repository's default branch.
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, select the default branch and `/ (root)`, then save.
5. GitHub will show the published URL after the Pages workflow finishes. Open that URL and progress will remain local to each browser/device through `localStorage`.

No data is sent to GitHub Pages or any external service by the app.
