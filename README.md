# Urban Voice

A civic issue-reporting platform. Citizens pin local problems such as potholes, garbage, water leaks and broken streetlights on a map with a photo. Other residents upvote issues to raise their priority, and city authorities track and update each issue's status from an admin dashboard.

**Live Demo:** https://urban-voice-app.vercel.app

---

## Problem

Civic complaints are often scattered across phone calls, social media and paper forms. Citizens cannot see whether a problem has already been reported, and authorities have no single prioritised view. Urban Voice puts every report on one shared map, uses upvotes as a priority signal and gives authorities a status workflow.

## Features

**Citizens**
- Register and log in (JWT authentication, bcrypt-hashed passwords)
- Report an issue by pinning a location on the map. The address is filled in by reverse geocoding (OpenStreetMap Nominatim), and a photo can be attached (Cloudinary, JPG/PNG/WebP, 5 MB max).
- Browse all issues on a live map with category and status filters
- Upvote an issue (toggle) to raise its priority
- Track your own reports in "My Complaints", and delete your own reports
- Change your password; light and dark themes

**Authorities**
- Dashboard of all complaints with status updates (`Pending` → `In Progress` → `Resolved`)
- Admin statistics (by status and category, top-voted issues) and a list of citizen users

**Security**
- Role-based access control (`citizen` / `authority`) on every protected route
- Rate limiting on login, registration and password change (per client IP)
- Reporter emails are visible only to authorities; citizens see the reporter's name only
- JWT verification restricted to HS256; the server refuses to start without `JWT_SECRET`
- Generic error responses for unexpected auth failures, with details logged on the server only
- Only the reporter can delete an issue

## Architecture

```mermaid
flowchart LR
    U[Browser<br/>React + Vite + Leaflet] -->|HTTPS, JWT Bearer| API[Express API<br/>Render]
    U -->|reverse geocode| NOM[OpenStreetMap Nominatim]
    U -->|map tiles| ESRI[Esri basemaps]
    API --> AUTH[protect + roleMiddleware<br/>rate limiters]
    AUTH --> CTRL[Controllers<br/>auth · issues · upvote · status · admin]
    CTRL --> DB[(MongoDB Atlas<br/>Mongoose)]
    CTRL -->|photo upload via Multer| CLD[Cloudinary]
```

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, React Router 7, Leaflet / React-Leaflet, Bootstrap 5, Axios |
| Backend | Node.js, Express 5, Mongoose 7, Multer, express-rate-limit |
| Auth | JSON Web Tokens (jsonwebtoken), bcryptjs |
| Database | MongoDB Atlas |
| Media | Cloudinary (multer-storage-cloudinary) |
| Hosting | Vercel (frontend), Render (API) |
| Testing | Node.js built-in test runner (`node --test`) |

## Project structure

```
Urban-Voice/
├── server/                    # Express REST API
│   ├── config/                # MongoDB and Cloudinary setup
│   ├── controllers/           # auth, issue, upvote, status, admin
│   ├── middleware/            # JWT auth, role checks, uploads, rate limiting
│   ├── models/                # User and Issue schemas
│   ├── routes/                # /api/* route definitions
│   ├── tests/                 # security and behaviour tests
│   └── server.js              # app entry point
└── web_dev_pack/              # React frontend (Vite)
    └── src/
        ├── components/        # Dashboard, ReportIssue, MyComplaints, AdminComplaints, ...
        ├── api.js             # Axios client (attaches the JWT)
        └── ThemeContext.jsx   # light/dark theme
```

## Getting started

**Prerequisites:** Node.js 18+ (tested with Node 22), a MongoDB Atlas cluster and a Cloudinary account.

```bash
# Backend
cd server
cp .env.example .env        # fill in the values described below
npm install
npm run dev                 # http://localhost:5000

# Frontend (second terminal)
cd web_dev_pack
npm install
npm run dev                 # http://localhost:5173
```

The frontend reads the API address from `VITE_API_URL` and defaults to `http://localhost:5000`.

