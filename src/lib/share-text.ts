export type ShareLanguage = "en" | "pl";

/** The one source line of a team note, shared by the mail and the copy formats: written by code, never by the model. */
export function withSource(markdown: string, source: { title: string; url: string }, language: ShareLanguage): string {
  const label = language === "pl" ? "Źródło" : "Source";
  const title = source.title.replace(/[\\[\]]/g, "\\$&");
  return `${markdown.replace(/\s+$/, "")}\n\n${label}: [${title}](${source.url})`;
}
