# Tactile Physical Keycap Buttons (`iter-001`)

- **Domain**: Hardware launch (`Kestrel K-04`)
- **Mechanics**: Layered top specular highlight, lower anodized lip shadow, tally indicator dot, and physical `translateY(2px)` detent press without shifting adjacent button widths.

```css
.keycap {
  min-height: 44px; padding: .65rem 1.15rem; border-radius: 5px;
  border: 1px solid #101211;
  background: linear-gradient(180deg, #FBF9F5 0%, #E7E3DA 100%);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.95), inset 0 -2px 0 rgba(0,0,0,.16), 0 3px 0 #9D988E;
}
.keycap[aria-pressed="true"] {
  background: linear-gradient(180deg, #2D312E 0%, #1B1E1C 100%);
  color: #FFFDF8; border-color: #C84323; transform: translateY(2px);
}
```
