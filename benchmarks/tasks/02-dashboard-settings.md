# Benchmark Task 02 — Dashboard Settings & Filter Workbench (Holdout)

- **ID**: `02-dashboard-settings`
- **Role**: Strict holdout validation brief for Session 1 self-improvement loop
- **Domain**: Dark operational console settings (`SignalDeck Console`)
- **Theme / Density**: Dark operational precision (`compact`)

## Requirements
Build a functional operational settings & filter workbench for **SignalDeck Console**:
1. **Live Searchable Settings Filter**: Clearable search input filtering preference rows live by keyword, showing an accessible empty-state + `Clear search` button when nothing matches, and `Escape` clearing input cleanly.
2. **Interactive Preference Controls**: Accessible switches (`role="switch"`, `aria-checked`), searchable region/retention selector, and dirty-state tracking displaying pending change count with working Save & Discard actions.
3. **Destructive Confirmation `<dialog>`**: `"Reset Workspace Defaults"` button opens a native modal `<dialog>` (`showModal()`) with `Cancel` (`autofocus`) and `Confirm Reset`; `Escape` or `Cancel` restores focus to the trigger cleanly without losing unsaved settings.
4. **Action / Undo Toast Feedback**: Reversible changes display a live `role="status"` toast with an interactive `Undo` button restoring prior state.
5. **Hard Constraints**: Zero dead controls, dark-mode WCAG AA contrast, full keyboard operability, zero overflow across `360–1440px`, and `prefers-reduced-motion` static fallback.
