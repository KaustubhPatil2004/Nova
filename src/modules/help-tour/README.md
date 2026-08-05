# Help Tour module (`/help-tour`)

Backend for the frontend **Setup Guide Tour** feature. Serves tour definitions, records per-user
progress, and captures an analytics event stream. Self-contained: registers its own three collections
and imports nothing from other feature modules, so adding it to `AppModule` is side-effect-free.

Stays under the **global JWT guard** (no `@Public()`) — only authenticated users can read tours or
record progress, exactly like the existing `help` module. Every response uses the project's
`{ success, data }` envelope.

## Folder structure

```
src/modules/help-tour/
├── help-tour.module.ts                     # registers models + controller + service
├── controller/guide-tour.controller.ts     # the 5 routes
├── service/guide-tour.service.ts            # reads, progress upsert, analytics, seeding
├── schema/
│   ├── guide-tour.schema.ts                 # GuideTourModel + embedded GuideStep
│   ├── guide-tour-progress.schema.ts        # one row per (user, tour)
│   └── guide-tour-event.schema.ts           # append-only analytics events
├── dtos/{save-progress,log-event,query-tours}.dto.ts
├── interfaces/guide-tour.interface.ts       # shared types + enums (mirror the frontend)
└── data/seed-tours.ts                        # defaults, upserted on boot
```

## API

| Method & path | Body / query | Returns |
|---|---|---|
| `GET /help-tour` | `?page=` (optional) | published tours as **summaries** (with `stepCount`, without `steps`), ordered by `order` |
| `GET /help-tour/:slug` | — | one published tour with full `steps` (404 if missing/unpublished) |
| `POST /help-tour/progress` | `SaveProgressDto` | upserted progress row (user id from JWT) |
| `POST /help-tour/event` | `LogEventDto` | `{ logged: true }` |
| `GET /help-tour/analytics/:slug` | — | `{ started, completed, skipped, completionRate, averageCompletionMs, mostAbandonedStep }` |

> `analytics/:slug` is declared before the catch-all `:slug` handler so it matches first.

### Example — `GET /help-tour/create-workflow`

```json
{
  "success": true,
  "data": {
    "id": "665f…",
    "title": "Create a Workflow",
    "slug": "create-workflow",
    "page": "/work-flows",
    "estimatedDuration": "30 sec",
    "steps": [
      { "stepNumber": 1, "targetId": "workflow-create-btn", "title": "Create Workflow",
        "description": "Click here to start a brand-new workflow.", "placement": "bottom" },
      { "stepNumber": 2, "targetId": "workflow-search", "title": "Find a Workflow",
        "description": "Search your workflows by name.", "placement": "bottom" }
    ]
  }
}
```

## Data model

```mermaid
erDiagram
  GUIDE_TOURS {
    string slug PK
    string title
    string page
    string icon
    string estimatedDuration
    bool   isPublished
    int    order
    array  steps
    array  roles
    object meta
  }
  GUIDE_TOUR_PROGRESS {
    string userId
    string slug
    int    currentStep
    string status
    date   startedAt
    date   completedAt
  }
  GUIDE_TOUR_EVENTS {
    string userId
    string slug
    string type
    int    stepNumber
    int    durationMs
    object meta
  }
  GUIDE_TOURS ||--o{ GUIDE_TOUR_PROGRESS : "slug"
  GUIDE_TOURS ||--o{ GUIDE_TOUR_EVENTS : "slug"
```

- `guide_tours` — `steps[]` embedded; `slug` unique-indexed; `isPublished` indexed.
- `guide_tour_progress` — compound unique index `{ userId, slug }` (one resume point per user per tour).
- `guide_tour_events` — append-only funnel data, aggregated on demand for analytics.

`GuideStep.{action,image,video,meta}` and `GuideTour.{roles,meta}` are the **future-proofing** fields:
videos/GIFs/code-snippets, branching/conditional steps, role gating and analytics tags are all data,
not schema changes.

## Seeding

`GuideTourService.onModuleInit` upserts `data/seed-tours.ts` **by slug** (`$setOnInsert`), so it's
idempotent and never overwrites edited content. Failures are logged, never fatal — the frontend's
bundled fallback covers a cold/empty DB. The seed mirrors the frontend `bundledTours` exactly.

## Security

Authenticated users only (global JWT guard); reads return **published** tours only; the user id for
progress/events is taken from the JWT (`req.user.userId`), never the request body.
