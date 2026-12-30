# AlarmGaurd AI

**Your Life, Our Priority.**

A healthcare management and emergency response web app that connects patients and doctors. When a patient presses SOS, the request appears on the doctor's emergency board at once, and every step the team takes is shown back to the patient live.

> Hackathon prototype. All people and records are fictional. Alerts stay inside this website and do **not** reach real emergency services. The priority suggestion is **not** a clinically validated triage tool. Do not enter real patient data.

## Run it

You need [Node.js](https://nodejs.org) 20.19 or newer (the LTS version is fine). No database is needed.

**Windows:** double-click `START-WINDOWS.bat`
**Mac or Linux:** run `sh start.sh`

Or by hand, in this folder:

```bash
npm install     # first time only, needs internet
npm start
```

Open **http://localhost:4000**

## Demo logins

| Role | Email | Password |
|---|---|---|
| Patient (Ananya Sharma) | patient@alarmgaurd.demo | Patient@123 |
| Doctor (Dr. Meera Krishnan) | doctor@alarmgaurd.demo | Doctor@123 |
| Nurse (Asha Thomas) | nurse@alarmgaurd.demo | Nurse@123 |

Every other sample patient and doctor uses the same password as their role. For example `rajesh@alarmgaurd.demo` / `Patient@123` and `arjun@alarmgaurd.demo` / `Doctor@123`. The access code to register a new doctor is `AG-STAFF-2026`.

Each browser tab keeps its own login, so you can be the patient in one tab and the doctor in another.

**Fastest way to show the workflow:** open http://localhost:4000/simulation and press **Play the full workflow**. See `docs/DEMO-SCRIPT.md` for a 5-minute presentation plan.

## Change the code

```bash
npm run dev     # website on http://localhost:5173, reloads as you edit
npm run build   # rebuild the website that "npm start" serves
npm test        # 12 automated tests, including the full SOS workflow
```

Run `npm run build` after changing anything in `client/`, otherwise `npm start` still shows the old version.

To restore the sample data: Settings > Reset demo data (as doctor or nurse), or stop the server and run `npm run reset-data`.

## Optional settings

Copy `server/.env.example` to `server/.env` and edit it, then restart.

- **MongoDB:** set `MONGODB_URI`. Without it, data is saved in `server/data/db.json`.
- **Real AI for Juli and Mr. John:** set `AI_API_KEY`, `AI_BASE_URL` and `AI_MODEL` for any OpenAI-compatible service. Without a key, both assistants use prepared replies, and the screen says so.
- **Before putting it online:** set your own `JWT_SECRET` and `STAFF_ACCESS_CODE`, and set `DEMO_MODE=false` unless you want visitors to use the demo logins. Remove the sample accounts too: their passwords are printed above and keep working even when `DEMO_MODE=false`.

Never upload `server/.env` to GitHub. It is already in `.gitignore`.

## What is real and what is simulated

| Feature | State |
|---|---|
| Login, registration, roles, permissions | Working |
| Live sync between patient and doctor (Socket.IO) | Working, across tabs and devices on the same server |
| Records, report upload, medicines, appointments, audit log | Working, saved on the server |
| Certificate PDF: preview, download, print | Working, always marked SAMPLE |
| Alert to a hospital or ambulance | Simulated, reaches this website's dashboard only |
| Priority suggestion | Demonstration rules, staff confirm or override |
| Medicine reminders | Work while the website is open in a browser |
| Password reset email | Simulated, the code appears on screen in demo mode |
| Juli and Mr. John | Prepared replies until you add an AI key |

## Technology

React 19, Tailwind CSS 4, Lucide icons, Recharts, jsPDF, Node.js, Express 5, Socket.IO, MongoDB (optional), JWT and bcrypt.

How the code is organised: `docs/ARCHITECTURE.md`.

## Problems

- **"Port 4000 is already in use":** close the other window, or set `PORT=4001` in `server/.env`.
- **`npm` is not recognised:** install Node.js, then open a new terminal.
- **Use another phone or laptop on the same Wi-Fi:** open `http://YOUR-COMPUTER-IP:4000`. "Use my location" and browser notifications need `localhost` or HTTPS, so they do not work this way.
- **No sound:** browsers block sound until you click once on the page.
