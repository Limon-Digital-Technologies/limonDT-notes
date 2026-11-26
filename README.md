# Limon Notes

## Development

```powershell
npm install
npm run tauri -- dev
```

## Limon ID app connections

From the repository root, apply
`supabase/migrations/20261125000500_track_user_app_connections.sql` in the
Supabase SQL Editor after the app catalog migration. Notes and Calculator record
the current app for the signed-in Supabase user in `user_app_connections`.
Row-level security restricts these records to their owner.

An app can appear in the `@` suggestions only after the user has signed in to
that app with the same Limon ID. To onboard another ecosystem app, add its
metadata to `app_catalog` and upsert its app ID to `user_app_connections` after
authentication. Unpublished app metadata is only readable by users who have
connected that app.

Selecting a suggestion inserts an inline app chip without the `@` prefix. The
same chip is shown in note previews, note details, and when editing existing
mentions. In the Notes desktop app, clicking a Calculator chip opens Calculator
when its app link is registered. On Windows, Calculator registers its
`limon-calculator://` app link on startup; restart Calculator once after updating
it to enable launching from Notes. Other ecosystem apps can use the same
`limon-<app-id>://open` scheme and register their matching
`limon-<app-id>.exe` path in the current user's registry. Browser previews
cannot launch desktop apps.

Notes content remains local to the device for now; this connection registry is
the foundation for future Limon ID features, not cloud note synchronization.

On Windows, if Limon Hub has configured shared ecosystem storage, Notes copies
its existing WebView profile to `LimonDT\Data\notes` on first launch and leaves
the original profile untouched. Without a configured shared location, Notes
continues to use its normal per-user WebView profile.
