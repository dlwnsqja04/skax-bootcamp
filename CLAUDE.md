# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

A bootcamp workspace of standalone, single-file HTML pages. There is no build step, package manager, linter or test runner. It is a git repo (branch `master`) with no remote. Each `.html` file holds its own CSS and JS inline and loads only Google Fonts (and Tailwind via CDN in `about-me.html`).

- `scientific-calculator.html`: the scientific calculator with a live graph. This is the main project.
- `calculator.html`: an earlier basic four-function calculator. Leave it as it is.
- `about-me.html`: a portfolio page built with Tailwind CDN. `stitch_personal_portfolio_webpage.zip` holds the `code.html` it started from.

UI text, code comments and user-facing error messages are in Korean. Keep it that way.

## Running and checking

- Open in the browser: `open scientific-calculator.html`
- Screenshot without a browser window:
  `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --screenshot=<out.png> --window-size=1300,1000 --virtual-time-budget=3000 "file://$PWD/scientific-calculator.html"`
- Test the math engine in Node: the engine sits between the `// ===== ENGINE START =====` and `// ===== ENGINE END =====` markers and doesn't touch the DOM. Pull it out and add your checks:
  ```sh
  sed -n '/ENGINE START/,/ENGINE END/p' scientific-calculator.html > /tmp/eng.js
  echo "const c=makeCompiler(); console.log(c('2^3^2')({deg:true,ans:0}))" >> /tmp/eng.js && node /tmp/eng.js
  ```
  Keep those markers in place, and keep everything between them free of DOM code.

## scientific-calculator.html architecture

**Engine (`makeCompiler`)**: a recursive-descent parser. It compiles an expression string into a closure `run(ctx)`, with `ctx = { x, deg, ans }`. It never uses `eval`. The grammar, from lowest to highest precedence:
`expr (+ −)` → `term (× ÷, implicit multiplication)` → `unary (−)` → `power (^, right-assoc)` → `postfix (! % ² ³ ⁻¹)` → `primary`.
- `run` throws a Korean `Error` on NaN, infinite results or domain errors. `run.raw` returns the raw value without those checks and is used for plotting. `run.usesX` says whether the expression contains `x`.
- Unclosed `(` are closed automatically before parsing.
- Implicit multiplication triggers when the next character matches `PRIMARY_START`. If you add a new constant or function whose name starts with a new letter, add that letter to `PRIMARY_START` too.

**Internal notation**: expressions use the display Unicode characters, not ASCII: `−` (U+2212), `×`, `÷`, `π`, `√(`, `∛(`, `sin⁻¹(`, `E` for EXP, and lowercase `e` for Euler's number. `normalize()` turns typed ASCII (`-`, `*`, `/`, `sqrt`, `asin`, `pi`) into this notation for the graph inputs. Calculator keys insert the internal form directly.
- A new function needs entries in four places: `FUNCS` in the engine, `KEYS` (the keypad, including 2nd-function slots), `FN_TAIL` (so backspace deletes the whole token), and `normalize()` if it has an ASCII alias.

**Calculator state**: kept in variables: `expr`, `fresh` (a result is showing), `ans`, `deg`, `shift` (2nd mode), `err` and `note`. `show()` is the one place that draws the display. It also sets `previewFn`, which draws a dashed live preview curve when `expr` contains `x`, and then calls `requestDraw()`. Pressing `=` on an expression with `x` sends it to the graph through `addFunc` instead of calculating it.

**Graph**: a `<canvas>` with a `view = {cx, cy, s}` (s = pixels per unit), drawn through a `requestAnimationFrame`-batched `requestDraw()`.
- The graph always uses radians (`deg: false`), whatever the calculator mode is.
- Colors come from CSS variables that use `light-dark()`. `readColors()` turns them into real colors through a hidden probe element. Canvas code must use `C.*` and must not read the CSS variables directly.
- Each function has a fixed `slot` that maps to `--s1`…`--s5` (a colorblind-safe palette). Its color follows the slot, not its position in the list. There are at most 5 functions.

**Persistence**: `localStorage` keys `sci-hist` (calculation history, last 30) and `sci-funcs` (graph functions). `calculator.html` uses `calc-hist`.
