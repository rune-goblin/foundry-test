export const FLAG = "guided-test";

/** "2b": the step's group by number and its place in the group by letter. */
export function stepLabel(steps, index) {
  const groups = [...new Set(steps.map(s => s.group))];
  const group = steps[index].group;
  const place = steps.slice(0, index).filter(s => s.group === group).length;
  return `${groups.indexOf(group) + 1}${String.fromCharCode(97 + place)}`;
}

export function tally(steps, results = {}) {
  const answers = steps.map((s, i) => results[i]);
  return { total: answers.length, done: answers.filter(Boolean).length, failed: answers.filter(r => r === "fail").length };
}

/** "penumbra.spot.enabled" → ["penumbra", "spot.enabled"]: a setting key names its module first. */
export function splitKey(key) {
  const at = key.indexOf(".");
  if (at < 1 || at === key.length - 1) throw new Error(`setting "${key}" names no module: write it as module.key`);
  return [key.slice(0, at), key.slice(at + 1)];
}

const text = value => (value !== null && typeof value === "object" ? JSON.stringify(value) : String(value));

/** The panel's state rows: top-level values, then each group's entries. API call results stay in the copied report. */
export function stateRows({ calls, ...state }) {
  return Object.entries(state).flatMap(([key, value]) => (value !== null && typeof value === "object"
    ? Object.entries(value).map(([inner, v]) => [inner, text(v)])
    : [[key, text(value)]]));
}

/** A command's value as the panel shows it: text as it is, anything else as indented JSON. */
export const shown = value => (typeof value === "string" ? value : JSON.stringify(value, null, 2) ?? String(value));
