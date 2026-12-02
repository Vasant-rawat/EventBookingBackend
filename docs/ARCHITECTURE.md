# Event Booking Backend — System Design & Runtime Flows

> **Snapshot:** `main` @ `4c3c27d` · 26 Nov 2026
>
> **What this is:** an accurate description of how the code works **today**, including dead code, stubs and known breakage. Anything that exists only in the schema or in a design intention is explicitly labelled **not implemented**.
>
> **What this is not:** a description of a finished event-booking product. The repository is an early backend skeleton: 6 tables, 7 route handlers, 4 mounted routers, no booking flow and no payments.

---

## 1. At a glance

| Area | Choice |
|---|---|
| Runtime | Bun (`bun --watch src/server.ts`) |
| HTTP framework | Express 5 |
| Database | PostgreSQL 17 in Docker (`postgres:17`) |
| ORM / query builder | Drizzle ORM `0.45.1` + `pg` Pool |
| Validation | Zod 4 — used only by events and venues |
| Auth | bcrypt (cost 10) + JWT (HS256, 1 day) |
| Migrations | drizzle-kit, 8 migrations (`0000` → `0007`) |
| Tests | none |

### What works end-to-end today

- Sign up and sign in with a hashed password and a JWT.
- Create a venue.
- Create an event (authenticated, validated, basic date/seat rules).
- Bulk-create tickets for an existing booking.
- List the signed-in user's tickets (the query runs, but the HTTP response is empty — see §5.6).

### What does not exist

- Creating a booking (the `bookings` module is empty and unmounted).
- Payments (empty schema and controller).
- Listing, browsing, updating or cancelling events.
- A seats API (files exist, no routes, broken functions).
- Seat generation, availability or locking.
- Roles / admin authorization.
- Cache, queue, background jobs.
- Global error handling, CORS, rate limiting, request logging.
- Automated tests.

---

## 2. System architecture

```mermaid
flowchart TB
    C["API client<br/>frontend · curl · Postman"]

    subgraph APP["Bun runtime · Express 5 · :3000"]
        direction TB
        J["express.json()"]

        subgraph ROUTES["Mounted routers · /api/v1"]
            direction LR
            R1["/user<br/>signup · signin"]
            R2["/events<br/>create (JWT)"]
            R3["/venues<br/>create"]
            R4["/ticket<br/>create · by booking · mine (JWT)"]
        end

        subgraph LAYERS["Request layers"]
            direction LR
            CT["Controller<br/>HTTP in/out"]
            SV["Service<br/>business rules"]
            RP["Repository<br/>Drizzle queries"]
        end

        AM["authMiddleware<br/>JWT Bearer"]

        subgraph STUBS["Present but not wired"]
            direction LR
            B["bookings<br/>empty module"]
            S["seats<br/>no routes"]
            P["payments<br/>empty"]
            Q["cache / queue<br/>empty"]
        end
    end

    subgraph DATA["Data layer"]
        POOL["pg Pool"]
        PG[("PostgreSQL 17<br/>bookingSystem")]
        MIG["drizzle-kit<br/>0000 → 0007"]
    end

    ENV["config/env.ts<br/>PORT · DATABASE_URL · JWT_SECRET_KEY"]

    C -->|"HTTP JSON"| J
    J --> ROUTES
    ROUTES --> LAYERS
    R2 -.-> AM
    R4 -.-> AM
    LAYERS --> POOL --> PG
    MIG -.-> PG
    ENV -.-> APP
    STUBS -.->|"unmounted / empty"| APP
```

### Layer responsibilities

