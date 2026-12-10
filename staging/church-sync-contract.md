# SELAH church synchronization — staging contract

Do not deploy these rules over the existing Alabanza rules. Use a separate emulator or a reviewed merged ruleset. No migration or production writes are authorized here.

Identity: retain Firebase Auth UID. Trusted provisioning creates selahChurches/{churchId}/members/{uid} (role owner/editor/musician, status active) and selahUsers/{uid}/memberships/{churchId}. Never derive ownership from a client-provided email or church ID. Verify the initial owner's UID and explicit roster before provisioning. Revocation must update both documents server-side. Invitation acceptance must verify token, expiry, intended verified identity and role server-side.

Shared collections: songs, services, playlists, settings, instrumentChords, audioMetadata. Private: personal/{uid}/notes, chords, preferences, mixes. Audio binaries need their own authorized storage policy; metadata rules do not protect files. Instrument chord read access is church-wide in this draft; restrict by approved instrument membership before beta if required.

Synchronization: subscribe to scoped collections only after active membership verification; clear prior church state and subscriptions on logout or switching; partition local cache by church and UID. Do not upload demo localStorage wholesale. Use stable document identifiers and server timestamps, track pending writes, and resolve concurrent edits rather than overwriting entire collections. Offline changes require revalidation on reconnect. Revoked offline devices cannot be remotely wiped while disconnected.

Migration checkpoint: stop before any import. Review dual lyrics (drums/voice versus guitar/keys/bass), repetitions, solos, notes and chord anchors. Dry-run with representative songs, preserve source IDs and raw source, produce exceptions report and obtain owner's approval. No automatic assignment of all existing Firebase users.

Verification required: emulator tests for anonymous, foreign church, musician, editor, owner, revoked member, private annotations, and role escalation; trusted provisioning backend and audio storage; two-device sync and offline conflict tests. This contract is not live synchronization.

Playlists are independent of dated services. Store one document per list (day or event), with ordered entries of song IDs and optional transpositions. Services reference playlistId and keep dated role assignments; never clone the playlist for every recurring date. Nearest-role association is derived at read time. The member directory is subscribed read-only, and changes must go through trusted membership administration. The preview's legacy-account local playlists are not automatically uploaded.
