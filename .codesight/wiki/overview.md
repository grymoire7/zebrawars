# zebrawars — Overview

> **Navigation aid.** This article shows WHERE things live (routes, models, files). Read actual source files before implementing new features or making changes.

**zebrawars** is a typescript project built with raw-http.

## Scale

93 library files · 3 middleware layers · 1 environment variables

**Libraries:** 93 files — see [libraries.md](./libraries.md)

## High-Impact Files

Changes to these files have the widest blast radius across the codebase:

- `src/sim/params.ts` — imported by **102** files
- `src/sim/types.ts` — imported by **84** files
- `src/sim/germs.ts` — imported by **40** files
- `src/sim/battle/setup.ts` — imported by **37** files
- `src/sim/battle/testSupport.ts` — imported by **34** files
- `src/sim/battle/resolve.ts` — imported by **32** files

## Required Environment Variables

- `CI` — `playwright.config.ts`

---
_Back to [index.md](./index.md) · Generated 2027-01-01_