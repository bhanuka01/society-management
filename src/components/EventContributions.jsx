import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { ExternalLink, X } from "lucide-react";
import { supabase } from "../supabaseClient";
import StudentProfileModal from "./StudentProfileModal";
import AttendanceLinkGenerator from "./AttendanceLinkGenerator";
import { normalizeFunctionName } from "./PlacementQuestionnaire";

function memberFunctionId(name, functions) {
  const target = normalizeFunctionName(name).toLowerCase();
  if (!target || target === "pending review") return "";
  return functions.find(f => normalizeFunctionName(f.function_name).toLowerCase() === target)?.id ?? "";
}

export default function EventContributions({ event, functions, onApproved }) {
  const dialog = useRef(null);
  const profileDialog = useRef(null);
  const [profileId, setProfileId] = useState(null);
  const closeProfile = useCallback(() => profileDialog.current?.close(), []);
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useLayoutEffect(() => {
    if (profileId) profileDialog.current.showModal();
  }, [profileId]);

  async function refresh() {
    setBusy(true);
    setError("");
    const { data, error } = await supabase.rpc("list_event_contributions", { p_event_id: event.event_id });
    // Check the full event roster, independent of the Committee table's filters and page.
    const contributors = (data || []).filter(row => row.status !== "rejected");
    const membersById = new Map();
    for (let i = 0; i < contributors.length; i += 100) {
      const ids = contributors.slice(i, i + 100).map(row => row.st_id);
      const { data: members, error: lookupError } = await supabase.from("members")
        .select("st_id, member_function, oc(function_id)")
        .eq("oc.event_id", event.event_id)
        .eq("oc.apply_status", "Accept")
        .in("st_id", ids);
      if (lookupError) {
        setError("Couldn’t load committee assignments. Refresh to try again.");
        break;
      }
      for (const member of members) membersById.set(member.st_id, member);
    }
    setRows((data || [])
      .filter(row => row.status !== "approved" ||
        membersById.get(row.st_id)?.oc?.some(entry => entry.function_id === row.function_id))
      .map(row => ({ ...row, memberFunction: membersById.get(row.st_id)?.member_function })));
    if (error) setError(error.code === "PGRST202"
      ? "Run contribution-links-setup.sql in Supabase first." : error.message);
    setBusy(false);
  }

  async function removeRejected(row) {
    if (!window.confirm(`Remove the rejected contribution from ${row.name || row.st_id}? They can submit again using a valid link.`)) return;
    setBusy(true);
    setError("");
    const { error } = await supabase.rpc("remove_rejected_contribution", {
      p_event_id: event.event_id, p_st_id: row.st_id, p_submitted_at: row.submitted_at,
    });
    if (error) {
      setError(error.code === "PGRST202"
        ? "Run the updated contribution-links-setup.sql in Supabase first." : error.message);
      setBusy(false);
      return;
    }
    await refresh();
  }

  async function review(row, approve, functionId) {
    setBusy(true);
    setError("");
    const { error } = await supabase.rpc("review_event_contribution", {
      p_event_id: event.event_id, p_st_id: row.st_id,
      p_approve: approve, p_function_id: functionId || null,
    });
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    if (approve) onApproved();
    await refresh();
  }

  return (
    <>
      <AttendanceLinkGenerator event={event} contribution />
      <button type="button" className="btn btn-ghost" onClick={() => {
        setRows([]);
        dialog.current.showModal();
        refresh();
      }}>Review contributions</button>
      <dialog ref={dialog} className="card attendance-link-dialog" style={{ width: "min(600px, 94vw)" }}
        aria-labelledby="review-contributions">
        <div className="flex items-center justify-between gap-2">
          <h2 id="review-contributions" className="font-semibold text-lg">Event contributions</h2>
          <button className="btn btn-ghost" aria-label="Close" onClick={() => dialog.current.close()} disabled={busy}><X size={16} /></button>
        </div>
        <p className="break-words">{event.name}</p>
        <div className="flex items-center justify-between my-3 text-sm">
          <span>{busy ? "Updating…" : rows.filter(row => row.status === "pending").length + " pending"}</span>
          <button className="btn btn-ghost btn-sm" onClick={refresh} disabled={busy}>Refresh</button>
        </div>
        {error && <p role="alert" className="text-sm text-[var(--red)]">{error}</p>}
        {!busy && !error && !rows.length && <p>No contributions to display.</p>}
        <div className="overflow-y-auto max-h-[55vh]">
          {rows.map(row => {
            const functionId = memberFunctionId(row.memberFunction, functions);
            return (
              <article key={row.st_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--border)] py-3 text-sm">
                <div className="min-w-0 flex-[1_1_230px] [overflow-wrap:anywhere]">
                  <div className="flex flex-wrap items-center gap-x-2">
                    <button type="button" aria-haspopup="dialog"
                      className="inline-flex min-w-0 items-center gap-1 text-left font-semibold hover:underline cursor-pointer"
                      onClick={() => setProfileId(row.st_id)}>
                      <span>{row.name || row.st_id}</span>
                      <ExternalLink size={12} aria-hidden="true" className="shrink-0 text-[var(--text2)]" />
                    </button>
                    {row.name && <span className="text-xs text-[var(--text2)]">{row.st_id}</span>}
                  </div>
                  <p className="mt-1 leading-snug">
                    <span className="font-medium">{row.position}</span>
                    <span className="whitespace-pre-wrap text-[var(--text2)]"> · {row.details}</span>
                  </p>
                  {row.status === "pending" && !functionId && !busy && !error && (
                    <p className="mt-1 text-xs text-[var(--text2)]">
                      Assign a matching function in Members before approving.
                    </p>
                  )}
                </div>
                {row.status === "pending" ? (
                  <div className="ml-auto flex items-center gap-2">
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
                      onClick={() => review(row, false)}>Reject</button>
                    <button type="button" className="btn btn-primary btn-sm" disabled={busy || !functionId}
                      onClick={() => review(row, true, functionId)}>Approve</button>
                  </div>
                ) : (
                  <div className="ml-auto flex items-center gap-2">
                    <span className="text-xs font-medium capitalize text-[var(--text2)]">{row.status}</span>
                    {row.status === "rejected" && (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
                        onClick={() => removeRejected(row)}>Remove</button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </dialog>
      {/* Keep the profile above the native review dialog and restore focus on close. */}
      <dialog ref={profileDialog} aria-label="Member information" className="fixed inset-0 m-0 h-full w-full max-h-none max-w-none border-0 bg-transparent p-0 backdrop:bg-transparent"
        onKeyDown={e => { if (e.key === "Escape") e.preventDefault(); }}
        onClose={() => setProfileId(null)}>
        {profileId && <StudentProfileModal stId={profileId} onClose={closeProfile} />}
      </dialog>
    </>
  );
}
