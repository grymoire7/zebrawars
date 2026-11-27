# zebrawars — Overview

> **Navigation aid.** This article shows WHERE things live (routes, models, files). Read actual source files before implementing new features or making changes.

**zebrawars** is a typescript project built with raw-http.

## Scale

64 library files · 1 middleware layers

**Libraries:** 64 files — see [libraries.md](./libraries.md)

## High-Impact Files

Changes to these files have the widest blast radius across the codebase:

- `src/sim/params.ts` — imported by **58** files
- `src/sim/types.ts` — imported by **53** files
- `src/sim/pathogens.ts` — imported by **24** files
- `src/sim/scenarios.ts` — imported by **20** files
- `src/sim/battle/setup.ts` — imported by **20** files
- `src/sim/battle/intents.ts` — imported by **18** files

---
_Back to [index.md](./index.md) · Generated 2026-11-27_