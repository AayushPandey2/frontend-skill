# Resilient Error-State & Recovery Pattern

Contextual inline, section, and full-surface error-state component with clear cause diagnosis, non-destructive retry action, and preserved user input.

## Problem Solved
Turns failed network calls, validation rejections, or broken data widgets into recoverable states without dead ends or lost user work.

## When Appropriate
- API fetch failures, form submission errors, permission denials, or broken chart/table panels across any web app.
- Replacing raw technical stack traces or blank white panels with actionable recovery guidance.

## When Inappropriate
- Transient informational confirmations where a non-blocking toast or subtle inline status badge suffices.
- Empty first-run states where no failure occurred (use an empty-state onboarding pattern instead).

## Surface Registers
`operational`, `product-led`, `editorial`, `documentation`

## Adaptation Guidance
- State what failed in plain language, what was preserved (e.g., draft input), and provide one primary recovery action (Retry, Reload Section, or Edit Input).
- Scope the error boundary to the failing widget or section rather than crashing the entire page shell.
- Bind semantic danger/error surface and text tokens to the Brand Spine while maintaining >= 4.5:1 WCAG AA contrast.
