# CampusCheck

RFID school attendance. One app, one URL: Express serves both the API and the built React app.
Stack: React 19, Tailwind v4, Motion, TanStack Query, Recharts, Sonner, Node/Express, MongoDB.

## Layout

```
server/   Express API (index.js, models.js, middleware.js, routes/)
client/   React app (src/pages, src/components, src/lib) and public/ (PWA files, media)
```

## Run locally

```bash
cp .env.example .env          # set MONGO_URI, JWT_SECRET, SUPERADMIN_*
npm install
npm install --prefix client
npm run dev                   # open http://localhost:5173
```

## Production (one URL)

```bash
npm run build && NODE_ENV=production npm run start     # http://localhost:5000
```

Render: build `npm install && npm run build`, start `npm start`. Set `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `SUPERADMIN_ID`, `SUPERADMIN_PASSWORD` (and optionally `SUPERADMIN_NAME`, `ADMIN_SCHOOL_ID`, `ADMIN_PASSWORD`).

## Roles

- **Student / Employee:** dashboard, attendance, announcements, profile (editable except School ID, role and email), settings.
- **Admin:** people, attendance, ID cards, announcements, settings. Can't edit or delete other admins.
- **Superadmin:** defined only by env vars (never stored in the database). Everything an admin can do, plus edit/delete/create admins and the testing switch.

## Academic systems

Each student has an education level (Kinder, Elementary, Junior High, Senior High, College).
Kinder to Junior High follow **quarters**, Senior High and College follow **semesters**. Admins can change this per level (and for employees) in Settings, and set the current term for each system.
A tap works only when the user's term equals the current term of their own system. If a level change switches a user's system, their term is cleared and the ID must be renewed.

## ID cards

Admin > ID Cards. **Register:** pick a person, tap the card, a pop-up shows all their details (editable) to confirm. **Renew:** tap the card, the pop-up shows who it is and whether it is already renewed.
The reader is captured invisibly. The superadmin can switch on **Testing mode** (Settings) to show typing fields instead.

## Media, logo and PWA

- Backgrounds: `client/public/media/login.mp4|jpg` and `tap.mp4|jpg` (missing files fall back to a green gradient).
- Logo and install icons: replace `client/public/icons/icon-192.png`, `icon-512.png` and `icon.svg`, and the `Logo` component in `client/src/components/ui.jsx`.
- PWA: manifest and service worker are included. It installs from the browser on HTTPS (or localhost). API calls and media are never cached.

## Announcements, live updates and phone notifications

- Announcements update live (Server-Sent Events). New ones show a toast, and everyone has Unread (default) and Read tabs. Opening or reacting to one marks it read.
- Phone notifications use Web Push, so they arrive even when the app is closed. One-time setup:
  1. `npm run vapid` and copy the two keys into `.env` / your host as `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (and set `VAPID_SUBJECT=mailto:you@example.com`).
  2. Deploy over HTTPS (Render does this) and use the production build (the service worker is off in `npm run dev`).
  3. Each user turns it on in Settings > Notifications and allows the browser permission. On iPhone the app must be added to the Home Screen first.
- Email notifications are not active yet.

## Tap station security

`/tap` only runs on a PC or laptop screen (vertical is fine, phones and tablets are blocked) and needs a password. The superadmin sets or changes it in Settings > Tap station password. Until one is set the station stays locked, and changing it locks every station again. Because the tap request itself needs the unlock, typing a known card ID elsewhere does nothing.

## Install guide

Settings > Install the app shows the iPhone steps. Drop screenshots in `client/public/media/ios-install-1..4.png` and they replace the placeholder boxes. The Android APK button is a "Coming soon" placeholder.

## Messages

Direct and group chats over WebSockets (`/ws`, same server and URL, so no extra setup on Render). Text only: no photos, videos or files.

- Search people by name or school ID. Messages can be edited, deleted (unsent for everyone) and reacted to. Newest messages are at the bottom and older ones load as you scroll up.
- Group chats work by invitation: invited people accept or reject first.
- Deleting a conversation only removes it from your side.
- Settings > Messages privacy: turn off messages from students. Employees and admins can still message you, and students see that you are not accepting messages.
- Admins and the superadmin can open every conversation (Messages > All conversations), including deleted and edited messages. Users are warned about this.
- Admins and the superadmin can message any user. Their chats are pinned at the top of the user's list, and users can't delete, archive or leave them (only staff can; the superadmin can also erase a conversation from the database).
- Groups show who joined, declined or left. The group info button lists every member and their status.
- Chats can be archived or muted. Timestamps show when a message is tapped, and always on the latest one. There is a typing indicator and a "Sending…" state while a message is on its way.
- Active/offline badges come from open sessions.

## Admin ID cards

Admins can have an ID card and their own attendance (Dashboard, My Attendance). Only the superadmin can register, renew or remove an admin's card. Card numbers are shown only on admin and superadmin pages.

## Data

Settings > Data export and import. Users and attendance export as JSON, CSV or PDF. A full backup (users, attendance, terms) exports as JSON, and the same file can be imported into another CampusCheck system. Password hashes are only included when the superadmin opts in.

## Notes

- Sign-in activity records device and IP. Location uses a free IP lookup (ip-api.com) in the background and is blank if it is unreachable.
- The email notification switch saves the preference. Sending email needs an SMTP service, which is not set up yet.
