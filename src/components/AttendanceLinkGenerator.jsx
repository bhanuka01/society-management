import { useRef, useState } from "react";
import { Check, Copy, Link2, X } from "lucide-react";
import { supabase } from "../supabaseClient";
import { attendanceLinkPrefix, contributionLinkPrefix, formatExpiration } from "../lib/attendanceLink";
import { Input } from "./ui/input";

function localDateTime(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function AttendanceLinkGenerator({ event, contribution = false }) {
  const title = contribution ? "Generate Contribution Link" : "Generate Attendance Link";
  const prefix = contribution ? contributionLinkPrefix : attendanceLinkPrefix;
  const dialog = useRef(null);
  const linkField = useRef(null);
  const [expiration, setExpiration] = useState("");
  const [link, setLink] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  function resetForm() {
    setExpiration(localDateTime(new Date(Date.now() + (contribution ? 86400000 : 3600000))));
    setLink(null);
    setError("");
    setCopied(false);
  }

  async function generate(e) {
    e.preventDefault();
    const expires = new Date(expiration);
    if (!(expires.getTime() > Date.now()) || localDateTime(expires) !== expiration) {
      setError("Choose a valid future date and time.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { data, error } = await supabase.rpc(contribution ? "generate_contribution_link" : "generate_attendance_link", {
        p_event_id: event.event_id,
        p_expires_at: expires.toISOString(),
      });
      if (error || !data?.token) throw error;
      setLink({
        url: `${window.location.origin}/${prefix}${data.token}`,
        expiresAt: data.expires_at,
      });
    } catch (err) {
      setError(err?.code === "PGRST202"
        ? `Run ${contribution ? "contribution" : "attendance"}-links-setup.sql in Supabase first.`
        : err?.message || "Could not generate a link. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    setError("");
    if (Date.parse(link.expiresAt) <= Date.now()) {
      setError("This link has expired. Generate a new link to share.");
      return;
    }
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      linkField.current?.select();
      setError("Copy the selected link manually.");
    }
  }

  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => {
        if (!link || Date.parse(link.expiresAt) <= Date.now()) resetForm();
        setCopied(false);
        setError("");
        dialog.current.showModal();
      }}>
        <Link2 size={16} aria-hidden="true" /> {title}
      </button>
      <dialog ref={dialog} className="card attendance-link-dialog" aria-labelledby="link-title">
        <div className="flex items-center justify-between gap-3">
          <h2 id="link-title" className="text-lg font-semibold">{title}</h2>
          <button type="button" aria-label="Close" className="btn btn-ghost btn-sm" onClick={() => dialog.current.close()}>
            <X size={16} />
          </button>
        </div>
        <p className="mt-2 break-words font-medium">{event.name}</p>
        <p className="text-sm text-[var(--text2)]">{[event.date, event.time].filter(Boolean).join(" · ")}</p>
        {link ? (
          <div className="mt-5 flex flex-col gap-3">
            <div className="form-group">
              <label htmlFor="attendance-url">Share with members</label>
              <Input id="attendance-url" ref={linkField} type="url" readOnly value={link.url} onFocus={e => e.target.select()} />
            </div>
            <p className="text-sm text-[var(--text2)]">Expires {formatExpiration(link.expiresAt)} (local time)</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={resetForm}>New link</button>
              <button type="button" className="btn btn-primary" onClick={copyLink} aria-live="polite">
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
          </div>
        ) : (
          <form className="mt-5 flex flex-col gap-4" onSubmit={generate}>
            <div className="form-group">
              <label htmlFor="link-expiration">Expires at ({Intl.DateTimeFormat().resolvedOptions().timeZone})</label>
              <Input id="link-expiration" type="datetime-local" required disabled={busy}
                min={localDateTime(new Date())} value={expiration}
                onChange={e => { setExpiration(e.target.value); setError(""); }} />
            </div>
            <p className="text-sm text-[var(--text2)]">
              {contribution
                ? "Members submit their position and contribution for review. Approval adds them to the committee."
                : "Members sign in to mark themselves present. No CSV is needed."} Earlier links stay valid until they expire.
            </p>
            <button type="submit" className="btn btn-primary justify-center" disabled={busy}>
              {busy ? "Generating…" : "Generate link"}
            </button>
          </form>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-[var(--red)]">{error}</p>}
      </dialog>
    </>
  );
}
