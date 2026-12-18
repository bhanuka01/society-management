import { useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, Clock, UserCheck } from "lucide-react";
import { supabase } from "../supabaseClient";
import { formatExpiration } from "../lib/attendanceLink";

import { STANDARD_OC_POSITIONS, parsePositionsList } from "../lib/ocPositions";

const contributionMessages = {
  expired: "This contribution link has expired. Ask the organizer for a new link.",
  invalid: "This contribution link is invalid. Check with the organizer.",
  member_required: "Sign in with an approved account linked to a society member.",
  pending: "Contribution submitted. It’s waiting for review.",
  approved: "Contribution approved. You’ve been added to the organizing committee.",
  rejected: "Your contribution was declined. Contact the organizer if you have questions.",
};

function ContributionForm({ event, busy, submit }) {
  const [position, setPosition] = useState("");
  const [other, setOther] = useState("");
  const [details, setDetails] = useState("");
  const positions = [...new Set([...parsePositionsList(event.available_oc_positions),
    ...STANDARD_OC_POSITIONS, "Committee Member", "Volunteer"])]
    .filter(value => typeof value === "string" && value.trim() && value.length <= 100);
  const title = position === "__other" ? other.trim() : position;
  return (
    <form className="flex flex-col gap-4" onSubmit={e => {
      e.preventDefault();
      submit({ p_position: title, p_details: details.trim() });
    }}>
      <div className="form-group">
        <label htmlFor="position">Position Title</label>
        <select id="position" required value={position} onChange={e => setPosition(e.target.value)}>
          <option value="">Choose your position</option>
          {positions.map(value => <option key={value}>{value}</option>)}
          <option value="__other">Other (enter a title)</option>
        </select>
        {position === "__other" && <input required aria-label="Other position title" placeholder="Your position title"
          maxLength={100} value={other} onChange={e => setOther(e.target.value)} />}
      </div>
      <div className="form-group">
        <label htmlFor="details">Contribution details</label>
        <textarea id="details" rows={4} required maxLength={500} placeholder="Briefly describe what you did for the event."
          value={details} onChange={e => setDetails(e.target.value)} />
        <small>{details.length}/500 · One submission per event</small>
      </div>
      <button className="btn btn-primary justify-center min-h-11" disabled={busy || !title || !details.trim()}>
        {busy ? "Submitting…" : "Submit for review"}
      </button>
    </form>
  );
}

const attendanceMessages = {
  expired: "This attendance link has expired. Ask the host for a new link.",
  invalid: "This attendance link is invalid. Check the link with the host.",
  member_required: "You need an approved account linked to a society member to mark attendance.",
  recorded: "Attendance recorded. You’re marked present.",
  already_present: "You’re already marked present for this event.",
};

async function requestEventLink(token, contribution, submission) {
  if (contribution) {
    const { data, error } = await supabase.rpc("event_contribution", { p_token: token, ...submission });
    if (error || !data?.status) throw error;
    return data;
  }
  const { data, error } = await supabase.rpc("check_in_with_attendance_link", {
    p_token: token, p_mark_present: !!submission,
  });
  if (error || !data?.status) throw error;
  return data;
}

export default function AttendanceLink({ token, theme, contribution }) {
  const messages = contribution ? contributionMessages : attendanceMessages;
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const { event, status, st_id: studentId } = result || {};
  const present = status === "recorded" || status === "already_present";

  useEffect(() => {
    let active = true;
    requestEventLink(token, contribution).then(
      data => { if (active) setResult(data); },
      () => { if (active) setFailed(true); }
    );
    return () => { active = false; };
  }, [token, contribution]);

  // Use the server's remaining time even if the member's clock is off.
  useEffect(() => {
    if (status !== "ready") return;
    const deadline = Date.now() + Date.parse(event.expires_at) - Date.parse(result.server_time);
    let timer;
    function scheduleExpiry() {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        setResult(current => current === result ? { status: "expired" } : current);
      } else {
        timer = setTimeout(scheduleExpiry, Math.min(remaining, 2147483647));
      }
    }
    scheduleExpiry();
    return () => clearTimeout(timer);
  }, [result, status, event]);

  async function submit(submission) {
    setSubmitting(true);
    setFailed(false);
    try {
      setResult(await requestEventLink(token, contribution, submission));
    } catch {
      setFailed(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg2)] text-[var(--text)]">
      <section className="card w-full min-w-0 max-w-md flex flex-col gap-5 break-words">
        <div className="flex items-center gap-2 text-sm text-[var(--text2)]">
          <img src={theme === "dark" ? "/logo_trans_light.png" : "/logo_trans_dark.png"} width="28" height="28" alt="" />
          ADSS Ruhuna · Event {contribution ? "contribution" : "attendance"}
        </div>
        {event && (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="text-2xl font-semibold">{event.name}</h1>
              <p className="flex items-center gap-2 text-sm text-[var(--text2)]">
                <CalendarDays size={16} /> {[event.date, event.time].filter(Boolean).join(" · ")}
              </p>
              {event.description && <p className="text-sm whitespace-pre-wrap">{event.description}</p>}
            </div>
            <div className="flex flex-col gap-2 text-sm">
              <p className="flex items-center gap-2"><UserCheck size={16} /> Signed in as {studentId}</p>
              {status === "ready" && (
                <p className="flex items-center gap-2 text-[var(--text2)]">
                  <Clock size={16} /> Expires {formatExpiration(event.expires_at)} (local time)
                </p>
              )}
            </div>
          </>
        )}
        <div role="status" className="flex flex-col gap-3">
          {!result && !failed && <p>Checking link…</p>}
          {messages[status] && (
            <p className="flex items-center gap-2">
              {present && <CheckCircle2 size={20} color="var(--green)" className="shrink-0" />}
              {messages[status]}
            </p>
          )}
          {failed && (!status || status === "ready") && (
            <p>Couldn’t confirm your status. Please try again.</p>
          )}
          {failed && !result && <button className="btn btn-ghost justify-center" onClick={() => window.location.reload()}>Try again</button>}
          {contribution && result?.position && (
            <div className="whitespace-pre-wrap text-sm"><strong>{result.position}</strong><p>{result.details}</p></div>
          )}
          {status === "ready" && contribution && <ContributionForm event={event} busy={submitting} submit={submit} />}
          {status === "ready" && !contribution && (
            <button className="btn btn-primary justify-center min-h-11" disabled={submitting} onClick={() => submit(true)}>
              {submitting ? "Marking present…" : "Mark Present"}
            </button>
          )}
        </div>
        <a className="self-center text-sm text-[var(--sb-accent)] hover:underline" href="/">Back to portal</a>
      </section>
    </main>
  );
}
