# Alabanza → SELAH Music (ICEGH)

Do not publish or replace main until all gates pass.

- Keep Android app ID mx.icegh.alabanza.preview, existing signing key, native compatibility 1, signed web-v1.0.N release and alabanza.zip. Do not rotate the signing key or expose private material.
- Wire SelahNativeReady only after local storage, UI and auth initialization; wire SelahNativeSafeToUpdate only on non-performance screens with no active playback or unsaved editing. Emit selah-safe-update when safe. The staging updater intentionally does nothing without these hooks.
- Update build asset inclusion for SELAH SVGs, JavaScript modules and local audio support; vendor Firebase and test offline launch. Keep previous signed bundle available for rollback via a newer signed version. A web bundle cannot add native plugins or rename the installed launcher label.
- Apply additive rules only after merged emulator regression passes and console rules backup; never replace old paths or grant broad SELAH access. Legacy collections retain old access until a separate retirement/security plan.
- Verify owner UID via trusted Firebase Admin, explicit roster, dry-run manifest, and backup before any production import. Do not use real credentials in GitHub CI.
- Test signed bundle on the exact installed APK, including offline boot, update verification, rollback, notes/audio storage compatibility, and auto-update across two launches before replacing the public page.
- Preserve /alabanza/index.html and existing song deep links. No production release in this branch.