| Layer | Location | Responsibility | Reality check |
|---|---|---|---|
| Routes | `src/modules/*/*.routes.ts`, `ticket.route.ts` | Map HTTP paths to controllers, attach middleware | Only 4 routers are mounted in `app.ts` |
| Controllers | `*.controller.ts` | Read request, validate, call service, send response | Validation is inconsistent; several async calls are not awaited |
| Services | `*.service.ts` | Business rules | Thin; only events has real rules (dates, seat count) |
| Repositories | `*.repository.ts` | All Drizzle/SQL access | Events repository swallows DB errors |
| Schema | `src/database/schema/*.ts` | Table definitions and relations | `payments` is empty; `ticket` declares a unique constraint the migration never created |
| Migrations | `src/database/migration/*` | Applied by drizzle-kit | 8 migrations, no seeds |
| Config | `src/config/env.ts` | Environment variables | No validation; missing vars become `undefined` |
| Middleware | `src/middleware/auth.middleware.ts` | JWT verification | Used on 2 of 7 handlers |
| Infrastructure | `src/infrastructure/*` | Cache/queue placeholders | Both files are empty |

### Module status

| Module | Schema | Code | Mounted | Status |
|---|---|---|---|---|
| users / auth | `users` | signup, signin | yes | **Working** (no validation, leaks hash) |
| venues | `venues` | create | yes | **Working** (create only) |
| events | `events` | create | yes | **Partial** (create only, no listing) |
| tickets | `ticket` | create, read | yes | **Partial** (security and async bugs) |
| seats | `seats` | broken helpers | **no** | **Dead code** |
| bookings | `bookings` | none | **no** | **Schema only** |
| payments | none | none | **no** | **Empty placeholder** |
| cache / queue | — | none | — | **Empty placeholders** |

---

## 3. Boot sequence and request lifecycle

### 3.1 Boot

1. `bun --watch src/server.ts` starts the process.
2. `src/server.ts` imports `src/app.ts`.
3. `express()` is created and `express.json()` is registered.
4. Four routers are mounted under `/api/v1`: user, events, venues, ticket.
5. `app.listen(PORT || 3000)` starts accepting requests.
6. The `pg` Pool is created when `src/database/index.ts` is first imported. There is **no startup connectivity check**; the first query surfaces a bad database URL.

### 3.2 Request pipeline

```mermaid
flowchart TD
    A["HTTP request"] --> B["express.json()<br/>parse JSON body"]
    B --> C{"Route mounted<br/>under /api/v1?"}
    C -- No --> D["404 · Express default"]
    C -- Yes --> E{"Route has<br/>authMiddleware?"}
    E -- Yes --> F{"Valid Bearer JWT?"}
    F -- No --> G["401 Unauthorized"]
    F -- Yes --> H["req.user = { id }"]
    E -- No --> I["Controller"]
    H --> I
    I --> J{"Zod schema used?"}
    J -- "Yes · events, venues" --> K{"Body valid?"}
    K -- No --> L["4xx + Zod issues"]
    K -- Yes --> M["Service"]
    J -- "No · users, tickets" --> M
    M --> N{"Business rules pass?"}
    N -- No --> O["throw Error"]
    O --> P["Controller catch<br/>500 / 404 + raw error"]
    N -- Yes --> Q["Repository"]
    Q --> R["Drizzle ORM"]
    R --> S["pg Pool"]
    S --> T[("PostgreSQL")]
    T --> U["Rows"]
    U --> V["res.json(...)"]
    L --> V
    G --> V
    D --> V
    P --> V
```

### 3.3 Cross-cutting reality

- **No global error handler.** `src/middleware/error.middleware copy.ts` is a 0-byte file. Each controller has its own `try/catch`, and some async calls are not awaited, so those rejections bypass the catch entirely.
- **Auth is opt-in per route**, not global. `POST /events/create` and `GET /ticket/mine` are protected; venue creation and ticket creation are not.
- **Validation is opt-in per controller.** Users and tickets have no Zod validation. `createTicketSchema` exists but is never imported.
- **Status codes are inconsistent.** Validation failures return `404` in events/venues, `500` in tickets, and some success paths return `400`.
- **No CORS, helmet, rate limiting or request IDs.**

---

## 4. Data model (ER diagram)

