"use server";

import { DeadLinkError, fetchPageMeta } from "@/lib/fetch-meta";
import { lookupSchoolDomain } from "@/lib/school-domain";
import { getServerClient } from "@/lib/supabase/server";
import { SIM_COLUMNS, type Sim } from "@/lib/types";
import { cleanHandle, guessSchool, normalizeUrl } from "@/lib/url";

export type PreviewResult =
  | { ok: true; url: string; title: string | null; school: string; handle: string | null; duplicate: boolean }
  | { ok: false; error: string };

export type SubmitResult =
  | { ok: true; sim: Sim }
  | { ok: false; error: string; field?: "url" | "school" | "handle" | "auth" };

function message(e: unknown) {
  if (e instanceof DeadLinkError) return e.message;
  if (e instanceof Error && e.message.length < 120) return e.message;
  return "Something went wrong. Try again.";
}

async function existing(urls: string[]) {
  const supabase = await getServerClient();
  if (!supabase) return false;
  const { data } = await supabase.from("sims").select("id").in("url", [...new Set(urls)]).limit(1);
  return (data?.length ?? 0) > 0;
}

/** Called as soon as a URL is pasted: prefill school and handle. */
export async function previewSim(input: string): Promise<PreviewResult> {
  try {
    const meta = await fetchPageMeta(input);
    return {
      ok: true,
      url: meta.finalUrl,
      title: meta.title,
      school: guessSchool(meta.title, meta.finalUrl),
      handle: meta.handle,
      duplicate: await existing([normalizeUrl(input), meta.finalUrl]),
    };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

export async function submitSim(input: { url: string; school: string; handle: string }): Promise<SubmitResult> {
  const supabase = await getServerClient();
  if (!supabase) return { ok: false, error: "The board isn't connected to a database yet." };

  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Sign in to submit.", field: "auth" };

  const school = input.school.trim().replace(/\s+/g, " ");
  if (school.length < 2 || school.length > 80) return { ok: false, error: "Add the school's name.", field: "school" };

  const rawHandle = input.handle.trim();
  const handle = rawHandle ? cleanHandle(rawHandle) : null;
  if (rawHandle && !handle) return { ok: false, error: "Handles are letters, numbers and _, up to 15.", field: "handle" };

  let normalized: string;
  try {
    normalized = normalizeUrl(input.url);
  } catch (e) {
    return { ok: false, error: message(e), field: "url" };
  }
  if (await existing([normalized])) return { ok: false, error: "That sim is already on the board.", field: "url" };

  let meta;
  try {
    meta = await fetchPageMeta(normalized);
  } catch (e) {
    return { ok: false, error: message(e), field: "url" };
  }
  if (meta.finalUrl !== normalized && (await existing([meta.finalUrl]))) {
    return { ok: false, error: "That sim is already on the board.", field: "url" };
  }

  const school_domain = await lookupSchoolDomain(school).catch(() => null);
  const { data, error } = await supabase
    .from("sims")
    .insert({ school, url: meta.finalUrl, creator_handle: handle, title: meta.title, og_image: meta.ogImage, school_domain })
    .select(SIM_COLUMNS)
    .single();

  if (error) {
    if (error.code === "23505") return { ok: false, error: "That sim is already on the board.", field: "url" };
    console.error("submitSim insert failed", error);
    return { ok: false, error: "Couldn't save it. Try again." };
  }
  return { ok: true, sim: data as Sim };
}
