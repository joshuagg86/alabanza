# SELAH staging

Run the browser lab via a local HTTP server from staging (sync-lab.html). It uses simulated data only. For Firebase rules testing, install Firebase CLI and run `firebase emulators:start --config firebase.json --project demo-selah --only auth,firestore` from staging. Never use a production project or deploy these rules. Emulator integration, actual UI mutation wiring, offline cold start, two-device tests and roster approval remain required. Migration gate: review dual lyrics, preserve originals, obtain explicit approval before any real transfer.
