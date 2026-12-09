# Demo login and future identity integration

The app's first screen now follows the preserved prototype: centered logo,
**Willkommen!**, username/password form, visibility toggle, and **Weiter**.
It is a **demo entry screen, not authentication or a security boundary**.

## Current behavior

- Prefilled username `demo.user` and password `demo-passwort` are invented demo
  values, not real credentials.
- Any input is accepted, including empty fields. Empty username becomes
  **Demo-Nutzer**; a supplied username becomes a bounded display name.
- German notices state that no database or AD group is connected, there is no
  real access protection, and users must not enter real credentials.
- The application **never reads the password value**. It clears that field on
  submit; no credential is forwarded to the authentication adapter, AI provider,
  report, URL, console, browser storage, file, or database.
- Inputs have no form submission names, automatic browser validation is disabled,
  and the existing CSP blocks native form submission. Autocomplete is discouraged,
  but browser/password-manager behavior remains outside application control.
- Only display metadata is retained in the open page's memory. The demo does
  not create an account, cookie, persistent session, directory entry, or database.
- Internal navigation asks for demo sign-in before the import/analysis screens.
  Help and legal information stay available before sign-in. These browser-only
  route checks are a UX step, **not an authorization control**.
- **Daten verwerfen** clears analysis data but keeps the local demo sign-in.
- **Abmelden** also clears the display session, imports, results, pending
  operations, and AI output. Late callbacks cannot restore the cleared state.
- Reload/leaving ends the local demo session. Back/Forward cannot restore a
  signed-out analysis. Downloaded PDFs, provider copies of already sent AI
  summaries, and the private `settings.js` file are not deleted by sign-out.

No application server, database, installation, real credential check, or AD
request is introduced.

## Extension seam: `app/auth.js`

The app uses one small client created with
`XamineAuth.createClient()`; its default provider is the explicitly permissive
local demo provider.

Client interface:

```text
signIn({ usernameHint }, { signal }?) → public session or null if cancelled
getSession()                         → current public session or null
clear()                              → immediately forget local session/pending attempts
signOut()                            → clear locally, then call provider signOut()
```

An alternative provider must explicitly implement:

```text
id
signIn({ usernameHint }, { signal })  → identity with displayName
authorize(identity, { signal })       → exactly true to allow access
signOut()
```

Missing authorization hooks fail at client creation; denial or invalid identity
does not create a session. Generation checks prevent a delayed sign-in or group
check from restoring a session after cancellation, sign-out, or a newer attempt.
Only `{ provider, displayName }` reaches the public client session; tokens,
directory/group claims, and arbitrary provider fields are not copied into
application state.

## Future AD group integration — not implemented

1. Choose the organization's actual identity/sign-in flow and required AD group.
2. Replace the demo provider in the app's client creation with that adapter.
3. Use the organization's identity-provider-owned sign-in flow, rather than
   collecting AD passwords in this local demo form.
4. Implement a verified access policy in the authorization hook, using trusted
   identity/group information. A local checkbox, username, or editable browser
   object is not proof of group membership.
5. Replace the demo-specific login view/copy with the real provider's sign-in UX.
6. Define callback/session/expiry/sign-out handling and enforce access at an
   appropriate trusted boundary for the future deployment.

No AD connection, SSO callback, token validation, group lookup, or production
session restoration is claimed in this version. The interface is an extension
point, not a completed or secured identity integration.
