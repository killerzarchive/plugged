// Cause tag names are stored dash-separated (e.g. "Latino-owned") — no
// spaces — so names stay consistent no matter who types them in.

/** Applied live to a "new tag" text input — spaces become dashes as you type. */
export function sanitizeTagInput(text: string): string {
  return text.replace(/\s+/g, "-");
}

/** Applied wherever a tag name is displayed — dashes read back as spaces. */
export function formatTagLabel(name: string): string {
  return name.replace(/-/g, " ");
}
