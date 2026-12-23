# zebrawars — Overview

> **Navigation aid.** This article shows WHERE things live (routes, models, files). Read actual source files before implementing new features or making changes.

**zebrawars** is a typescript project built with raw-http.

## Scale

87 library files · 3 middleware layers · 1 environment variables

**Libraries:** 87 files — see [libraries.md](./libraries.md)

## High-Impact Files

Changes to these files have the widest blast radius across the codebase:

- `src/sim/params.ts` — imported by **96** files
- `src/sim/types.ts` — imported by **77** files
- `src/sim/battle/setup.ts` — imported by **35** files
- `src/sim/germs.ts` — imported by **32** files
- `src/sim/rng.ts` — imported by **31** files
- `src/sim/battle/testSupport.ts` — imported by **30** files

## Required Environment Variables

- `CI` — `playwright.config.ts`

---
_Back to [index.md](./index.md) · Generated 2026-12-23_