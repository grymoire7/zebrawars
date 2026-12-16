# zebrawars — Overview

> **Navigation aid.** This article shows WHERE things live (routes, models, files). Read actual source files before implementing new features or making changes.

**zebrawars** is a typescript project built with raw-http.

## Scale

80 library files · 3 middleware layers · 1 environment variables

**Libraries:** 80 files — see [libraries.md](./libraries.md)

## High-Impact Files

Changes to these files have the widest blast radius across the codebase:

- `src/sim/params.ts` — imported by **81** files
- `src/sim/types.ts` — imported by **72** files
- `src/sim/germs.ts` — imported by **31** files
- `src/sim/scenarios.ts` — imported by **30** files
- `src/sim/battle/setup.ts` — imported by **29** files
- `src/sim/rng.ts` — imported by **28** files

## Required Environment Variables

- `CI` — `playwright.config.ts`

---
_Back to [index.md](./index.md) · Generated 2026-12-16_