```mermaid
erDiagram
    USERS ||--o{ EVENTS : "creates"
    USERS ||--o{ BOOKINGS : "places"
    VENUES ||--o{ EVENTS : "hosts"
    VENUES ||--o{ SEATS : "contains"
    EVENTS ||--o{ BOOKINGS : "receives"
    BOOKINGS ||--o{ TICKET : "issues"
    SEATS ||--o{ TICKET : "assigned to"

    USERS {
        int id PK "identity"
        varchar name "255 · not null"
        varchar password "bcrypt hash · not null"
        varchar email "255 · not null · NOT UNIQUE"
        timestamp created_at "default now()"
        timestamp updated_at "default now()"
    }

    VENUES {
        int venue_id PK "identity"
        varchar location "255 · not null"
        int total_number_seats "not null"
    }

    SEATS {
        int seat_id PK "identity"
        int venue_id FK "not null"
        varchar seat_number "not null"
    }

    EVENTS {
        int eventId PK "identity"
        varchar title "255 · not null"
        varchar description "not null"
        int venue_id FK "not null"
        timestamp start_time "not null"
        timestamp end_time "not null"
        int total_seats "not null"
        varchar event_status "default upcoming"
        int created_by FK "not null"
        timestamp created_at "default now()"
        timestamp updated_at "default now()"
    }

    BOOKINGS {
        int bookingId PK "identity"
        int userId FK "not null"
        enum bookingStatus "PENDING default"
        timestamp booking_time "default now()"
        int eventId FK "not null"
    }

    TICKET {
        int ticketId PK "identity"
        int bookingId FK "nullable"
        int seatId FK "nullable"
    }
```

### 4.1 Relationship rules

| Relationship | Cardinality | Join column | Notes |
|---|---|---|---|
| users → events | 1 : N | `events.created_by` | Event organizer; no role check |
| users → bookings | 1 : N | `bookings.userId` | Owner of the booking |
| venues → events | 1 : N | `events.venue_id` | Venue must exist (FK) |
| venues → seats | 1 : N | `seats.venue_id` | Seats are physical, not per-event |
| events → bookings | 1 : N | `bookings.eventId` | A booking belongs to one event |
| bookings → ticket | 1 : N | `ticket.bookingId` | One ticket per seat, intended |
| seats → ticket | 1 : N | `ticket.seatId` | Seat reuse across events is possible |

### 4.2 Constraints that are missing or misleading

| Issue | Evidence | Consequence |
|---|---|---|
| `users.email` has no `UNIQUE` constraint | `src/database/schema/user.ts:13` | Two concurrent signups can create duplicate accounts; sign-in picks an arbitrary row |
| `ticket(bookingId, seatId)` unique is declared in Drizzle but **not in the migration** | `src/database/schema/ticket.ts:9` vs `src/database/migration/0007_harsh_silk_fever.sql` | The database accepts duplicate tickets for the same booking and seat |
| Ticket FKs are nullable | `src/database/schema/ticket.ts:7-8` | A ticket can be inserted without a booking or seat |
| No price or amount column anywhere | all schema files | Payments cannot be modelled without a schema change |
| No `role` column | `src/database/schema/user.ts` | “Admin” endpoints cannot be protected by role |
| `event_status` is free-form `varchar` | `src/database/schema/event.ts:16-21` | No enum or transition enforcement |
| Timestamps are `timestamp` without time zone | all schema files | Ambiguous across time zones/DST |
| No indexes besides primary keys | migrations | Foreign-key lookups (tickets by booking, bookings by user) scan |
| `seats` rows are never generated | no code inserts into `seats` | Ticket creation references seats that usually do not exist |

---

## 5. Runtime flows

