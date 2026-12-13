// A book uploaded through the admin, as the back-end API returns it.

export type ParagraphAlign = "left" | "right" | "center" | "justify";

/** One paragraph as OCR read it, laid out as on the PDF page. */
export interface UploadedBookParagraph {
  /** Its lines as printed, joined with "\n". */
  text: string;
  align: ParagraphAlign;
  /** Size next to the page's body text, which is 1. */
  size: number;
  /** First-line indent, as a share of the text column's width. */
  indent: number;
  /** "#rrggbb" when the text isn't black, e.g. a red title. */
  color: string | null;
}

/** One page of the book's PDF as OCR read it. */
export interface UploadedBookPage {
  number: number;
  /**
   * Body text height as a share of the column's width, to draw the page at
   * any width with lines breaking about where the PDF's do. null on pages
   * read before it was kept.
   */
  textSize: number | null;
  paragraphs: UploadedBookParagraph[];
}

export interface UploadedBook {
  _id: string;
  title: string;
  author?: string;
  coverUrl?: string;
  /** The uploaded file the pages were read from (a PDF or a .docx). */
  sourceFileUrl?: string;
  importStatus?: "reading" | "failed";
  importPagesDone?: number;
  importPagesTotal?: number;
  pages: UploadedBookPage[];
}
