import { chromium } from "@playwright/test";

/** Made up. The marker is a string that must never appear in any network request. */
export const MARKER = "zq7marker";
export const CV_LINES = [
  `Sample Person ${MARKER}`, "Senior Full Stack Engineer", "Johar Town, Lahore", "",
  "Experience", "Tech Lead, Example Labs", "Jan 2019 - Present", "Node.js, TypeScript, React, Next.js, PostgreSQL, Redis, Docker, AWS", "",
  "Education", "BS Computer Science, Example University, 2014 - 2018",
];

export const cvPdf = async (): Promise<Buffer> => {
  const browser = await chromium.launch(process.env["CHROMIUM_PATH"] ? { executablePath: process.env["CHROMIUM_PATH"] } : {});
  const page = await browser.newPage();
  await page.setContent(CV_LINES.map((l) => `<p>${l || "&nbsp;"}</p>`).join(""));
  const pdf = await page.pdf();
  await browser.close();
  return pdf;
};

const crc = (data: Buffer): number => {
  let c = ~0;
  for (const byte of data) { c ^= byte; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
};
/** Smallest valid .docx: an uncompressed zip with three parts. Avoids a library for one test file. */
export const cvDocx = (): Buffer => {
  const parts: [string, string][] = [
    ["[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ["_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ["word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${CV_LINES.map((l) => `<w:p><w:r><w:t>${l}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`],
  ];
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of parts) {
    const data = Buffer.from(text);
    const n = Buffer.from(name);
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0); common.writeUInt32LE(crc(data), 10); common.writeUInt32LE(data.length, 14); common.writeUInt32LE(data.length, 18); common.writeUInt16LE(n.length, 22);
    local.push(Buffer.from("PK\x03\x04", "latin1"), common, n, data);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    central.push(Buffer.from("PK\x01\x02", "latin1"), Buffer.from([20, 0]), common, tail, n);
    offset += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", 0, "latin1"); end.writeUInt16LE(3, 8); end.writeUInt16LE(3, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, dir, end]);
};