### 5.1 Sign up

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant CT as Controller
    participant SV as Service
    participant RP as Repository
    participant DB as PostgreSQL

    C->>CT: POST /user/auth/signup {name, email, password}
    CT->>SV: createUser(body)
    SV->>RP: findUserByEmail(email)
    RP->>DB: SELECT * FROM users WHERE email = $1
    DB-->>RP: row | none
    alt email already exists
        SV-->>CT: throw "User already exists"
        CT-->>C: 500 { message }
    else new email
        SV->>SV: bcrypt.hash(password, 10)
        SV->>RP: createUser({ ...data, password: hash })
        RP->>DB: INSERT INTO users ... RETURNING *
        DB-->>RP: full user row
        RP-->>SV: user (includes password hash)
        SV-->>CT: user
        CT-->>C: 201 { message, user }
    end
    Note over CT,C: No Zod validation. The response includes the bcrypt hash.
```

**Notes**

- The duplicate-email check is application-level only (`user.service.ts:10-13`), not a database constraint.
- `INSERT ... RETURNING *` returns every column, and the controller serializes the row as-is (`user.repository.ts:5`, `user.controller.ts:7-10`).
- Any error is returned as HTTP 500 with the raw error string.

### 5.2 Sign in

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant CT as Controller
    participant SV as Service
    participant RP as Repository
    participant DB as PostgreSQL

    C->>CT: POST /user/auth/signin {email, password}
    CT->>SV: signIn(body)
    SV->>RP: findUserByEmail(email)
    RP->>DB: SELECT * FROM users WHERE email = $1
    DB-->>RP: user | none
    alt no user
        SV-->>CT: throw "User Is not created"
        CT-->>C: 500 { message }
    else user found
        SV->>SV: bcrypt.compare(password, hash)
        alt password invalid
            SV-->>CT: throw "Email or Password is invalid"
            CT-->>C: 500 { message }
        else password valid
            SV->>SV: jwt.sign({ userId, email }, secret, 1d)
            SV-->>CT: { user, token }
            CT-->>C: 200 { message, user: { user, token } }
        end
    end
```

**Notes**

- The JWT payload is `{ userId, email }`, signed with `JWT_SECRET_KEY`, expiring in 1 day (`user.service.ts:33-40`).
- The token is nested under `user` in the response, not at the top level: `{ message, user: { user: {...}, token } }`.
- Invalid credentials return 500 rather than 401.

### 5.3 Create a venue

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant CT as Controller
    participant SV as Service
    participant RP as Repository
    participant DB as PostgreSQL

    C->>CT: POST /venues/create {location, totalNumberSeats}
    Note over CT: No auth middleware
    CT->>CT: createVenueSchema.safeParse(body)
    alt invalid body
        CT-->>C: 404 { message, error }
    else valid
        CT->>SV: createVenues({ location, totalNumberOfSeats })
        SV->>RP: createVenue(data)
        RP->>DB: INSERT INTO venues ... RETURNING *
        DB-->>RP: venue row
        RP-->>SV: venue
        SV-->>CT: venue
        CT-->>C: 201 { message, data }
    end
```

**Notes**

- The route is public (`venue.routes.ts:4`). There is no ownership or role check.
- Validation errors use 404, not 400 (`venue.controller.ts:10-13`).
- Creating a venue does **not** create its seat rows.

### 5.4 Create an event

```mermaid
sequenceDiagram
    autonumber
    participant A as Admin
    participant MW as authMiddleware
    participant CT as Controller
    participant SV as Service
    participant RP as Repository
    participant DB as PostgreSQL

    A->>MW: POST /events/create + Bearer JWT
    MW->>MW: jwt.verify → req.user = { id }
    MW->>CT: next()
    CT->>CT: createEventSchema.safeParse(body)
    alt invalid body
        CT-->>A: 404 { message, issues }
    else valid
        CT->>SV: createEvent({ ..., createdBy: req.user.id })
        SV->>SV: endTime > startTime? totalSeats > 0?
        alt rule fails
            SV-->>CT: throw Error
            CT-->>A: 404 { message, error }
        else rules pass
            SV->>RP: createEvent(...)
            RP->>DB: INSERT INTO events ... RETURNING *
            alt DB accepts
                DB-->>RP: event row
                RP-->>SV: event
                SV-->>CT: event
                CT-->>A: 201 { message, event }
            else FK violation or DB error
                DB-->>RP: error
                RP-->>SV: returns error object
                SV-->>CT: error object
                CT-->>A: 201 "created" + error object
            end
        end
    end
    Note over CT,DB: The venue is not checked before insert. Only the FK constraint stops a bad venueId.
