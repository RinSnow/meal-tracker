# Intake Tracker

A local-first calorie and macro tracker for daily meal logging.

## What It Does

- Detects today automatically.
- Lets you go back to any date.
- Tracks daily weight.
- Accepts pasted meal JSON.
- Accepts one meal, an array of meals, a `{ "meals": [] }` wrapper, or comma-separated meal objects.
- Stores meals by day.
- Sums all numeric macro fields dynamically.
- Saves meals as reusable templates.
- Persists data in Electron app data as `intake-data.json`.

## Run As Electron

```bash
pnpm install
pnpm electron:dev
```

The Electron app stores data in the app data folder as `intake-data.json`.

## Renderer-Only Dev

```bash
pnpm install
pnpm dev
```

The renderer still falls back to browser local storage when opened with plain Vite.

## Package For Windows

```bash
pnpm pack
```

This writes to one stable local folder:

```text
%LOCALAPPDATA%\IntakeTrackerBuild\win-unpacked\Intake Tracker.exe
```

Close `Intake Tracker.exe` before packaging. Windows locks the running app's `app.asar`, so the same build folder can only be overwritten after the app is closed.
