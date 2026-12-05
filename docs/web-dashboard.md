# Web Dashboard (`apps/web`)

Next.js 15 (App Router) + React 19 + TypeScript municipal web portal starter.

## Stack

- Next.js `^15.2`
- React `^19`
- TypeScript `^5.7`

## Commands

```bash
npm run dev     # dev server on :3000
npm run build   # production build
npm start       # serve production build
```

## Current state

The starter ships a single landing page (`app/page.tsx`) with global styles (`app/globals.css`) and a root layout (`app/layout.tsx`). It is a foundation for the municipal command centre — the eight demo modules are represented in the navigation concept but the dashboard views still need to be built out against the API.

## Notes

- No API client is wired up yet; the web app does not currently call `apps/api`.
- Brand direction: deep navy, gold, white and light grey.
