# Variant acknowledgement line: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a player picks a CGD variant, the arc picker shows one line saying the game's settings have been adjusted for it.

**Architecture:** The variant picker, the variant carried through every screen request, and the per-variant parameter (`PARAMS.residualByVariant`) already exist. This step adds one constant of copy in the pure model (`arcModel.ts`) and renders it as a paragraph on the arc picker (`menuScreens.ts`, the `"arcs"` case). `MenuModel` already supports `paragraphs` above `items`.

**Tech Stack:** TypeScript, Vite, Vitest, plain DOM. Run everything through `mise`.

**Spec:** `docs/specs/replayability-design.md`, section 6.1 and section 10 step 1. This is plan 1 of several; the rest of the spec is not planned yet (see "Not in this plan").

**Branch:** work on a feature branch, `feat/variant-line`, cut from `main`. No worktree.

## Global Constraints

- The line is exactly: `Game settings have been adjusted for this variant.` (spec 6.1, chosen by Tracy).
- It never says what changed and never compares variants (spec 6.1).
- The same line shows for every variant; there is no per-variant copy (spec 6.1).
- Player-facing text says "disease", not "character" (`CLAUDE.md`, UI rules).
- No screen is monochrome: the arc picker already sets `scene: { wordmark: false }`; keep it.
- The variant is never added to a shared URL or seed (spec section 7). This plan does not touch the existing `?variant=` debug parameter.
- Conventional commits. Format only the files you edit (`mise exec -- npx prettier --write <files>`), not the whole tree.

## Review Focus

- Every variant in `VARIANTS` shows the same, comparison-free line (a later third variant must not need new copy). Pinned in Task 1 by a test over `VARIANTS`.
- The line never uses "character" or a word that ranks variants ("harder", "easier", "milder", "worse"). Pinned in Task 1.
- On a 375px-wide portrait phone, the extra paragraph does not push the arc buttons off the first screen or force horizontal scroll. Checked by eye in Task 1, step 6.
- The title screen is unchanged: the line shows only after a variant is picked. Checked by eye in Task 1, step 6.

---

### Task 1: Show the line on the arc picker

**Files:**
- Modify: `src/app/arcModel.ts` (next to `VARIANT_HEADING`, line 19)
- Modify: `src/app/menuScreens.ts` (the `case "arcs":` block, around line 87)
- Test: `src/app/arcModel.test.ts` (the `describe("variants")` block)
- Modify: `CHANGELOG.md` (under `## [Unreleased]`)

**Interfaces:**
- Consumes: `VARIANTS: readonly VariantDef[]` from `src/app/arcs.ts`; `MenuModel.paragraphs?: readonly string[]` from `src/ui/menu.ts`.
- Produces: `export const VARIANT_ACK: string` in `src/app/arcModel.ts`.

- [ ] **Step 1: Create the branch**

Run: `git switch -c feat/variant-line`
Expected: `Switched to a new branch 'feat/variant-line'`

- [ ] **Step 2: Write the failing test**

In `src/app/arcModel.test.ts`, import `VARIANT_ACK` from `./arcModel` and add to `describe("variants")`:

```ts
it("acknowledges the tailoring with one line, the same for every variant", () => {
  expect(VARIANT_ACK).toBe("Game settings have been adjusted for this variant.");
  for (const v of VARIANTS) {
    expect(VARIANT_ACK).not.toContain(v.label);
  }
  expect(VARIANT_ACK).not.toMatch(/character|harder|easier|milder|worse|more|less/i);
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `mise exec -- npx vitest run src/app/arcModel.test.ts`
Expected: FAIL, `VARIANT_ACK` is not exported (or is `undefined`).

- [ ] **Step 4: Add `VARIANT_ACK` to `src/app/arcModel.ts`**

`export const VARIANT_ACK = "Game settings have been adjusted for this variant.";` beside `VARIANT_HEADING`, with a one-line comment that it is deliberately free of variant names and comparisons (spec 6.1).

- [ ] **Step 5: Render it in `src/app/menuScreens.ts`**

In the `case "arcs":` model, add `paragraphs: [VARIANT_ACK]` (import it from `./arcModel`). Leave `title`, `heading`, `scene`, `items` and `buttons` as they are.

- [ ] **Step 6: Verify by eye**

Start the dev server (`pitchfork start web`, then http://localhost:5199/). Check:
1. Title screen: no new line.
2. Pick "CGD, X-linked": the line shows above "Choose an arc". Back, then pick "CGD, autosomal recessive": the same line shows.
3. Resize to 375px wide, portrait: the arc buttons are on the first screen and nothing scrolls sideways.
4. `?variant=ar` in the URL still opens the picker with the line.

- [ ] **Step 7: Add a changelog entry**

Under `## [Unreleased]` in `CHANGELOG.md`, add an `### Added` item: the arc picker now says the game's settings have been adjusted for the chosen variant.

- [ ] **Step 8: Run the full check**

Run: `mise run check`
Expected: typecheck, lint, format:check, test and build all pass. If `format:check` fails on a file you edited, run Prettier on that file only.

- [ ] **Step 9: Commit**

```bash
git add src/app/arcModel.ts src/app/menuScreens.ts src/app/arcModel.test.ts CHANGELOG.md
git commit -m "feat(ui): say the game is adjusted for the chosen variant"
```

---

## Not in this plan

- **Remembering the chosen variant in localStorage** (spec 6.1). It needs a reader, and nothing reads it yet: the title screen is the first screen, and a held run already keeps its variant. It becomes useful with the shared seed, which applies the receiving player's profile. Plan it there.
- **Turning `VariantDef` plus `residualByVariant` into a general profile object.** Today a variant changes one number, so a profile type would be speculative. Do it when a second parameter needs overriding (open question 9.8).
- **Releasing.** Bumping the version and pushing a tag ships to production (see `CLAUDE.md`, Releasing). Do that only on Tracy's say-so.
- **Spec steps 0 and 2 to 6.** Step 0 is the patient session and is not a build. Skirmish objectives and the harder mode (step 2) are not designed. The event deck (step 3) has a design in `week-phase-design.md` Option B but its event list needs deciding. The draw (step 4) depends on the events and a larger pool. Each gets its own plan once its inputs exist.
