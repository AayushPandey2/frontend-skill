# `iter-006` — Tactile Ceramic Pill & Morphing Add-to-Crate CTA

Rounded ceramic pill controls combining top specular inner highlight and crisp lower key-drop shadow (`0 3px 0 var(--soot)`), morphing cleanly from terracotta terracotta-clay to celadon confirmation (`ADDED ✓ · $96`).

```css
.crate-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 46px;
  border-radius: 999px;
  border: 1px solid var(--iron-deep);
  background: linear-gradient(180deg, #AA4829 0%, var(--iron) 100%);
  color: #FFFFFF;
  box-shadow: inset 0 1px 0 rgba(255, 242, 232, .32), 0 3px 0 var(--soot);
}
.crate-btn.added {
  background: var(--celadon);
  border-color: #1F3C32;
}
```
