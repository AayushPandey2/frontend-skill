# Cmd+K Command Palette + Syscall Diff Inspector (`iter-003`)

- **Mechanics**: Native `<dialog>` modal (`showModal()`) with direct `role="option"` children inside `role="listbox"`, live search filtering, `ArrowUp`/`ArrowDown`/`Enter` execution, `Escape` focus restoration, paired with a synchronized filterable diff table and stack pane.

```js
window.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (dialog.open) closePalette(); else openPalette(document.activeElement);
  }
});
```
