# Static page UI and UX review — 10 November 2026

Scope: title/content note, settings, credits, introductory cards, pause, aftercare/help, loading/failure and preview completion. Reviewed current source and DOM behaviour; this is not a WCAG conformance certification.

## Fixed

| Finding | Result |
| --- | --- |
| Information screens were layered over an active scene and old controls could survive navigation | Opaque, independently scrollable page shells; hidden backgrounds are inert; exiting disposes scene, input handlers, notices, timers, visual effects and development controls. Pause and Settings deliberately retain the safety HUD. |
| Focus could remain behind a screen; Escape from Settings could also resume play | Headings receive focus on entry; controls have visible focus; keyboard navigation stays in the current page; closing restores focus; Settings returns to Pause before play resumes. Game key handling leaves page navigation alone. |
| The app could fail before displaying any information when WebGL was unavailable | Graphics start only when entering the forest. A failed start offers Retry and Find support. Loading and every introductory card offer a clear exit. |
| Long panels, transparent controls and aftercare colours made reading harder | Full-page scrolling, wrapping controls and long text, opaque backgrounds, safe-area padding, 44px primary control targets, explicit light/dark palettes and forced-colour focus styling. |
| Settings values were hard to interpret; samples could unmute the paused forest | Current values are shown and announced with units; samples use a separate native audio source, respect the intensity ceiling, and stop when leaving Settings. Mono and reduced-effects descriptions now match their behaviour. |
| Breathing had no stop control and its interval could survive navigation | Optional one-minute guide has Stop, focused controls, quiet status changes, reduced-motion support and timer cleanup. |
| Aftercare implied universal safety, a prescribed support combination or animals the visitor might never have seen | Plain, conditional copy recognises individual experiences; help-only visits omit the journey explanation; supporting someone means listening, asking and offering practical help. No diagnostic or treatment claims. |
| Help required entering the experience and some contacts were outdated | Not today opens country help directly. Explicit country choices persist; youth support appears first when requested. Telephone links, official service links and verification dates are included. NHS 111 is qualified as England; Shout replaces an unverified YoungMinds textline reference; Ireland's Text About It SMS follows its current homepage. |
| Copyright ownership and asset information were incomplete on screen | Every static page includes © 2026 Andrzej Marczewski; credits retain Andrzej and Olivia's creative credit, distinguish third-party rights and include the full asset log. Repository ownership is recorded in COPYRIGHT.md. |

The tone remains calm, direct and non-competitive. Copy uses “the experience”, makes leaving ordinary, and avoids promises that a short illustration can represent everyone's mental health.

## Verification

- Vitest covers page entry, support access, remembered country, youth ordering, introduction exits, breathing cancellation, credits return/focus, Settings → Pause → Resume, removal of stale game controls, input disposal, orientation rechecking and WebGL failure.
- axe-core runs against six pages in happy-dom with no structural violations. Colour contrast is disabled in axe because that environment has no browser layout/canvas engine.
- WCAG relative-luminance calculations for the specified main colours: dark normal text 15.17:1, dark secondary text 7.31:1, dark links 10.98:1; aftercare normal text at both gradient endpoints at least 9.57:1, secondary text at least 5.48:1 and links at least 6.78:1. These calculations do not establish contrast for every rendered or interactive state.
- Type checking and production build are required alongside the complete test suite. Vite's existing large-chunk warning remains a performance consideration.

Final automated result: 43 test files / 292 tests pass; TypeScript and the production build pass. No whitespace errors in `git diff --check`.

## Remaining checks

The in-app browser was unavailable in this session. Responsive appearance, clipping at 320px/400% zoom, touch behaviour, focus scrolling, VoiceOver/NVDA announcements and real audio samples have **not** been verified in a live browser. Test these before release. An accessible text alternative to the interactive forest is outside this page review.

The asset log still flags unresolved provenance/licences for woodland recordings and the butterfly, the exact licence version for Good Times, generated-audio terms, and the flower asset's restrictions on redistribution. Displaying credits does not clear these checks. Clinical and lived-experience review also remains pending; UI copy review does not replace it.

## Official information consulted

Contact details were checked against these service pages on 10 November 2026. This verifies published information, not live service availability.

- UK: [NHS urgent mental health support](https://www.nhs.uk/nhs-services/mental-health-services/where-to-get-urgent-help-for-mental-health/), [Samaritans](https://www.samaritans.org/how-we-can-help/contact-samaritan/talk-us-phone/), [Shout](https://giveusashout.org/get-help/), [Childline](https://www.childline.org.uk/get-support/contacting-childline/).
- Ireland: [Samaritans](https://www.samaritans.org/ireland/how-we-can-help/contact-samaritan/), [Text About It](https://www.textaboutit.ie/), [Pieta](https://www.pieta.ie/how-we-can-help/helpline/), [Childline](https://www.childline.ie/).
- US and Canada: [988 Lifeline](https://988lifeline.org/), [SAMHSA 988 FAQs](https://www.samhsa.gov/mental-health/988/faqs), [Canada 988](https://988.ca/), [Kids Help Phone text](https://kidshelpphone.ca/need-help-now-text-us/) and [phone](https://kidshelpphone.ca/call).
- Australia: [Lifeline phone](https://www.lifeline.org.au/131114), [urgent help](https://www.lifeline.org.au/get-help), [Kids Helpline](https://www.kidshelpline.com.au/get-help/phone-counselling).
- New Zealand: [1737](https://www.1737.org.nz/), [Youthline](https://youthline.co.nz/get-help/), [Veterans' Affairs urgent help](https://www.veteransaffairs.mil.nz/contact-us/need-urgent-help-now/).
- Supporting someone: [Cambridge University Hospitals](https://www.cuh.nhs.uk/patient-information/supporting-a-friend-with-their-mental-health/), [Manchester CAMHS](https://mft.nhs.uk/camhs/supporting-a-friend/).
- Copyright notice format: [UK government copyright guidance](https://www.gov.uk/copyright). The notice records the project's stated ownership; it is not a third-party rights clearance.
