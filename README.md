# CineFile

`app/CineFile.html` is the whole of CineFile. Everything else here puts it into an app.

**A new version:** replace `app/CineFile.html` (its `APP_V` number has to be higher). GitHub then builds the Windows installer, checks or sends the iPhone and iPad app, and publishes the update. Every installed CineFile shows "Update available".

- `windows/` the Windows app. The installer is under Releases, as `CineFile-Setup.exe`.
  The Mac app is built from the same folder, as `CineFile-Mac.zip`. With the repository variable `MAC_SIGNED` set to `yes` there's also a signed and notarized `CineFile-Mac.dmg`, which needs the secrets `MAC_CERT` (a Developer ID certificate as base64 .p12) and `MAC_CERT_PASSWORD`, along with the `APPLE_` ones below.
- `ios/` the iPhone and iPad app. It goes to TestFlight when these repository secrets exist: `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_ISSUER_ID`, `APPLE_KEY` (the text of the .p8 file). Without them it's only checked.
- Google Calendar sync in the Windows and Mac apps needs the secrets `GOOGLE_ID` and `GOOGLE_SECRET` (a Google Cloud OAuth client of the type Desktop app). Without them that part stays hidden.
- `web/` the installable web version, published with GitHub Pages (Settings, Pages, Source: GitHub Actions).
- `scripts/stamp.mjs` writes the address of new versions into CineFile.html.

No projects or accounts are stored here. They stay on each person's device.
