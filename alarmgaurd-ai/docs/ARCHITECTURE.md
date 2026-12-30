# How the project is built

```
client/                      React website
  src/lib/                   API client, live data hook, dose schedule, PDF, brand settings
  src/context/AppContext     Login state and pop-up messages
  src/components/            Shared parts: layout, chat, SOS form, records, status tracker
  src/pages/patient/         Patient pages
  src/pages/doctor/          Doctor pages
  src/pages/                 Landing, login, registration, settings, simulation
  dist/                      Built website served by "npm start"
server/
  src/index.js, app.js       Start-up, security headers, routes
  src/db.js                  Storage: file by default, MongoDB when configured
  src/seed.js                Fictional sample data
  src/auth.js, access.js     Who is logged in, and who may open which record
  src/triage.js              Priority rules
  src/realtime.js            Socket.IO
  src/ai/                    Juli, Mr. John, AI connection, health glossary
  src/routes/                API endpoints
  tests/api.test.js          Automated tests
```

## One SOS, step by step

1. `SosModal.jsx` sends `POST /api/emergencies`.
2. The server checks the login and the form, runs `suggestPriority()`, saves the case, writes the audit log and notifies staff.
3. `sync()` tells the staff room, and this patient, that "emergencies" changed.
4. `useResource('/emergencies', ['emergencies'])` on each open screen reads the list again.
5. Staff actions (`/priority`, `/assign`, `/eta`, `/status`) follow the same path back to the patient.

A case only moves forward through the seven statuses. A doctor must be assigned before "Doctor on the Way", and resolving needs a closing note.

## Who can open a patient's record

The patient; the primary doctor; all staff if the patient shares records; all staff while the patient has an open emergency; or a staff member who used emergency access (reason required, 1 hour, logged, patient notified). Nurses can manage emergencies but cannot add medicines or issue certificates.

## Main API endpoints

| Method and path | Who | Purpose |
|---|---|---|
| POST /api/auth/login, /auth/register/patient, /auth/register/staff | Anyone | Accounts |
| GET /api/patients | Staff | Directory |
| GET /api/patients/:id/record | Patient or permitted staff | Full record |
| POST /api/patients/:id/history, /medicines, /reports | Patient or permitted staff | Add to the record |
| POST /api/patients/:id/emergency-access | Staff | Open a private record with a reason |
| POST /api/emergencies | Patient | Send SOS |
| PATCH /api/emergencies/:id/priority, /status, /eta | Staff | Manage a case |
| POST /api/emergencies/:id/assign | Staff | Assign a doctor |
| POST /api/certificates | Doctor | Issue a certificate |
| POST /api/chat/juli, /api/chat/john | Patient, staff | Assistants |

## Known limits

- One server process only. `db.js` keeps data in memory and saves every change, so running several copies would need direct database reads.
- With MongoDB, uploaded report files still go to `server/data/uploads`. A host that clears its disk on restart will lose them.
- Reminders need the website open. Closed-browser reminders would need a push service.

## Rename the product

Change `client/src/lib/brand.js`, the title in `client/index.html`, and the names in `server/src/seed.js` and `server/src/ai/`. Then run `npm run build` and reset the demo data.
