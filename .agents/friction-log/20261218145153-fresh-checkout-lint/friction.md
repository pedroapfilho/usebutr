---
title: 'Fresh checkout lint needs the TanStack route tree'
severity: 'minor'
issue: 'pedroapfilho/usebutr#274'
---

### Expected Behavior

Running pnpm lint after building the workspace packages checks the repository.

### Current Behavior

Oxlint reports TS2307 in the TanStack demo router and TS2345 in its index route because routeTree.gen.ts is missing.

### Possible Solution

Generate the route tree before linting or document the prerequisite next to pnpm lint.

### Minimal Reproducible Example

In a fresh worktree run pnpm install --frozen-lockfile, pnpm build:packages, then pnpm lint. Run pnpm --filter demo-tanstack-start exec tsr generate and repeat pnpm lint.

### Context

I hit this while checking wallet lifecycle changes.
