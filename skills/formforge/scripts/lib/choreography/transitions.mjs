export function buildTransitionSpec(personality) {
  const useViewTransition = personality !== "restrained-instant";
  return {
    nativeViewTransitions: useViewTransition,
    featureDetectCss: "@supports (view-transition-name: none)",
    reducedMotionOverride: "@media (prefers-reduced-motion: reduce) { ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; } }",
    waapiFallback: "element.animate(keyframes, { duration, easing })",
  };
}
