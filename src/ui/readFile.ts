/** Shown to the visitor as is, so the wording is plain. */
export class CvError extends Error {}

const MAX_BYTES = 10 * 1024 * 1024;

const readPdf = async (data: ArrayBuffer): Promise<string> => {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
  const task = pdfjs.getDocument({ data: new Uint8Array(data) });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    for (let i = 1; i <= Math.min(pdf.numPages, 15); i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
      pages.push(content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "")).join(""));
    }
    return pages.join("\n");
  } finally {
    await task.destroy();
  }
};

const readDocx = async (data: ArrayBuffer): Promise<string> => {
  const mammoth = await import("mammoth");
  return (await mammoth.extractRawText({ arrayBuffer: data })).value;
};

/**
 * Text of a PDF, DOCX or TXT file, read inside the browser. The libraries load only when a file is chosen.
 * Nothing leaves the page; the site's Content-Security-Policy also blocks connections to any other host.
 * @throws CvError with a message fit to show.
 */
export const readCvFile = async (file: File): Promise<string> => {
  if (file.size > MAX_BYTES) throw new CvError("That file is over 10 MB. Try a smaller one, or paste the text.");
  const name = file.name.toLowerCase();
  const data = await file.arrayBuffer();
  let text: string;
  try {
    if (name.endsWith(".pdf")) text = await readPdf(data);
    else if (name.endsWith(".docx")) text = await readDocx(data);
    else if (name.endsWith(".txt") || name.endsWith(".md")) text = new TextDecoder().decode(data);
    else throw new CvError("Use a PDF, a Word .docx or a text file. For an old .doc file, save it as PDF first.");
  } catch (error) {
    if (error instanceof CvError) throw error;
    console.error("Could not read the CV file", error instanceof Error ? error.name : "unknown error");
    throw new CvError("That file could not be opened. It may be damaged or locked with a password. Try pasting the text.");
  }
  // A short text file is a short CV. A short PDF or Word file is usually a scan with no text in it.
  if (text.trim().length < (/\.(txt|md)$/.test(name) ? 10 : 80)) throw new CvError("There is no readable text in that file. It may be a scan or a picture. Try pasting the text.");
  return text;
};
