// Compact, topic-chunked & role-aware knowledge base for ADSS Portal Intelligence.
// Instead of sending 33KB (~8,500 tokens) on every request, only the tiny core
// overview + 1–3 relevant topic chunks are injected, cutting prompt tokens ~75-85%
// while improving answer precision.

export interface GuideSection {
  id: string;
  staffOnly?: boolean;
  keywords: RegExp;
  content: string;
}

export const CORE_OVERVIEW = `ADSS Portal: Actuarial & Data Science Society (ADSS), Dept. of Mathematics, Faculty of Science, University of Ruhuna (est. 2024; 200+ undergraduates; primary degree: BSc Hons Financial Mathematics & Industrial Statistics / FMIS).
Website: https://www.math.ruh.ac.lk/adss/ | LinkedIn: https://lk.linkedin.com/company/adssruhuna
Roles: Guest (public landing/events/notices), Member (linked Student ID SC/YYYY/NNNNN; own credentials, attendance, QR check-in, OC apply, letters, messages, public docs), Editor (manage members/events/attendance/OC/notices/letters/docs/broadcasts), Admin (all Editor perms + Sidebar > Access Control + Student Q&A Logs).
Sidebar Navigation:
- Workspace: Dashboard (staff), Notices, My Credentials (members), Messages
- Operations: Events, Attendance, Committee (OC), Letter Requests, Documents
- Directory & Intel: Members (staff), AI Assistant, Access Control (admin only)`;

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'society_info',
    keywords: /adss|society|about|ruhuna|fmis|mission|vision|career|workshop|flagship|program|domain|what is|website|linkedin|contact|feedback/i,
    content: `[ADSS Society Info]
Mission: Bridge university theory and industry practice in actuarial & data science via workshops, career guidance, and networking.
Focus Areas: Data Science, AI/ML, Statistics, Financial Mathematics, Actuarial Science, Business Analytics, Cloud, Python, SQL, Power BI, Capital Markets, Insurance Analytics, Web3.
Flagship Programs: Data Science 360, ProElevate, GitHub & Open Source Projects, PySpark & ML Bootcamp, Insurance Career Insights, LinkedIn & Personal Branding, Alumni Insights, Capital Markets & Acuity, Chain Ceylon, Mini Symposium, Higher Studies Beyond Borders.
Careers Supported: Data Scientist/Analyst, ML/AI Engineer, Business Analyst, BI Developer, Actuary, Risk/Quant/Financial Analyst, Statistician.
Contact/Feedback: Use the contact form on the Society Details / Landing page (sends email to society via Web3Forms).`,
  },
  {
    id: 'auth_registration',
    keywords: /login|log in|sign in|register|registration|sign up|signup|account|pending|rejected|approve|password|invite|role|guest/i,
    content: `[Login & Registration]
Login: Click "Login" (top-right on Landing page) -> select role (Member/Editor/Admin) -> enter email & password.
Member Registration: Click "Register" (when enabled) -> Role: Member -> enter Full Name, optional Profile Picture (auto-resized 500x600), Student ID (format SC/YYYY/NNNNN), Year/Level (1-4), Phone, Member Function (Finance/Marketing/Operations/etc.), Email, Password.
- If email already exists in members DB -> auto-approved.
- Otherwise -> if auto_approve is ON, approved immediately; if OFF, status is "Pending" until staff approves in Sidebar > Members > Pending Review.
Staff (Editor/Admin) Registration: Invite-only. Admin creates invite in Sidebar > Access Control -> staff registers with invited email & role.
Pending/Rejected Screen: Click "Refresh Status" after staff approval, or contact a society admin/editor.`,
  },
  {
    id: 'events_oc',
    keywords: /event|oc|committee|organizing|apply|position|task|deadline|flyer|tally|president/i,
    content: `[Events, OC Applications & Tasks]
View Events: Sidebar > Events (members see their attendance badge per event; guests see public events at /event?id=<event_id>).
Apply to OC (Members): Sidebar > Events -> click "Apply to OC" on an open event (within apply start/end dates) -> select Function & desired OC Position -> Submit (status: Pending -> Accept/Reject).
OC Tasks: Sidebar > OC Tasks (or Committee). OC members view assigned tasks and mark them Completed; OC Presidents & staff create/assign/delete tasks with deadlines.`,
  },
  {
    id: 'attendance_qr',
    keywords: /attend|qr|scan|check.?in|token|expired|present|absent|csv registration/i,
    content: `[Attendance & QR Self Check-In]
Check Own Attendance (Members): Sidebar > My Credentials (shows full event attendance history) or Sidebar > Events.
QR Self Check-In:
1. Coordinator displays time-limited QR code (refreshes every 60s; 2-min validity window) when self_attendance_enabled=true.
2. Scan QR -> opens /scan-attendance?event_id=<id>&token=<token>.
3. Enter Student ID -> Search -> Confirm Attendance (on-the-spot attendees fill a short form).
Troubleshooting "Token Expired": Ask the coordinator to show the refreshed QR code and scan again.`,
  },
  {
    id: 'letters_profile',
    keywords: /letter|certificate|appreciation|credential|my info|profile|edit|photo|linkedin|whatsapp|phone/i,
    content: `[My Credentials & Letter Requests]
View Profile: Sidebar > My Credentials (requires linked Student ID) -> shows photo, Student ID, level, position, function, attendance history, and letter requests.
Edit Profile: Click "Edit Profile" in My Credentials. Editable fields are controlled by staff settings (by default: Profile Photo & LinkedIn URL). Contact staff to update restricted fields.
Request an Official Letter (Members):
1. Go to Sidebar > My Credentials -> Letter Requests section -> click "Request a Letter".
2. Enter Name on Letter, select attended Events, add Additional Details -> Submit Request.
3. Status progresses: not start -> inprogress -> done (or rejected).`,
  },
  {
    id: 'notices_messages_docs',
    keywords: /notice|announcement|message|dm|chat|broadcast|document|doc|file|pdf|budget|handbook|permission|guidance/i,
    content: `[Notices, Messages & Documents]
Notices: Sidebar > Notices (click any card to read Markdown content; public notices shareable at /notice?id=<id>).
Messages: Sidebar > Messages -> read "Announcements (All)" broadcasts or reply to staff DMs. Members can only reply to staff who messaged them first (cannot initiate member-to-member DMs).
Documents: Sidebar > Documents -> members can view documents marked public_to_members (or categories granted to them); officer-restricted files require staff role or explicit category access.`,
  },
  {
    id: 'staff_admin',
    staffOnly: true,
    keywords: /import|csv|export|member|add member|delete|approve|reject|qr|generate|create event|edit event|notice|broadcast|letter|access|invite|promote|setting|toggle|dashboard|view as member|upload|document|restrict/i,
    content: `[Staff & Admin Operations]
Dashboard (Sidebar > Dashboard): Active members (level 1-4), total events, latest event OC & attendance counts, attendance chart, pending letter requests.
Members (Sidebar > Members): Filter Active / Alumni (level >4) / Pending Review. Add/Edit/Delete members via profile modal. Approve/Reject pending registrations in Pending Review tab.
Bulk CSV Import (Members > Import CSV): Drag/drop .csv; auto-detects st_id/name/level/position/function/email/phone/linkedin; choose Upsert or Skip duplicates.
Member Self-Edit Permissions: Members > Edit Settings (gear icon) -> toggle editable fields.
Events (Sidebar > Events): Add/Edit/Delete events (Event ID, Name, Date/Time, OC President, OC apply window, Tally link, Flyer, Is Public, Self-Attendance Enabled).
Attendance (Sidebar > Attendance): Two tabs: Members (manual YES/NO toggle + "Show QR Code" when self_attendance_enabled=true) and CSV Registrations (upload Tally CSV, share volunteer scan URL, Export CSV).
Committee (Sidebar > Committee (OC)): Filter Pending/Accept/Reject, accept/reject applicants, click "Manage Functions" to add sub-teams.
Notices (Sidebar > Notices): Add/Edit/Delete Markdown notices, toggle Is Public, copy public link.
Messages (Sidebar > Messages): Select "Announcements (All)" to broadcast, or search a member to DM.
Letter Requests (Sidebar > Letter Requests): Filter & update statuses (Not Started / In Progress / Done / Rejected) and toggle letter fields.
Documents (Sidebar > Documents): Upload files by category (Events, Budgets, Permissions, Guidance) and set visibility (public_to_members vs officers_only).
Access Control (Admin Only — Sidebar > Access Control): Invite Editor/Admin by email, promote existing users, revoke invites, toggle registration_enabled & registration_auto_approve.
View as Member: Staff toggle at top of app simulates member view.`,
  },
];

/**
 * Selects only the relevant compact guide chunks for a query and user role.
 * Keeps system instructions small (~350-900 tokens vs ~8,500 tokens previously).
 */
export function selectRelevantGuide(query: string, role: string): string {
  const isStaff = role === 'admin' || role === 'editor';
  const q = (query || '').trim();

  const matched = GUIDE_SECTIONS.filter((sec) => {
    if (sec.staffOnly && !isStaff) return false;
    return sec.keywords.test(q);
  });

  // Cap to top 3 matched sections to stay token-lean; fallback to society_info + auth_registration
  const selected =
    matched.length > 0
      ? matched.slice(0, 3)
      : GUIDE_SECTIONS.filter((s) => s.id === 'society_info' || s.id === 'auth_registration');

  return [CORE_OVERVIEW, ...selected.map((s) => s.content)].join('\n\n');
}
