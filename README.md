# Urban Voice

**Live demo:** https://urban-voice-app.vercel.app

Urban Voice is a civic issue reporting platform. Citizens pin local problems such as potholes, garbage, water leaks and broken streetlights on an interactive map, with photos. Other residents upvote issues to raise their priority, and city authorities track and update each issue's status from an admin dashboard.

## Features

- Report issues by pinning a location on the map, with automatic address lookup and optional photo upload
- Live map of nearby issues with category and status filters
- Upvotes that raise an issue's priority
- "My Complaints" view to track the progress of your own reports
- Authority dashboard to manage all complaints and update their status
- JWT authentication, role-based access, password change, and light/dark themes

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, React Router, Leaflet, Bootstrap |
| Backend | Node.js, Express |
| Database | MongoDB Atlas with Mongoose |
| Images | Cloudinary |
| Hosting | Vercel for the frontend, Render for the API |

## Run locally

```bash
# Backend
cd server
cp .env.example .env   # fill in MongoDB, JWT and Cloudinary values
npm install
npm run dev

# Frontend (in a second terminal)
cd web_dev_pack
npm install
npm run dev
```

The frontend reads the API address from `VITE_API_URL` and defaults to `http://localhost:5000`.
