export function gestureContract(kind) {
  const contracts = {
    hover: { pointerRequired: false, keyboardEquivalent: "focus-visible", touchFallback: "active-tap" },
    drag: { pointerRequired: false, keyboardEquivalent: "arrow-keys-or-buttons", touchFallback: "touch-pan-y" },
    press: { pointerRequired: false, keyboardEquivalent: "Enter-or-Space", touchFallback: "tap" },
  };
  return contracts[kind] || contracts.press;
}
