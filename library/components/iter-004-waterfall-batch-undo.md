# Multi-Currency Waterfall + Batch Settlement Undo (`iter-004`)

- **Mechanics**: Live SVG exposure waterfall with dedicated right-gutter threshold pill (`Cap`), backed bar value pills (preventing threshold line collision), threshold range slider, and selective batch settlement with targeted `lastChangedIds` Undo.

```js
settleBtn.addEventListener('click', () => {
  lastChangedIds = batches.filter((b) => b.selected && b.status === 'Pending').map((b) => b.id);
  batches.forEach((b) => { if (lastChangedIds.includes(b.id)) { b.status = 'Settled'; b.selected = false; } });
  render(); undoBtn.focus();
});
```
