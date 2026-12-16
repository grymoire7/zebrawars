# zebrawars — Overview

> **Navigation aid.** This article shows WHERE things live (routes, models, files). Read actual source files before implementing new features or making changes.

**zebrawars** is a typescript project built with raw-http.

## Scale

79 library files · 3 middleware layers · 1 environment variables

**Libraries:** 79 files — see [libraries.md](./libraries.md)

## High-Impact Files

Changes to these files have the widest blast radius across the codebase:

- `src/sim/params.ts` — imported by **79** files
- `src/sim/types.ts` — imported by **70** files
- `src/sim/germs.ts` — imported by **31** files
- `src/sim/scenarios.ts` — imported by **29** files
- `src/sim/battle/setup.ts` — imported by **29** files
- `src/sim/rng.ts` — imported by **27** files

## Required Environment Variables

- `CI` — `playwright.config.ts`

---
_Back to [index.md](./index.md) · Generated 2026-12-16_