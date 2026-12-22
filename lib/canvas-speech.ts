export type AudioMode = "music" | "speech" | "dialogue";

export function dialogueCast(
  script: string,
  voices: string[],
  choices: Map<string, string>,
) {
  const lines = script
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const names = new Set<string>();
  let error = "";
  for (const line of lines) {
    const index = line.indexOf(":");
    const name = line.slice(0, index).trim();
    if (index < 1 || name.length > 48 || !line.slice(index + 1).trim()) {
      error = "Start each line with a speaker name followed by a colon and their words.";
    } else names.add(name);
  }
  if (lines.length > 8) error = "Use up to eight lines per dialogue.";
  else if (!error && names.size < 2)
    error = "Add at least two speakers, one line per reply.";
  const selected = new Set(
    [...names].map((name) => choices.get(name)).filter((v) => v && voices.includes(v)),
  );
  const speakers = [...names].slice(0, 8).map((name) => {
    const chosen = choices.get(name);
    const voice =
      chosen && voices.includes(chosen)
        ? chosen
        : (voices.find((v) => !selected.has(v)) ?? "");
    selected.add(voice);
    return { name, voice };
  });
  if (!error && (selected.has("") || selected.size !== speakers.length))
    error = "Choose a different voice for each speaker.";
  return { speakers, error };
}
