# Benchmark Task 01 — Multi-Step SaaS Onboarding & Signup

- **ID**: `01-saas-onboarding`
- **Role**: Primary Session 1 development & verification brief
- **Domain**: Developer infrastructure / SaaS onboarding (`Arcweld Cloud`)
- **Theme / Density**: Light technical precision (`balanced`)

## Requirements
Build a 3-step SaaS onboarding & signup flow for **Arcweld Cloud**:
1. **Step 1 — Account Credentials**: Floating/inline work email + strong password input with live client validation (blocks invalid advance with explicit accessible error summary and field `aria-invalid`).
2. **Step 2 — Workspace & Security Invite**: Workspace slug input + formatted 6-digit invite/OTP code (`XXX-XXX`) + optional deployment region. `Back` returns to Step 1 without losing entered email/password values.
3. **Step 3 — Review & Launch**: Displays entered summary, primary tactile submit button with loading/busy state preventing duplicate submission, simulated **first-submit transient timeout error** with accessible error banner + **Retry** button, and **second-submit success** with a dismissible `role="status"` live toast.
4. **Hard Constraints**: WCAG 2.1 AA contrast, zero horizontal overflow across `360px`, `768px`, `1280px`, `1440px`, visible keyboard `:focus-visible`, `prefers-reduced-motion: reduce` support, and `>= 44px` comfortable touch targets.
