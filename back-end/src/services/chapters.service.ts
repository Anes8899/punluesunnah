// Turns lines of book text into chapters -> sections -> definitions / paragraphs.
// Headings are matched with tashkeel and tatweel removed; stored text keeps them.

// The optional `*Km` fields hold the Khmer translation, added later by an editor.
export type Definition = { term: string; text: string; termKm?: string; textKm?: string };
export type Section = {
  id: string;
  title: string;
  // Text from a trailing "( … )" in the heading, e.g. "ការ… (…)" → note "…"; null when there is none.
  note?: string | null;
  titleKm?: string;
  definitions: Definition[];
  paragraphs: string[];
  paragraphsKm?: string[];
};
export type ChapterData = { title: string; sections: Section[] };

export const stripTashkeel = (s: string) => s.replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, "");

// `\b` doesn't treat Arabic letters as word characters, so headings end at whitespace, a colon or the line end.
const sectionHeading = /^(الفصل|المبحث|المطلب)(?=[\s:：]|$)/;
const ordinals = "اولا|أولا|ثانيا|ثالثا|رابعا|خامسا|سادسا|سابعا|ثامنا|تاسعا|عاشرا";
// Digits may be Western (1), Arabic-Indic (١) or Khmer (១).
const numberedHeading = new RegExp(`^([0-9٠-٩០-៩]+\\s*[-–.)]|(${ordinals})\\s*[:：\\-–]?)`);
// The marker itself ("1.", "١-", "១.", "أولاً:") is dropped from a numbered section's title.
const numberedMarker = /^(?:[0-9٠-٩០-៩]+|\p{L}[\p{L}\p{M}]*)\s*[-–.):：]\s*/u;
// "term: text" where the term is at most five words, e.g. "الطَّهَارَةُ لُغَةً: النَّظَافَةُ".
const definitionLine = /^([^:：]{1,80}?)\s*[:：]\s*(.+)$/;

// A lesson heading as in docs/book-template.docx: "មេរៀនទី១: ចំណងជើង (៤៥ នាទី)" or "សប្តាហ៍ទី១: …".
// The label is dropped, as the .docx import does, so the title is "ចំណងជើង" with the note "៤៥ នាទី".
const lessonLabel = /^(?:មេរៀន|សប្[តដ]ាហ៍)ទី\s*[0-9០-៩]+\s*[:：៖]\s*/;

const sectionTitle = (line: string): string | null => {
  const plain = stripTashkeel(line);
  const lesson = lessonLabel.exec(line);
  if (lesson && line.length > lesson[0].length) return line.slice(lesson[0].length).trim();
  if (sectionHeading.test(plain)) return line;
  if (numberedHeading.test(plain)) return line.replace(numberedMarker, "").trim() || line;
  return null;
};

const asDefinition = (line: string): Definition | null => {
  const match = definitionLine.exec(line);
  if (!match || match[1].trim().split(/\s+/).length > 5) return null;
  return { term: match[1].trim(), text: match[2].trim() };
};

// Splits a trailing note in ASCII or full-width parentheses off a heading:
// "ការ… (…)" → { title: "ការ…", note: "…" }; a heading without one keeps a null note.
export const splitTitle = (s: string): { title: string; note: string | null } => {
  const m = s.match(/^(.*?)\s*[（(]([^）)]*)[）)]\s*$/);
  // A heading that is only "( … )" keeps it as its title rather than ending up untitled.
  return m && m[1].trim() ? { title: m[1].trim(), note: m[2].trim() || null } : { title: s.trim(), note: null };
};

// A line already known to be a section heading, e.g. a Word "Heading 2" from a .docx.
export type HeadingLine = { heading: string };

// Sections of one chapter. Lines before the first section heading go into an untitled section.
// With `detectHeadings: false` only HeadingLine entries start sections; text lines that look like
// headings ("الفصل", "1-", "أولاً:") stay content.
export const parseSections = (
  chapterNumber: number,
  lines: (string | HeadingLine)[],
  { detectHeadings = true }: { detectHeadings?: boolean } = {},
): Section[] => {
  const sections: Section[] = [];
  const start = (heading: string) => {
    const { title, note } = splitTitle(heading);
    const section = { id: `${chapterNumber}.${sections.length + 1}`, title, note, definitions: [], paragraphs: [] };
    sections.push(section);
    return section;
  };
  let current: Section | undefined;
  for (const raw of lines) {
    if (typeof raw !== "string") {
      const heading = raw.heading.trim();
      if (heading) current = start(heading);
      continue;
    }
    const line = raw.trim();
    if (!line) continue;
    const title = detectHeadings ? sectionTitle(line) : null;
    if (title !== null) {
      current = start(title);
      continue;
    }
    current ??= start("");
    const definition = asDefinition(line);
    if (definition) current.definitions.push(definition);
    else current.paragraphs.push(line);
  }
  return sections;
};