```

**Notes**

- `authMiddleware` requires `Authorization: Bearer <jwt>` and verifies the signature/expiry (`auth.middleware.ts:8-29`).
- The service checks `endTime > startTime` and `totalSeats > 0` (`events.service.ts:12-19`).
- The repository catches every DB error and **returns it** instead of throwing (`events.repository.ts:26-28`). The controller therefore responds **201 Created** with an error object in the `event` field when the insert fails (for example, an unknown `venueId`).
- Creating an event does not create seats, ticket types or prices.

### 5.5 Issue tickets

```mermaid
sequenceDiagram
    autonumber
    participant A as Admin
    participant CT as Controller
    participant SV as Service
    participant RP as Repository
    participant DB as PostgreSQL

    A->>CT: POST /ticket/create {bookingId, seatIds[]}
    Note over CT: No auth · no Zod · schema unused
    CT->>CT: check bookingId is int + seatIds non-empty
    opt invalid input
        CT-->>A: 500 "Invalid booking ids or Seat Ids" (no return)
    end
    CT->>SV: createTicketService(data)
    SV->>RP: createTicket(data)
    RP->>RP: seatIds.map(seatId => {bookingId, seatId})
    RP->>DB: INSERT INTO ticket ... RETURNING *
    alt FK violation
        DB-->>RP: error
        RP-->>SV: rejected promise
        SV-->>CT: rejected promise
        Note over CT: promise never awaited → unhandled rejection
        CT-->>A: 200 { data: {} }
    else insert succeeds
        DB-->>RP: ticket rows
        RP-->>SV: rows
        SV-->>CT: Promise
        CT-->>A: 200 { data: {} }
    end
    Note over CT,DB: One bulk insert, no transaction, no seat availability check, no event/venue consistency check.
```

**Notes**

- The route is public even though the code comments it as “Admin” (`ticket.route.ts:6-7`). Anyone can mint tickets for any existing booking/seat.
- The controller validates `bookingId` and `seatIds`, but on failure it sends a 500 **without returning**, so execution continues (`ticket.controller.ts:44-53`).
- The controller does **not await** `createTicketService` (`ticket.controller.ts:54`). `res.json` serializes the pending Promise as `{}`, so a successful call returns `{ data: {} }` instead of the inserted rows. A rejection becomes an unhandled promise rejection.
- The repository performs one multi-row insert with no transaction (`ticket.repository.ts:10-14`). A partial failure leaves no tickets, but there is no explicit rollback boundary.
- No check that the booking exists, belongs to the caller, is confirmed, or that the seats belong to the event's venue. Only the database FKs (if the values are non-null) reject unknown IDs.
- The intended unique constraint on `(bookingId, seatId)` is absent from the actual database.

### 5.6 Read tickets

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant MW as authMiddleware
    participant CT as Controller
    participant SV as Service
    participant RP as Repository
    participant DB as PostgreSQL

    Note over C,DB: GET /ticket/mine (protected)
    C->>MW: GET /ticket/mine + Bearer
    MW->>CT: req.user = { id }
    CT->>SV: getUserTicketsService(userId)
    SV->>RP: getUserTickets(userId)
    RP->>DB: SELECT ticket JOIN bookings WHERE bookings.userId = $1
    DB-->>RP: rows
    RP-->>SV: rows
    SV-->>CT: Promise (not awaited)
    CT-->>C: 200 { data: {} }

    Note over C,DB: GET /ticket/booking/:bookingId (public)
    C->>CT: GET /ticket/booking/42
    CT->>CT: const [bookingId, userId] = req.body
    Note over CT: req.body is undefined → TypeError, and the route param is ignored
    CT-->>C: 500 { message }
    Note over CT: With a JSON array body the destructuring succeeds, but the handler never sends a response.
```

