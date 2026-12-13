# `iter-006` — Glaze Vessel Inspector + Live Editable Crate Tray

Interactive stoneware catalog inspector with form-matched SVG `<clipPath>` vessel geometry (Chawan bowl, handled/spouted Pitcher, lidded Tea Caddy), mineral ash gradients, throwing ribs, and a live editable shipping crate drawer with quantity steppers and `Undo` restoration.

Note: Always pair `[hidden] { display: none !important; }` with flex/grid drawers or toast banners so CSS display classes never override the native `hidden` attribute.

```css
[hidden] { display: none !important; }
```

```html
<div class="undo-bar" id="undo-bar" hidden>
  <span id="undo-text">Removed item from crate.</span>
  <button type="button" class="undo-btn" id="undo-btn">Undo</button>
</div>
```