### Environment variables (`server/.env`)

| Variable | Description |
|---|---|
| `NODE_ENV` | `development` or `production` |
| `PORT` | API port (default `5000`) |
| `MONGO_URI` | `<your-mongodb-connection-string>` |
| `JWT_SECRET` | `<long-random-secret>` (**required**, the server will not start without it) |
| `JWT_EXPIRE` | Token lifetime, e.g. `30d` |
| `CLOUDINARY_CLOUD_NAME` | `<cloud-name>` |
| `CLOUDINARY_API_KEY` | `<api-key>` |
| `CLOUDINARY_API_SECRET` | `<api-secret>` |
| `CLIENT_URL` | Extra comma-separated frontend origins allowed by CORS |

Frontend (`web_dev_pack/.env`): `VITE_API_URL=<your-api-base-url>`

Authority accounts are not created through public registration. New users registering through the application receive citizen accounts.

## API reference

All routes except register and login need an `Authorization: Bearer <token>` header.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/auth/register` | Public, rate limited | Create a citizen account |
| POST | `/api/auth/login` | Public, rate limited | Log in and receive a JWT |
| GET | `/api/auth/me` | Logged in | Current user profile |
| PUT | `/api/auth/change-password` | Logged in, rate limited | Change password (returns a new token) |
| GET | `/api/issues` | Logged in | All issues sorted by upvotes (reporter name; email for authorities only) |
| GET | `/api/issues/my` | Logged in | Issues reported by the current user |
| GET | `/api/issues/:id` | Logged in | A single issue |
| POST | `/api/issues` | Logged in | Report an issue (`multipart/form-data` with an optional `photo`) |
| DELETE | `/api/issues/:id` | Reporter only | Delete your own issue |
| POST | `/api/upvote/:issueId` | Logged in | Toggle an upvote |
| GET | `/api/upvote/:issueId` | Logged in | Upvote status and count |
| GET | `/api/status/:issueId` | Logged in | Issue status |
| PATCH | `/api/status/:issueId` | Authority | Update status (`Pending`, `In Progress`, `Resolved`) |
| GET | `/api/admin/issues` | Authority | Filterable list of all issues with reporter contact details |
| GET | `/api/admin/stats` | Authority | Counts by status and category, top issues |
| GET | `/api/admin/users` | Authority | List of citizen users |

Rate limits: login allows 10 failed attempts per 15 minutes, registration allows 5 per hour, and change-password allows 10 failed attempts per 15 minutes. Over the limit the API returns `429` with a JSON `message`.

## Testing

```bash
cd server
npm test
```

**Verified result (Node 22, local):** 23 tests passed, 0 failed. The tests cover:
- rate limiting on login, registration and password change, including per-IP isolation behind a proxy
- reporter and authority email visibility for each role
- JWT algorithm restriction (rejects HS512 and unsigned `none` tokens) and the startup check for `JWT_SECRET`
- safe error responses (no database internals or password echo)

The tests use stubs, so no MongoDB or Cloudinary connection is needed. There are no frontend tests yet.

## My contribution

According to the Git history, all commits except the two by Ananyaaraj are mine:
- **Backend:** authentication, issue reporting, upvote, status and admin APIs, role-based access control
- **Deployment and maintenance:** Render and Vercel setup, CORS, production API configuration, runtime bug fixes, map tile provider switch
- **Security hardening:** rate limiting, email privacy, JWT hardening and the test suite

**Team:** Ananyaaraj contributed the initial frontend code.

## Limitations and future work

- Rate limits are kept in memory per server instance and reset on restart. Limiting is per IP only, not per account.
- JWTs are stored in `localStorage` and remain valid until expiry even after a password change.
- No pagination on issue lists; no email or push notifications.
- No frontend or database integration tests yet.
- Planned: per-account lockout, token revocation, pagination, notification on status change, and CI that runs the tests.

## License

No license has been chosen yet, so all rights are reserved by default.
