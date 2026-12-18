export async function addMissingAttendance(client, eventId) {
  const { data: members, error } = await client
    .from("members")
    .select("st_id")
    .lte("level", 4);
  if (error) throw error;
  if (!members.length) return 0;

  // Skip conflicts in Postgres so even a concurrent check-in cannot be reset.
  const { count, error: insertError } = await client.from("attendance").upsert(
    members.map(({ st_id }) => ({ st_id, event_id: eventId, attend: "NO" })),
    { onConflict: "st_id,event_id", ignoreDuplicates: true, count: "exact" }
  );
  if (insertError) throw insertError;
  return count;
}
