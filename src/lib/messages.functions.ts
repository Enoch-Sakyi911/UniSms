import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { messageSchema } from "./schemas";

export const sendMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => messageSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const status = data.scheduled_for ? "scheduled" : "sent";

    // Fetch students
    const { data: students, error: sErr } = await supabase
      .from("students")
      .select("id, index_number, phone_number")
      .in("id", data.recipient_ids);
    if (sErr) throw new Error(sErr.message);
    if (!students || students.length === 0) throw new Error("No valid recipients");

    const { data: msg, error: mErr } = await supabase
      .from("messages")
      .insert({
        sender_id: userId,
        body: data.body,
        is_emergency: data.is_emergency,
        scheduled_for: data.scheduled_for ?? null,
        recipient_count: students.length,
        status,
      })
      .select()
      .single();
    if (mErr) throw new Error(mErr.message);

    const recipients = students.map((s) => ({
      message_id: msg.id,
      student_id: s.id,
      student_index_number: s.index_number,
      student_phone: s.phone_number,
      delivery_status: status === "scheduled" ? "pending" : "sent",
    }));
    const { error: rErr } = await supabase.from("message_recipients").insert(recipients);
    if (rErr) throw new Error(rErr.message);

    // SMS stub — log only
    console.log(`[SMS STUB] ${status} ${data.is_emergency ? "EMERGENCY " : ""}message to ${students.length} students: ${data.body.slice(0, 80)}`);

    return { ok: true, message_id: msg.id, count: students.length };
  });

export const listMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("messages")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const dashboardStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const [s, m, e, sc] = await Promise.all([
      supabase.from("students").select("id", { count: "exact", head: true }),
      supabase.from("messages").select("id", { count: "exact", head: true }).eq("status", "sent"),
      supabase.from("messages").select("id", { count: "exact", head: true }).eq("is_emergency", true),
      supabase.from("messages").select("id", { count: "exact", head: true }).eq("status", "scheduled"),
    ]);
    return {
      students: s.count ?? 0,
      messagesSent: m.count ?? 0,
      emergencies: e.count ?? 0,
      scheduled: sc.count ?? 0,
    };
  });