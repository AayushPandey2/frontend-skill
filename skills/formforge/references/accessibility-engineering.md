# Accessibility Engineering (WCAG 2.2 AA)

**Load when**: Implementing interactive controls, dialogs, forms, keyboard navigation, contrast fixes, or dynamic status updates.

## 1. Accessible Names & Keyboard Interaction

- Provide programmatic accessible names for every control (icon buttons, inputs, search, toggles, interactive images)—never rely on `placeholder` alone.
- Use logical Tab order and visible focus that is not entirely obscured. Apply component-specific APG keys: buttons use Enter/Space, links Enter; tabs/listboxes/menus use their own arrow-key and selection patterns; comboboxes preserve text editing. Tooltips do not take focus; dismissal and focus restoration depend on the pattern.

## 2. Dialogs, Forms, Contrast & Dynamic Content

- **Dialogs/overlays**: Prefer native `<dialog>` or existing accessible primitives. Modal dialogs require a name, deliberate initial focus, containment, inert background, dismissal and appropriate focus restoration. Nonmodal dialogs/popovers allow access outside; classify drawers by actual modality. Do not trap focus in ordinary tabs, menus, listboxes, comboboxes or tooltips.
- **Forms & contrast**: Associate visible `<label>`, link errors via `aria-describedby` and `aria-invalid`, and pair color with text/icons. Meet WCAG 2.2 AA (`4.5:1` normal text, `3:1` large text (18pt, or 14pt bold) and required non-text UI/state indicators against adjacent colors; exceptions include inactive controls and unmodified user-agent appearance). Never claim compliance from automated checks alone.
- **Dynamic content**: Use `aria-live="polite"`/`role="status"` or `role="alert"` sparingly for meaningful updates; support `200%` text scaling, reflow, and reduced-motion alternatives that preserve state feedback and functionality. Reflow ordinary content at 320 CSS px; permit necessary two-dimensional content exceptions.

- **Pointer targets**: WCAG 2.2 AA SC 2.5.8 uses 24×24 CSS px, with spacing, equivalent-control, inline, user-agent and essential exceptions. 44×44 is an enhanced target and useful ergonomic preference, not the universal AA floor.
