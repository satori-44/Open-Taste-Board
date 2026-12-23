# Security Specification — Stillhouse Firestore Rules

## 1. Data Invariants
- Every document under `/users/{userId}` belongs exclusively to the authenticated, email-verified user whose `request.auth.uid == userId`.
- Document IDs (`userId`, `categoryId`, `itemId`, `messageId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
- `ownerId` is immutable after creation and must always equal `request.auth.uid`.
- `createdAt` must equal `request.time` on creation and cannot be changed on update.
- `updatedAt` must equal `request.time` on both create and update.
- Every string field has strict `.size()` bounds matching `firebase-blueprint.json`.
- No shadow/ghost fields are allowed on create (`hasOnly`) or update (`affectedKeys().hasOnly`).
- No PII fields (`email`, `phone`, `address`) are readable by any non-owner.
- `allow list` strictly enforces `resource.data.ownerId == request.auth.uid` on every collection.

## 2. The "Dirty Dozen" Attack Payloads (All Must Be Denied)
1. **Unauthenticated read/write**: Reading `/users/alice/items/item1` with `auth: null`.
2. **Cross-user read**: User `bob` trying to `get` `/users/alice/items/item1`.
3. **Cross-user list**: User `bob` trying to `list` `/users/alice/items`.
4. **Identity spoofing**: User `alice` creating `/users/alice/items/item1` with `ownerId: "bob"`.
5. **Unverified email write**: User `alice` with `email_verified: false` creating a mood item.
6. **Shadow field injection on create**: Adding `isAdmin: true` to `/users/alice/items/item1`.
7. **Shadow field injection on update**: Updating `/users/alice/items/item1` with `extraField: "x"`.
8. **Immutable field tampering**: Updating `ownerId` or `createdAt` on an existing item.
9. **ID poisoning**: Creating `/users/alice/items/` with a 200-character ID or spaces/symbols.
10. **Value poisoning (type/size)**: Updating `whySaved` to a 2000-character string or a boolean.
11. **Timestamp spoofing**: Creating an item with a backdated client timestamp instead of `request.time`.
12. **Invalid mediaType/aspectRatio enum**: Creating an item with `mediaType: "executable"` or `aspectRatio: "99:1"`.

## 3. Red Team Audit Summary
- Global default-deny catch-all at the top of `/databases/{database}/documents`.
- Order of evaluation enforces (1) Auth + email_verified -> (2) Static ID/Schema validation -> (3) Path ownership check.
- Zero `request.resource` usage in `allow read` or `allow delete`.
- Update blocks wrap the entire logic inside `isValid[Entity](incoming())` and partition mutations using `affectedKeys().hasOnly(...)`.
