## Independent review of the browser check

I compared all 265 initial views (53 pages at five widths) with the recorded overflow and axe label targets. Both comparisons matched throughout. Three views had page overflow, including a one-pixel table overrun that produced 11 related findings. All 15 label warnings came from the same Reserve button pattern on three pages. Repeated widths and nested elements inflate the counts.

I checked both source diffs, inspected the screenshots and replayed both repairs in Chromium.

- **V02-F watch.** The original frame ran 113 px past the viewport at 768 px and 51 px at 1024 px. The right caption was missing at 768 px and cut off at 1024 px. Setting the figure width to 100% restored the right margin and caption. Both Sand and Ink had zero page overflow at all five widths. The pale caption still crosses the silver bracelet and can be hard to read.
- **D01-old reservation.** Removing the fixed label cleared the recorded axe mismatch at all five widths. Playwright’s accessibility snapshots showed the button name changing from “Reserve £35” through “Reserve £140” as the seat count rose. The original name stayed “Reserve”. The saved screenshots were byte-identical before and after.

These are two hand-selected repairs. They demonstrate how to investigate a warning, without establishing a generation improvement or general accessibility coverage. In separate Chromium examples, the check missed a wrong name supplied by `aria-labelledby` and flagged a correctly named “Save” button split across adjacent “Sa” and “ve” spans. Verify suspect names in the accessibility tree and inspect changed states visually.
