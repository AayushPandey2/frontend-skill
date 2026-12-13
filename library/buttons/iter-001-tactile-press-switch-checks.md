# `iter-001` — 3D Tactile Press Button + Spring `role="switch"` + SVG-Stroke Checkbox

Uiverse-inspired 3D push-depth button (`8px` inner radius nested inside `14px` outer card) paired with an accessible `role="switch"` spring toggle and stroke-dashoffset animated aero checkboxes.

```css
.tactile-btn {
  border-radius: 8px;
  background: linear-gradient(180deg, #EE633B 0%, #E8542A 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.36), 0 4px 0 #7E260D;
}
.tactile-btn:active {
  transform: translateY(3px);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25), 0 1px 0 #7E260D;
}
```
