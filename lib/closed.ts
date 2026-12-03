import { emptyJobRoutes, isDatedJobRef, stableSlugForDatedRef, type JobRoutes } from "./job-url";
import type { Job } from "./types";

export function closedReferencenumbers(jobs: Job[]): string[] {
  const ids = new Set<string>();
  for (const job of jobs) {
    if (job.status !== "closed") continue;
    ids.add(job.referencenumber);
    if (job.slug) ids.add(job.slug);
  }
  return [...ids].sort((a, b) => a.localeCompare(b, "en"));
}

export function decodeReferencenumber(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function jobIdFromPath(pathname: string): string | undefined {
  const match = pathname.match(/^\/(HTL-[^/]+)$/);
  if (!match) return undefined;
  return decodeReferencenumber(match[1] ?? "");
}

function closedRewritePath(ref: string, search: string): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  params.set("__closed", "1");
  return `/closed/${encodeURIComponent(ref)}?${params.toString()}`;
}

/** 301 target slug for a dated URL, or undefined when this request is not a live dated job. */
export function datedJobRedirect(pathname: string, routes: JobRoutes): string | undefined {
  const ref = jobIdFromPath(pathname);
  if (!ref) return undefined;
  const slug = stableSlugForDatedRef(ref, routes);
  if (!slug || slug === ref) return undefined;
  return `/${encodeURIComponent(slug)}`;
}

/** Closed job rewrite path, or null when this request should pass through. */
export function closedJobRewrite(
  pathname: string,
  search: string,
  closed: ReadonlySet<string>,
  routes: JobRoutes = emptyJobRoutes(),
): string | null {
  const ref = jobIdFromPath(pathname);
  if (!ref) return null;
  if (stableSlugForDatedRef(ref, routes)) return null;
  if (isDatedJobRef(ref) || closed.has(ref)) {
    return closedRewritePath(ref, search);
  }
  return null;
}