**Notes**

- `/ticket/mine` runs the correct join (`ticket → bookings` filtered by `bookings.userId`) but does not await the service (`ticket.controller.ts:30`), so the client receives `{ data: {} }`.
- `/ticket/booking/:bookingId` reads `req.body` instead of `req.params` (`ticket.controller.ts:13`) and never awaits or responds on the success path. A normal GET has no body, so the destructuring throws and the catch returns 500. The `:bookingId` path parameter is never used.
- Both reads join through `bookings` to establish ownership; there is no direct `userId` on `ticket`.

### 5.7 The intended booking journey vs what exists

```mermaid
flowchart TD
    AU["Sign up / sign in<br/>POST /user/auth/*"] --> E["Create event<br/>POST /events/create"]
    V["Create venue<br/>POST /venues/create"] --> E
    E -.-> EL["List / browse events<br/>missing"]
    EL -.-> BK["Create booking<br/>missing"]
    BK -.-> PAY["Pay and confirm<br/>missing"]
    PAY -.-> TC["Issue tickets<br/>POST /ticket/create"]
    TC --> TM["View my tickets<br/>GET /ticket/mine"]
    BK -.-> SEAT["Seat map and availability<br/>missing"]
    PAY -.-> CAN["Cancel / refund / expire<br/>missing"]
    BK -.-> TB["Tickets by booking<br/>broken handler"]
    AU -.-> BK
    V -.-> ADM["Roles / admin guard<br/>missing"]

    classDef built fill:#dcfce7,stroke:#16a34a,color:#14532d,stroke-width:1.5px
    classDef missing fill:#fee2e2,stroke:#dc2626,color:#7f1d1d,stroke-width:1.5px
    class V,E,AU,TC,TM built
    class EL,BK,PAY,SEAT,CAN,TB,ADM missing
```

The current system can **issue** a ticket, but it cannot produce the booking that a ticket requires. A booking row must be inserted manually before `POST /ticket/create` can work. There is no event listing, no seat selection, no price and no payment.

### 5.8 Booking lifecycle (designed in the enum, not implemented)

```mermaid
stateDiagram-v2
    [*] --> PENDING: booking created
    PENDING --> CONFIRMED: payment captured
    PENDING --> EXPIRED: hold timeout
    PENDING --> CANCELLED: user or admin cancels
    CONFIRMED --> CANCELLED: refund or cancellation
    CONFIRMED --> [*]: event completed
    CANCELLED --> [*]
    EXPIRED --> [*]

    note right of PENDING
        Default value in the schema.
        No code creates bookings yet.
    end note

    note right of CONFIRMED
        Payments module is empty,
        so nothing can reach this state.
    end note
```

The `booking_status` enum exists in migration `0006` and the schema, but no service transitions a booking. There is no expiry job, no payment webhook and no cancellation endpoint.

---

## 6. API surface

Base URL: `http://localhost:3000/api/v1`

| Method | Path | Auth | Validation | Handler | Status | Notes |
|---|---|---|---|---|---|---|
| POST | `/user/auth/signup` | — | none | `user.controller.ts:4` | **Working** | Returns the password hash |
| POST | `/user/auth/signin` | — | none | `user.controller.ts:18` | **Working** | Token nested under `user` |
| POST | `/venues/create` | — | Zod | `venue.controller.ts:4` | **Working** | Public; no seats created |
| POST | `/events/create` | Bearer | Zod | `events.controller.ts:4` | **Partial** | DB errors can return 201 |
| POST | `/ticket/create` | — | manual | `ticket.controller.ts:42` | **Broken response** | Public; returns `{data:{}}`; no booking/seat checks |
| GET | `/ticket/booking/:bookingId` | — | none | `ticket.controller.ts:11` | **Broken** | Reads `req.body`, ignores param, returns 500 |
| GET | `/ticket/mine` | Bearer | none | `ticket.controller.ts:26` | **Broken response** | Query is correct; response is `{data:{}}` |
| — | `/bookings/*` | — | — | none | **Not mounted** | Module files are empty |
| — | `/seats/*` | — | — | none | **Not mounted** | No route file exists |
| — | `/payments/*` | — | — | none | **Not mounted** | Controller is empty |

