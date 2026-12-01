# Examify — Online Examination & Assessment System

A full-stack exam platform: teachers create timed assessments, students attempt them in a proctored
exam room, and results are graded automatically on the server.

## Run
```bash
npm start            # or: node backend/server.js
# open http://localhost:5500
```
Requires only Node.js 16+ (no npm install needed — zero dependencies).
Everyone (teacher and students) must open the SAME server URL.

## Features
- **Real accounts** — passwords hashed with scrypt, secure bearer-token sessions, login rate-limiting
- **Roles** — Teacher / Student; every API call is permission-checked on the server
- **Teacher sign-up needs an invite code** (default `EXAMIFY2026`, change with env `TEACHER_CODE`)
- **Teacher:** create / edit / delete assessments, drafts, negative marking, shuffle, results & analytics, CSV export
- **Student:** see published assessments live, timed exam room (palette, mark for review, autosave), scorecard with explanations
- **Server-side grading** — students never receive correct answers before submitting; the timer runs on the server
- **Proctoring** — tab-switch / focus-loss strikes (3 = disqualified), copy/paste disabled, optional webcam preview
- **Profile menu** — avatar with initials, edit name / roll no / password
- **Dark / light theme**, responsive layout, clean URLs and a 404 page

## Demo accounts
Open `/login?demo=1` to show quick-fill buttons.
| Role    | Email            | Password   |
|---------|------------------|------------|
| Teacher | teacher@demo.com | teacher123 |
| Student | student@demo.com | student123 |

## Routes
`/`, `/login`, `/student-dashboard`, `/teacher-dashboard`, `/exam?id=..`, `/result?id=..` (also work with `.html`).
Logged-out visitors are sent to login and returned to the page they wanted. Wrong-role pages redirect to your own dashboard.

## API (all JSON, `Authorization: Bearer <token>`)
`POST /api/register` · `POST /api/login` · `POST /api/logout` · `GET /api/me` · `PUT /api/profile`
`GET|POST /api/exams` · `GET|PUT|DELETE /api/exams/:id` · `POST /api/exams/:id/start` · `POST /api/exams/:id/submit`
`GET /api/results` · `GET /api/results/:id`

## Data
Saved in `backend/data.json` (created on first run with the demo accounts). Delete the file to reset.
Set `PORT`, `TEACHER_CODE`, `DATA_FILE` as environment variables if needed.

## Structure
```
frontend/   pages (html), css/, js/ (store.js = API client, ui.js, auth/student/teacher/exam/result scripts)
backend/    server.js — static server + REST API + JSON storage
docs/       TEAM_PLAN.md
```
