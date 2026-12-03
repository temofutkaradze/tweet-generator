import type { TweetProject } from "@/lib/model";

const KEY = "postcraft-brand";

export function saveBrand(project: TweetProject): boolean {
  const { watermark, watermarkCorner } = project.appearance;
  try { localStorage.setItem(KEY, JSON.stringify({ profile: project.profile, watermark, watermarkCorner })); return true; }
  catch { return false; }
}

export function withBrand(project: TweetProject): TweetProject {
  try {
    const stored = localStorage.getItem(KEY);
    if (!stored) return project;
    const { profile, watermark, watermarkCorner } = JSON.parse(stored);
    return { ...project, profile: { ...project.profile, ...profile }, appearance: { ...project.appearance, watermark, watermarkCorner } };
  } catch { return project; }
}
