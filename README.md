# Postcraft

Postcraft is a browser-based studio for composing and exporting polished X-style post artwork. Edit the author, post text, media, post type, engagement counts, metadata, typography, colors, and layout while the preview updates live.

## Features

- Standard posts, replies, quote posts, threads, and poll results
- Profile photo and multi-image uploads with replace, remove, reorder, crop position, fit, and zoom controls
- Editable engagement counts and visibility, dates, times, locations, and source labels
- Website light/dark themes that follow the system preference on first visit and persist independently from post artwork
- X light/dark looks, saved visual templates, and detailed color, type, spacing, border, and canvas controls
- Browser-local project and template storage with autosave, undo/redo, JSON import/export, and project duplication
- PNG, JPG, and WebP image downloads with quality, scale, aspect-ratio, and custom dimension settings
- Image clipboard copy where the browser supports it
- Responsive editor and preview layouts

No account, API key, paid service, or external database is required. Project data and uploaded images stay in browser storage unless you export them.

## Requirements

- Node.js 20.9 or newer
- npm

## Install and run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Checks and production build

```bash
npm run typecheck
npm run lint
npm run build
npm run start
```

The production server runs on port 3000 by default.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/⌘ + Z` | Undo (native text-field undo is preserved) |
| `Ctrl/⌘ + Shift + Z` | Redo |
| `Ctrl/⌘ + S` | Save the current project |
| `Ctrl/⌘ + E` | Open image export |

## Deploy to Vercel

1. Push the project to a GitHub repository.
2. Import that repository into Vercel.
3. Keep the detected Next.js framework and default build settings.
4. Deploy. No environment variables are needed.

The app has no server-side data dependency. Each browser keeps its own projects and templates in IndexedDB, with a small localStorage fallback when IndexedDB is unavailable.
