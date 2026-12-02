# Orbit Security Specification (Payload-First Security TDD)

## 1. Data Invariants

1. **User Profile Ownership & PII Isolation**: A `/users/{userId}` document can only be read, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId`. No user can list `/users`.
2. **Offline Document Containment**: Every `/users/{userId}/documents/{docId}` must belong to `userId` (`ownerId == request.auth.uid == userId`), have a valid ID (`^[a-zA-Z0-9_\-]+$`), enforce string lengths (`title <= 160`, `content <= 50000`), and use server timestamps (`request.time`).
3. **Saved Place ToS & Ownership**: Every `/users/{userId}/places/{placeDocId}` stores only `ownerId`, `placeId`, `label`, and `createdAt` (no bulk scraping of Maps attributes), strictly owned by `userId`.
4. **Workspace Membership & Terminal State Locking**:
   - Every `/workspaces/{workspaceId}` has an immutable `ownerId`, `roomCode`, and `createdAt`.
   - `memberIds` is strictly bounded (`<= 20`) and must include `ownerId`.
   - Once a workspace `status` becomes `'archived'`, no further content/title updates are permitted.
   - Collaborators can only edit content/linkedServices or join an active workspace; only the `ownerId` can archive or delete the workspace.
5. **Master Gate on Workspace Comments**: Comments under `/workspaces/{workspaceId}/comments/{commentId}` verify via `get()` that the parent workspace exists, is `'active'`, and the requester is in `memberIds` (or `ownerId`), and `authorId == request.auth.uid`.
6. **Verified Identity & Strict Keys**: Every write requires `request.auth != null && request.auth.token.email_verified == true`. Every create enforces `hasAll` + `hasOnly`, and every update enforces `isValid[Entity](incoming())` + `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Profile Read**: Read `/users/alice` with `auth == null` -> `PERMISSION_DENIED`.
2. **Cross-User Profile Hijack**: Authenticated `bob` writes `/users/alice` with `uid: "bob"` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Profile**: Authenticated `alice` creates `/users/alice` with extra ghost field `isAdmin: true` -> `PERMISSION_DENIED`.
4. **Unverified Email Write**: Authenticated `alice` with `email_verified: false` creates `/users/alice/documents/doc1` -> `PERMISSION_DENIED`.
5. **ID Poisoning Attack**: Authenticated `alice` writes `/users/alice/documents/${"a".repeat(200)}` -> `PERMISSION_DENIED`.
6. **Client Timestamp Forgery**: Authenticated `alice` creates `/users/alice/documents/doc1` with a past client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
7. **Denial-of-Wallet Oversized Document**: Authenticated `alice` creates `/users/alice/documents/doc2` with `content` length `> 50000` -> `PERMISSION_DENIED`.
8. **Immutable Owner Mutation**: Authenticated `alice` updates `/workspaces/ws1` attempting to change `ownerId` to `"bob"` -> `PERMISSION_DENIED`.
9. **Terminal State Violation**: Authenticated `alice` updates `content` on an already `'archived'` workspace `/workspaces/ws_archived` -> `PERMISSION_DENIED`.
10. **Non-Member Comment Injection (Master Gate Bypass)**: Authenticated `eve` (not in `memberIds`) creates `/workspaces/ws1/comments/c1` -> `PERMISSION_DENIED`.
11. **Value Poisoning on Allowed Key**: Authenticated collaborator `bob` updates `content` on `/workspaces/ws1` with a boolean `true` instead of a string -> `PERMISSION_DENIED`.
12. **Blanket Workspace Listing Scrape**: Authenticated `eve` lists `/workspaces` without matching membership in `resource.data.memberIds` -> `PERMISSION_DENIED`.
