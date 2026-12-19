import { TAG_COLORS } from "./constants";
import { lucideIcon } from "./icons";
import type { NamedColor } from "./types";

/*
 * A new course gets an icon and a color that fit, so not every course is the same blue book. The icon comes from
 * words in the name (English and Dutch); the color is one your other courses use least. You can still change both.
 */

// First match wins, so more specific words come first.
const RULES: [RegExp, string][] = [
  [/vhdl|fpga|digita(al|l) ontwerp|chip|processor|hardware|embedded/, "cpu"],
  [/transmissi|telecom|signa(al|l)|antenn|wireless|draadloos|radio|rf\b/, "radio"],
  [/elektr|electr|circuit|schakeling|elektronica|electronics/, "zap"],
  [/netwerk|network|internet/, "network"],
  [/programm|software|coding|code|python|java|c\+\+|informatica|computer ?science|algoritm/, "code"],
  [/data(base|bank)|sql|big data/, "database"],
  [/machine learning|artifici|\bai\b|neura/, "brain-circuit"],
  [/wiskunde|math|algebra|analyse|calculus|lineair|linear|statist|kans|probab/, "sigma"],
  [/fysica|physic|natuurkunde|mechani|thermo/, "atom"],
  [/chemie|chemi|scheikunde/, "flask-conical"],
  [/biolog|genet|cel\b|cell/, "dna"],
  [/geneesk|medic|anatom|fysiolog|physiolog|verpleeg|nursing|gezondheid|health/, "stethoscope"],
  [/psycholog/, "brain"],
  [/filosof|philosoph|ethi/, "lamp"],
  [/economi|finan|boekhoud|accounting|bedrijfs|business|marketing|management/, "chart-line"],
  [/recht|law\b|legal|juridisch/, "scale"],
  [/geschied|histor/, "landmark"],
  [/aardrijk|geograf|geograph|klimaat|climate|globa|duurzaam|sustain|milieu|environment|uitdaging/, "earth"],
  [
    /taal|language|engels|english|frans|french|duits|german|spaans|spanish|nederlands|dutch|literat|linguist/,
    "languages",
  ],
  [/kunst|\bart\b|design|ontwerp|tekenen|drawing/, "palette"],
  [/muziek|music/, "piano"],
  [/sport|lichamelijke|physical education/, "dumbbell"],
  [/architect|bouwkunde|construct|civiel|civil/, "building"],
  [/energie|energy|power/, "battery-charging"],
  [/communic|presentat|media|journal/, "megaphone"],
  [/onderzoek|research|thesis|masterproef|bachelorproef|project/, "microscope"],
  [/sociolog|sociaal|social|maatschappij|society|politic|politiek/, "users"],
  [/religi|godsdienst|theolog/, "church"],
  [/labo|lab\b|practicum/, "test-tube"],
];
// When no word matches: still varied, and the same name always gets the same one.
const FALLBACK = ["book-open", "notebook-pen", "graduation-cap", "library", "lightbulb", "pencil", "puzzle", "rocket"];

function hash(s: string) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h);
}

/** An icon name (Lucide) that fits the course name. */
export function suggestIconName(name: string): string {
  const n = name.toLowerCase();
  for (const [re, icon] of RULES) if (re.test(n)) return icon;
  return FALLBACK[hash(n.trim()) % FALLBACK.length];
}

/** The color your other courses use least (gray left out: it looks like no color). */
export function suggestColor(name: string, used: (string | null | undefined)[]): NamedColor {
  const choices = TAG_COLORS.filter((c) => c !== "gray");
  const count = (c: string) => used.filter((u) => u === c).length;
  const least = Math.min(...choices.map(count));
  const best = choices.filter((c) => count(c) === least);
  return best[hash(name.toLowerCase().trim()) % best.length];
}

/** Icon string and color for a new course. */
export function suggestCourseLook(name: string, used: (string | null | undefined)[]) {
  const color = suggestColor(name, used);
  return { icon: lucideIcon(suggestIconName(name), color), color };
}
