import { Injectable, Logger } from '@nestjs/common';
import { DRIVE_FOLDER_MIME } from '@pm/shared';
import * as cheerio from 'cheerio';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';

import { GoogleDriveService } from '../google-drive.service';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
/** Read straight as UTF-8 text. */
const TEXT_MIMES = new Set(['text/plain', 'text/markdown', 'text/x-markdown', 'text/csv']);
/** Exported by Drive as text/plain or text/csv. */
const WORKSPACE_MIMES = new Set([
  'application/vnd.google-apps.document',
  'application/vnd.google-apps.presentation',
  'application/vnd.google-apps.spreadsheet',
]);

/** Bigger files aren't downloaded. */
export const MAX_FILE_BYTES = 25_000_000;
/** Only this much text is indexed per file (~400 passages), to keep within Gemini's free tier. */
export const MAX_TEXT_CHARS = 200_000;

export interface ExtractionResult {
  text: string;
  wordCount: number;
  /** The text went past MAX_TEXT_CHARS and was cut there. */
  truncated: boolean;
}

/** Can Raoly read text out of this kind of file? (Images, video, audio, zips: no.) */
export function isExtractable(mimeType: string): boolean {
  return (
    WORKSPACE_MIMES.has(mimeType) ||
    TEXT_MIMES.has(mimeType) ||
    mimeType === 'application/pdf' ||
    mimeType === DOCX_MIME ||
    mimeType === 'text/html'
  );
}

/**
 * A Drive file's plain text: Google Docs/Slides/Sheets exported by Drive,
 * PDF (pdf-parse), Word .docx (mammoth), HTML (cheerio, scripts and styles
 * dropped), plain text, Markdown and CSV as they are. Anything else returns
 * null: a valid attachment with nothing to read, not an error.
 */
@Injectable()
export class ContentExtractorService {
  private readonly logger = new Logger(ContentExtractorService.name);

  constructor(private readonly drive: GoogleDriveService) {}

  async extract(
    userId: string,
    file: { id: string; mimeType: string },
  ): Promise<ExtractionResult | null> {
    if (file.mimeType === DRIVE_FOLDER_MIME || !isExtractable(file.mimeType)) {
      this.logger.log(`No text to read in ${file.id} (${file.mimeType})`);
      return null;
    }
    const bytes = await this.drive.fileContent(userId, file, MAX_FILE_BYTES);
    return clean(await toText(bytes, file.mimeType));
  }
}

async function toText(bytes: Buffer, mimeType: string): Promise<string> {
  if (mimeType === 'application/pdf') {
    const parser = new PDFParse({ data: new Uint8Array(bytes) });
    try {
      const result = await parser.getText();
      // pdf-parse marks page breaks with "-- 1 of 3 --" lines.
      return result.text.replace(/^-- \d+ of \d+ --$/gm, '');
    } finally {
      await parser.destroy();
    }
  }
  if (mimeType === DOCX_MIME) {
    return (await mammoth.extractRawText({ buffer: bytes })).value;
  }
  if (mimeType === 'text/html') {
    const $ = cheerio.load(bytes.toString('utf8'));
    $('script, style, noscript, template').remove();
    // Block elements end lines, so paragraphs don't run together.
    $('p, div, br, li, h1, h2, h3, h4, h5, h6, tr, section, article').after('\n');
    return $('body').text() || $.root().text();
  }
  // Workspace exports, plain text, Markdown, CSV. Drive's exports start with a BOM.
  return bytes.toString('utf8').replace(/^\uFEFF/, '');
}

/** Line endings unified, runs of blank lines and spaces squeezed, capped at MAX_TEXT_CHARS. */
export function clean(raw: string): ExtractionResult {
  const squeezed = raw
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v\u00A0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const truncated = squeezed.length > MAX_TEXT_CHARS;
  const text = truncated ? squeezed.slice(0, MAX_TEXT_CHARS) : squeezed;
  return { text, wordCount: text ? text.split(/\s+/).length : 0, truncated };
}
