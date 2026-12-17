# Accessibility audit: 200% and 400% browser zoom (Issue #5)

Checked 2026-12-17. Scope: navigation, mission cards, search/filter controls,
buttons, and text reflow of the home page.

## How it was tested

Genuine browser zoom was tested separately from viewport resizing. In headed
Microsoft Edge the zoom accelerator (Ctrl+=) does not respond to synthetic
keyboard events from automation, so zoom was driven with OS-level keystrokes
and verified by `devicePixelRatio` and `innerWidth` after every step.

| Level | devicePixelRatio | CSS viewport width |
| --- | --- | --- |
| 100% (baseline) | 1.25 (125% Windows scaling) | 1528px |
| 200% | 2.5 | 764px |
| 400% | 5.0 | 382px |

Browser: Microsoft Edge 159 (`Edg/159.0.4402.55`) on Windows.
Narrow-viewport probes (280–1280 CSS px) in Chromium were used additionally to
find exact breakpoints; they do not replace the zoom checks above.

## Defects reproduced

No horizontal scrolling, clipping, or overlap was found at any zoom level or
probe width. Navigation wraps, mission cards reflow 3 → 2 → 1 columns, and the
contribution paths, organizations, records, and footer stack correctly.

One defect class was reproduced: selected filter values were truncated.

1. **200% zoom (764 CSS px):** the filter grid kept its desktop six-column
   layout until 650px, so at 200% zoom on a 1600px-wide window four selects
   showed cut-off values: Location "Anywher…", Mission language "Any lang…",
   Availability "Online o…", Time to give "Any amc…". The same truncation
   occurred at every CSS width up to about 1100px (verified at 1024px and
   1100px); at 1150px the longest default value ("Online or in person")
   fits again.
2. **400% zoom:** at 382 CSS px the default values fit, but selecting
   Verification "Reviewed / project tasks" truncated. At 320 CSS px (400% on
   a 1280px-wide window) the Availability default also truncated
   ("Online or in p…"), as did the Verification value below about 430px.

## Fix

CSS only (`site/styles.css`), following the existing breakpoint pattern:

- At or below 1150px the filter grid uses three columns (search spans two,
  Verification keeps its wider span, Clear filters moves to the third
  column), so every option fits at 200% zoom widths.
- At or below 480px the filter grid uses one column, so every option fits at
  400% zoom widths (320px included). The margin above the measured 430px
  threshold covers other platforms' font metrics.

Desktop layout above 1150px is unchanged. No HTML, JavaScript, copy, or
keyboard behaviour changed.

## Verification after the fix

- Genuine Edge zoom retested: at 200% all six selects show their full values
  (221px wide; Verification 457px); at 400% all six fit full width (342px),
  including "Reviewed / project tasks".
- `npm test`: 29 passed. `npm run build`: passed.
  `npm run test:browser`: 70 passed, including the existing axe WCAG scan.
- Regression tests: the existing 320px reflow test was extended with
  navigation-in-viewport and select-text-fit assertions, and a new 800px
  (200% zoom on a 1600px window) plus 640px (200% on 1280px) test was added.
  All four new/extended cases fail on the pre-fix CSS and pass after it.
  Viewport tests are regression coverage only and do not replace the genuine
  zoom verification above.