**Unmounted / unreachable code:** `src/modules/bookings/*`, `src/modules/seats/*`, `src/modules/payments/controller.ts`, `src/modules/auth/controller.ts`, `src/infrastructure/cache/index.ts`, `src/infrastructure/queue/index.ts`.

---

## 7. Deployment and configuration

```mermaid
flowchart TB
    CLIENT["API client"]

    subgraph DEV["Developer machine"]
        BUN["bun --watch src/server.ts<br/>:3000"]
        DK["drizzle-kit migrate"]
    end

    subgraph DOCKER["docker compose"]
        PG[("postgres:17<br/>db: bookingSystem<br/>:5432")]
        VOL[("pgdata volume")]
    end

    ENV[".env<br/>DATABASE_URL · JWT_SECRET_KEY · PORT"]

    CLIENT -->|"HTTP :3000"| BUN
    BUN -->|"pg Pool · TCP 5432"| PG
    PG --- VOL
    DK -->|"applies 0000–0007"| PG
    ENV -.-> BUN
    ENV -.-> DK
```

### Environment

| Variable | Used by | Notes |
|---|---|---|
| `DATABASE_URL` | `src/config/env.ts:3` | `postgres://test:123@localhost:5432/bookingSystem` in the compose setup |
| `PORT` | `src/config/env.ts:2` | Defaults to `3000` |
| `JWT_SECRET_KEY` | `src/config/env.ts:4` | No validation; `undefined` breaks signing/verification |

> **Doc bug:** `.env.example` lists `DATABASE_STRING`, but the code reads `DATABASE_URL`. Copying the example as-is produces a broken pool configuration.

### Commands

```bash
docker compose up -d        # PostgreSQL 17 on :5432
bun install
bun run db:migrate          # drizzle-kit migrate
bun run dev                 # bun --watch src/server.ts
```

There is no application Dockerfile, no production `start` script, no CI configuration and no test script.

---

## 8. Current-state gaps and risks

Ordered roughly by impact.

| # | Severity | Finding | Impact | Evidence |
|---|---|---|---|---|
| 1 | Critical | No booking creation flow | The core product flow cannot start; tickets need a manually inserted booking | `src/modules/bookings/*` empty; `src/app.ts:9-13` |
| 2 | Critical | No payments, no price field | Cannot charge, confirm or refund; `CONFIRMED` is unreachable | `src/database/schema/payment.ts` empty |
| 3 | Critical | Ticket creation is public and unchecked | Anyone can mint tickets for any booking/seat; no ownership, status or availability check | `ticket.route.ts:7`, `ticket.controller.ts:42-58` |
| 4 | Critical | Signup response leaks the bcrypt hash | Password material is exposed in API responses and logs | `user.repository.ts:5`, `user.controller.ts:7-10` |
| 5 | High | `users.email` is not unique | Duplicate accounts, ambiguous login, race on signup | `user.ts:13` |
| 6 | High | Ticket unique constraint declared but not migrated | Duplicate tickets for the same booking + seat are accepted | `ticket.ts:9` vs `0007_*.sql` |
| 7 | High | Async services are not awaited in ticket controllers | Clients receive `{data:{}}`; DB errors become unhandled rejections | `ticket.controller.ts:30,54` |
| 8 | High | `GET /ticket/booking/:bookingId` is broken | Reads `req.body`, ignores the path param, returns 500 or hangs | `ticket.controller.ts:11-23` |
| 9 | High | Event repository swallows DB errors | FK violations and other failures return HTTP 201 | `events.repository.ts:26-28` |
| 10 | High | No seat provisioning or availability | `seats` is never populated; tickets reference non-existent seats; no double-booking control | no insert into `seats`; `seat.*` dead code |
| 11 | Medium | No roles / admin authorization | “Admin” endpoints are indistinguishable from user endpoints | no role column; `ticket.route.ts:6` |
| 12 | Medium | No transaction around ticket bulk insert | No explicit atomic boundary; partial issuance risk if logic grows | `ticket.repository.ts:10-14` |
| 13 | Medium | No global error handler; inconsistent status codes | Raw errors leak; clients cannot rely on status semantics | `error.middleware copy.ts` (0 bytes); controllers |
| 14 | Medium | No event listing/detail/update/cancel | No way to browse or manage events through the API | `events.routes.ts:5` |
| 15 | Medium | No CORS, rate limiting or helmet | Browser clients and basic abuse protection are unsupported | `app.ts` |
| 16 | Low | Timestamps lack time zone; no FK indexes | DST ambiguity and slow joins at scale | schema files |
| 17 | Low | No tests or CI | Regressions in the flows above are invisible | repository root |

