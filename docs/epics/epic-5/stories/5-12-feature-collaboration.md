# Story 5-12: Feature Collaboration

## Story

**ID:** 5-12
**Key:** 5-12-feature-collaboration
**Title:** Implement WebSocket client for session join/leave, avatars, and position sync
**Epic:** Epic 5 - UI Package (@diagram-builder/ui)
**Phase:** Phase 5 - UI Package

**Description:**

Implement real-time collaboration features using WebSocket client. Shows spatial avatars for other users, syncs positions in real-time, and manages session join/leave. Integrates with WebSocket server (Stories 4.10-4.13).

---

## Acceptance Criteria

- **AC-1:** WebSocket client connection
- **AC-2:** Session join/leave UI
- **AC-3:** Render spatial avatars for other users
- **AC-4:** Real-time position synchronization
- **AC-5:** User presence indicators
- **AC-6:** Component tests

---

## Tasks/Subtasks

### Task 1: Create WebSocket client
- [ ] Create src/shared/websocket/client.ts
- [ ] Connect to WebSocket server
- [ ] Handle connection/disconnection

### Task 2: Session join/leave
- [ ] Create SessionPanel.tsx
- [ ] Join session button
- [ ] Leave session button
- [ ] Show connected users

### Task 3: Render avatars
- [ ] Create Avatar.tsx component
- [ ] Show 3D avatars at user positions
- [ ] Label with usernames

### Task 4: Position synchronization
- [ ] Listen to position.update events
- [ ] Update avatar positions
- [ ] Broadcast local position changes

### Task 5: Presence indicators
- [ ] Show user list
- [ ] Online/offline status
- [ ] User colors/identifiers

---

## Status

**Current Status:** done (connected in Story 12.5-11, 2026-12-26)
**Created:** 2025-12-29

---

## Update 2026-12-26 (Story 12.5-11)

Until now this feature was marked done but was not connected: the client used other event names than the server, never sent `session.join`, used a hard-coded address and no token, and nothing called it. Story 12.5-11 connected it. What works now:

- Socket client with a JWT and the server's MessagePack parser, to the page's own origin (Task 1)
- Join and leave the session of the open workspace; a refused join shows the server's reason (Task 2)
- Other users drawn as avatars in the city, memoised so a moving teammate redraws only their avatar (Task 3)
- Camera position sent at most every 100 ms and received in batches (Task 4)
- User list with "(You)" and a colour per user, the same in every browser (Task 5)

Not done from the original text: avatars are labelled with the user id, not a chosen name; there is no per-user online/offline state beyond present or not present. Event names and payloads are defined once in `packages/core/src/collaboration/events.ts`.
