# Life Quest — local development project

This is the desktop-first Life Quest RPG, with the same XP, rewards, care routines, charts, past-day logging, PNG snapshots and JSON backup format as the standalone HTML version. There is no framework, database, cloud service or npm dependency. Node.js 18 or newer is needed for the two development commands.

## Start on your desktop

1. Extract the ZIP into a permanent folder, for example `Documents/Life_Quest_Project`.
2. Open that folder in VS Code (File > Open Folder).
3. Open the integrated terminal (Terminal > New Terminal) and run:

   ```sh
   node scripts/dev.mjs
   ```

4. Open **http://127.0.0.1:5173** in your regular browser. Save code edits and refresh the browser to see them. Press Ctrl+C in the terminal to stop the server. You can also use Terminal > Run Task > Life Quest: Start localhost.

On Windows, you can also double-click **Start Life Quest.bat** to start the local server, and **Build Standalone HTML.bat** to generate the portable file. Both require Node.js to be installed.

Both Life Quest tasks in VS Code run Node directly. If PowerShell blocks `npm.ps1`, you can also use `npm.cmd run dev` without changing your execution policy.

You don't need `npm install`. The server only listens on your own computer. Keep using the same URL, browser profile, and port to retain the same localStorage data.

## Which file to edit

- `public/index.html`: page structure, headings, sections and navigation.
- `public/css/styles.css`: colors, typography, spacing, responsive desktop/mobile layout.
- `public/js/state.js`: shared utility functions, default activities and reward settings, character attributes, care item definitions, data schema, migration and validation.
- `public/js/game.js`: state loading and saving, XP, levels, decay, streaks, game-day reset, care scoring, walking, entertainment and exercise progression.
- `public/js/past-logs.js`: backdated activity, walking and care logging.
- `public/js/snapshot.js`: shareable progress PNG and copyable log.
- `public/js/ui.js`: rendering, radar charts, activity and reward dialogs, settings and controls.
- `public/js/events.js`: event handlers, timer, backup/import, initialization.

The JavaScript files are classic scripts loaded in order at the bottom of the HTML. They share the existing game state, so no imports or framework build system are required. Keep the script order, and define new shared constants before they are used. Existing code is kept largely unchanged to preserve the game behavior. You can use VS Code’s Format Document command (Shift+Alt+F on Windows) to reformat the HTML or JavaScript while editing. The rules are still in more than one file (defaults in state.js and calculations in game.js). To experiment with gameplay, make a JSON backup first.

## Generate one portable HTML file

In the same terminal, run:

```sh
node scripts/build.mjs
```

This bundles the HTML, CSS and JavaScript into **dist/Life_Quest.html**. It works as an offline file and can be copied anywhere, including to your phone. The generated file is included initially, but rebuild after changing source files. Do not edit the file in dist; your next build overwrites it. This is bundling, not lossy minification.

## Move your existing progress to localhost

The HTML file and a localhost page have different browser storage origins. They do not automatically share saved progress.

1. In your old standalone version, choose Settings > Export backup.
2. On the localhost page, choose Settings > Import backup and select that JSON.
3. Verify your level, logs and eggs before deleting or replacing anything.

You only need to import once when moving to localhost, not after each code edit. When using the portable HTML on another device, use the same export/import workflow. A build contains the game code, not your private logged progress. The snapshot PNG is a visual log, not a restorable backup.

## Tests

Run `node tests/smoke.mjs` to verify the browser script order, existing data format, historical logging, XP, and build compatibility. The tests use a simulated DOM and do not alter your real browser storage.