---

## 9. Recommended target design (proposal, not current behaviour)

This is the shortest path from the current skeleton to a coherent booking system. It is deliberately separate from the “actual” sections above.

1. **Add the booking module.** `POST /bookings` creates a `PENDING` booking inside a transaction, validates event status/time, and reserves seats with `SELECT ... FOR UPDATE` or a `booking_seats` table with a unique constraint on `(eventId, seatId)`.
2. **Separate physical seats from event inventory.** Keep `seats` as venue layout; add `event_seats` (or ticket tiers) for per-event availability and price. Generate seats when a venue is created.
3. **Add money.** Put `price` on event/ticket tier; implement payments with a provider webhook that transitions `PENDING → CONFIRMED` idempotently, and an expiry job that transitions `PENDING → EXPIRED`.
4. **Issue tickets only on confirmation.** Move ticket creation into the booking-confirmation transaction, enforce `UNIQUE(bookingId, seatId)` in a migration, and make the FKs `NOT NULL`.
5. **Add authorization.** `users.role` (`USER` / `ADMIN`), protect venue/event/ticket-admin routes, and never return the password column.
6. **Unify validation and errors.** Zod on every write endpoint, a typed error middleware, and consistent `400/401/403/404/409/500` semantics.
7. **Add read APIs.** Event list/detail with availability, booking detail, ticket detail, and cancellation/refund endpoints.
8. **Harden the data layer.** `UNIQUE(users.email)`, indexes on all FKs, `timestamptz`, and a real migration for the ticket constraint.
9. **Add tests and CI.** Service-level unit tests plus route-level integration tests against a disposable Postgres container.

A future end-to-end transaction would look like: reserve seats → create `PENDING` booking → charge → confirm → issue tickets, all keyed by an idempotency key and wrapped in one database transaction per state change.

---

## 10. File map

| Path | Role |
|---|---|
| `src/server.ts` | Process entry, `listen` |
| `src/app.ts` | Express app and router mounting |
| `src/config/env.ts` | Environment access |
| `src/database/index.ts` | `pg` Pool + Drizzle instance |
| `src/database/schema/*.ts` | Table definitions |
| `src/database/migration/*` | Generated SQL migrations |
| `src/middleware/auth.middleware.ts` | JWT verification |
| `src/modules/users/*` | Signup/signin |
| `src/modules/venues/*` | Venue creation |
| `src/modules/events/*` | Event creation |
| `src/modules/tickets/*` | Ticket create/read |
| `src/modules/bookings/*` | Empty module (schema only) |
| `src/modules/seats/*` | Dead/broken helpers, no routes |
| `src/modules/payments/*` | Empty |
| `src/infrastructure/cache|queue/*` | Empty placeholders |
