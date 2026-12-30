# Presentation plan (about 5 minutes)

**Before you start:** log in as the doctor, go to Settings > Reset demo data. Click once inside each screen so sound can play.

| Time | Show | Say |
|---|---|---|
| 0:00 | Landing page. Press the SOS button in the preview | The problem: in an emergency, time is lost finding numbers, explaining twice and searching for records |
| 0:30 | Patient tab: dashboard, medicine countdown, medical history | Between emergencies, it is a daily health companion |
| 1:15 | Patient: press **SOS**, choose Breathing difficulty, Severe distress, send | The patient sees it is a simulated alert, and where to call in a real one |
| 1:40 | Doctor tab: the case is already on the board | No refresh. This is Socket.IO |
| 2:00 | Open the case: history, reasons for the priority, confirm | The rules are visible, and a person makes the decision |
| 2:30 | Assign Dr. Arjun Nair with an estimate, then switch to the patient tab | The patient sees who is coming, and that the time is an estimate |
| 3:00 | Move through the statuses, resolve with a note | The full loop, with every step timed |
| 3:30 | Patient Management: search "Suresh" | This patient did not share records. Emergency access needs a reason, is logged, and the patient is told |
| 4:00 | Certificate: fill in, preview, download | Marked SAMPLE. The doctor's identity comes from the login, so it cannot be faked in the form |
| 4:30 | Mr. John: "Show me pending emergency cases." Juli: "I have chest pain" | Neither one diagnoses. Juli's safety reply does not depend on any AI service |

Short on time? Use `/simulation` and press **Play the full workflow**.

## Questions judges may ask

**Is the AI real?** Say it as it is on the day. Without a key the replies are prepared, and the screen says so. The connection to an AI service is built: add a key in `server/.env`. Patient facts are read from the database, not written by the AI.

**How do you decide priority?** Fixed rules in `server/src/triage.js`: emergency type, reported condition, key words, age and heart or lung conditions. The highest match wins. It cannot understand "no chest pain", so it leans towards a higher level. It is not validated, which is why staff must confirm it.

**How is patient data protected?** Hashed passwords, signed logins that expire after 8 hours, permission checks on the server for every request, patient consent, and an audit log. It has not had a professional security review, and it is not certified for real medical data.

**How does real-time sync work?** The server sends only "emergencies changed" over the socket. Each screen then reads the data again through the normal permission check, so no medical data goes over the socket except the person's own notifications.

**What would you need for real use?** Clinical validation of the triage rules, integration with hospital systems and ambulance services, SMS and phone alerts, a security audit, and compliance with India's Digital Personal Data Protection Act and health data standards.
