# Novcept backend (Supabase)

The app is local-first: everything works without an account and without network. The cloud is an
optional mirror of the library (profile, likes, playlists, plays) so several devices agree.

Only metadata and YouTube video ids are stored. No audio.

## Tables

| table | what | notes |
|---|---|---|
| `profiles` | one per user: `handle` (citext, unique, `[a-z0-9_.]{3,20}`), `display_name`, `avatar_url`, `bio`, `is_public` | created by the `on_auth_user_created` trigger; the handle comes from the email and is de-duplicated with a short suffix; `display_name` stays null until the app sends one |
| `tracks` | shared metadata cache: `video_id` pk, `title`, `artists` jsonb, `album` jsonb, `duration_ms`, `square_art` | anyone reads; any signed-in user may insert or update |
| `likes` | `(user_id, video_id)` pk, `created_at`, `updated_at`, `deleted_at` (soft delete), `synced_at` | unlike = tombstone, so it reaches other devices |
| `playlists` | `id` uuid (made on the phone), `owner_id`, `title`, `description`, `cover_url`, `source`, `is_public` (default false), `pinned`, timestamps, `deleted_at`, `synced_at` | soft delete |
| `playlist_tracks` | `(playlist_id, position)` pk, `video_id`, `added_at` | replaced as a whole with its playlist |
| `plays` | `id` bigint identity, `user_id`, `client_id` uuid, `video_id`, `started_at`, `listened_ms`, `skipped` | `unique (user_id, client_id)` makes uploads idempotent. per user, not global, so two users can never block each other's ids |
| `friendships` | `(requester, addressee)` pk, `status` pending/accepted | schema and RLS only, no UI yet |

Storage: bucket `avatars` (public read, 2 MB, jpeg/png/webp). Object names are `<uid>/avatar.jpg`.

## Sync-related database pieces

- `lww_guard()` (before insert/update on `likes` and `playlists`): last write wins by the client's
  `updated_at`. An older write is dropped silently, a client clock in the future is clamped to now + 5 min,
  and `synced_at` is stamped with the server clock. Clients pull by `synced_at` (not `updated_at`),
  because `updated_at` is the client's time and can be old when an offline flush finally arrives.
- `set_updated_at()` on `profiles` and `tracks`: server time.
- `sync_playlist(p_playlist jsonb, p_tracks jsonb)`: one transaction per playlist: song metadata (insert
  only), the playlist row (LWW) and the whole track list. Returns `false` when the server had a newer version.
  `security invoker`: RLS applies. Not callable by `anon`.

## Row level security

Every table has RLS on. The anon key is public by design; these policies are the protection.

| table | policy | who | what |
|---|---|---|---|
| profiles | `profiles_select_public` | anon, authenticated | select where `is_public` |
| profiles | `profiles_select_own` | authenticated | select own row (also when private) |
| profiles | `profiles_update_own` | authenticated | update own row |
| profiles | `profiles_delete_own` | authenticated | delete own row |
| tracks | `tracks_select_all` | anon, authenticated | select all |
| tracks | `tracks_insert_auth` | authenticated | insert |
| tracks | `tracks_update_auth` | authenticated | update |
| likes | `likes_owner` | authenticated | all, own rows only |
| playlists | `playlists_owner` | authenticated | all, own rows only |
| playlists | `playlists_select_public` | anon, authenticated | select where `is_public and deleted_at is null` |
| playlist_tracks | `playlist_tracks_owner` | authenticated | all, through the owning playlist |
| playlist_tracks | `playlist_tracks_select_public` | anon, authenticated | select tracks of public, live playlists |
| plays | `plays_select_own`, `plays_insert_own`, `plays_delete_own` | authenticated | own rows; no update (immutable); anon has no access |
| friendships | `friendships_select_party` | authenticated | select if requester or addressee |
| friendships | `friendships_insert_request` | authenticated | insert as requester, status `pending` |
| friendships | `friendships_accept` | authenticated | addressee sets status `accepted` |
| friendships | `friendships_delete_party` | authenticated | either side deletes |
| storage.objects | `avatars_read` | anon, authenticated | select in bucket `avatars` |
| storage.objects | `avatars_insert_own`, `avatars_update_own`, `avatars_delete_own` | authenticated | only inside the folder named after the user's uid |

Grants are explicit at the end of the migration (new projects may not expose tables to the Data API by default).

## Client sync design (`src/backend/sync/`)

- `engine.ts` has no React Native imports. The app's stores come in through `LocalAdapter`, storage through
  `KV`, so `scripts/sim/sync.mts` runs it against `scripts/sim/fake-supabase.ts`.
- Every local change becomes an op in a persisted outbox (`diff.ts` turns store changes into ops; plays come
  from `onPlayAdded`). An op for the same thing replaces the older one (a like then an unlike is one unlike).
  Nothing is queued while signed out.
- Flush order: song metadata, likes, playlists (rpc), plays, profile, avatar. Retryable failures (network,
  5xx, 429, 401) stop the pass and back off exponentially (2 s ... 5 min). A permanent failure (for example a
  taken handle) is dropped so it cannot block the queue.
- Sign-in / app start (`reconcile`): pull what changed since the last pull, merge, queue what only exists on
  the phone.
  - likes: union. A tombstone removes a local like only if that like was synced before.
  - playlists: per id, last write wins on `updated_at`; deletes are tombstones. Local ids like `pl-ab12` map to
    a deterministic uuid, so no migration of existing data is needed.
  - plays: union by a deterministic id (`track id + start time`); pre-account plays are uploaded in resumable pages.
  - profile: a brand new cloud profile (null `display_name`) takes the phone's profile; later the newer side wins.
    The avatar is uploaded to `avatars/<uid>/avatar.jpg`.
- Signing out stops sync and clears the sync bookkeeping. The user chooses whether the phone keeps its data.

## Run once the project exists

Nothing here has touched a remote project. In the repo root:

```bash
npx supabase login
npx supabase link --project-ref <ref>        # asks for the database password
npx supabase db push                          # applies supabase/migrations/*
```

App environment (never commit): create `.env.local` in the repo root

```
EXPO_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon / publishable key>
```

Use the `anon` (or `publishable`) key only. The `service_role` / `secret` key must never be in the app or in git.
Restart Metro with `npx expo start -c` after changing env vars. For EAS or CI builds, set the same two
variables in the build environment.

Dashboard settings (Authentication):

1. Providers > Email: enabled. Turn **Confirm email** on and **Secure password change** off (there are no passwords).
2. Email Templates > **Magic Link** (this is the template a code sign-in uses for existing users) and
   **Confirm signup** (new users): replace the body so it shows the code, not a link:
   ```html
   <h2>Novcept</h2>
   <p>Giriş kodun:</p>
   <p style="font-size:28px;letter-spacing:6px"><strong>{{ .Token }}</strong></p>
   ```
3. Providers > Email > **Email OTP Expiration**: 600 seconds. **Email OTP Length**: 6.
4. Rate Limits: the built-in mail service is limited to a few emails per hour. For real use, set up Custom SMTP
   (Authentication > SMTP Settings) with a sender on novcept.com.
5. URL Configuration: Site URL `novcept://`; no redirect is needed because the code is typed in.
