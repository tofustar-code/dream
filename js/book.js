/* 출판 원고 만들기 (관리자). 필요할 때만 불러옵니다. Word 문서를 외부 라이브러리 없이 직접 만듭니다. */

const BOOK = {
  get title() { return bookInfo('bookTitle'); },
  get subtitle() { return bookInfo('bookSubtitle'); },
  get publisher() { return bookInfo('publisher'); },
};

// 판형: 가로, 세로, 위·오른쪽·아래·왼쪽 여백 (mm). 값을 바꾸면 style.css의 @page도 같이 바꿔 주세요.
const PAGE_SIZES = {
  sinkuk: { width: 152, height: 225, margin: [20, 18, 22, 18] },
  small: { width: 128, height: 188, margin: [18, 15, 20, 15] },
  a4: { width: 210, height: 297, margin: [25, 25, 25, 25] },
};

/* ── 원고 모으기 ── */

async function collectBook({ onlyCompleted, withBios }) {
  const works = (await api('getPreview', { token: admin }))
    .filter(work => hasChapter(work) && (!onlyCompleted || work.status === 'completed'))
    .sort(byAuthorOrder);
  if (!works.length) {
    throw userError(onlyCompleted ? '진행 상태가 ‘완료’인 원고가 없습니다.' : '아직 저장된 원고가 없습니다.');
  }
  const bios = [];
  if (withBios) {
    const waiting = [...works];
    const loadNext = async () => { // 한 번에 네 명씩 불러옵니다.
      while (waiting.length) {
        const { name } = waiting.shift();
        const { bio16, bio30 } = await api('getBio', { token: admin, name });
        if (hasBio(bio16) || hasBio(bio30)) bios.push({ name, bio16, bio30, photo: safeDataUrl(bio30.photo) });
      }
    };
    await Promise.all([1, 2, 3, 4].map(loadNext));
    bios.sort(byAuthorOrder);
  }
  return { works, bios };
}

const chapterTitle = work => work.title || `${work.name}의 이야기`;

const bioParts = ({ bio16, bio30 }) => [['열여섯의 나', bio16], ['서른의 나', bio30]]
  .map(([label, bio]) => [label, BIO_FIELDS.map(([key]) => bio[key]).filter(Boolean).join('\n')])
  .filter(([, text]) => text);

/* ── 인쇄 / PDF ── */

function bookAsHtml({ works, bios }) {
  const chapters = works.map((work, index) => `
    <article>
      <p class="no">${index + 1}장 · ${escapeHtml(work.name)}</p>
      <h1>${escapeHtml(chapterTitle(work))}</h1>
      ${work.quote ? `<p class="pre quote">${escapeHtml(work.quote)}</p>` : ''}
      ${work.memory ? `<p class="pre memory">${escapeHtml(work.memory)}</p>` : ''}
      <div class="text">${cleanHtml(work.body)}</div>
    </article>`);
  const people = bios.map(bio => `
    <section>
      <h2>${escapeHtml(bio.name)}</h2>
      ${bio.photo ? `<img src="${bio.photo}" alt="">` : ''}
      ${bioParts(bio).map(([label, text]) => `<h3>${label}</h3><p class="pre">${escapeHtml(text)}</p>`).join('')}
    </section>`);
  return `
    <header>
      <h1>${BOOK.title}</h1><p>${BOOK.subtitle}</p>
      <p>${works.map(work => escapeHtml(work.name)).join(' · ')}</p><p>${BOOK.publisher}</p>
    </header>
    <article>
      <h1>차례</h1>
      <ol>${works.map(work => `<li>${escapeHtml(chapterTitle(work))} · ${escapeHtml(work.name)}</li>`).join('')}</ol>
    </article>
    ${chapters.join('')}
    ${people.length ? `<article class="people"><h1>작가 소개</h1>${people.join('')}</article>` : ''}`;
}

async function printBook(book, size) {
  const box = $('print');
  box.className = `book ${size}`;
  box.innerHTML = bookAsHtml(book);
  const text = box.textContent;
  await Promise.all([
    document.fonts.load('400 12px "Gowun Batang"', text),
    document.fonts.load('700 12px "Gowun Batang"', text),
    ...[...box.querySelectorAll('img')].map(image => image.decode().catch(console.error)),
  ]);
  window.print();
}

/* ── Word 문서의 글 ── */

const twips = mm => Math.round(mm * 56.693);
const EMU_PER_MM = 36000;

const escapeXml = value => String(value)
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function textRun(text, { bold, italic, underline } = {}) {
  const style = `${bold ? '<w:b/>' : ''}${italic ? '<w:i/>' : ''}${underline ? '<w:u w:val="single"/>' : ''}`;
  return `<w:r>${style && `<w:rPr>${style}</w:rPr>`}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
}

const paragraph = (style, runs) => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${runs}</w:p>`;
const textParagraph = (style, text) => paragraph(style, textRun(text));
const lineParagraphs = (style, text) => text.split(/\r?\n/).map(line => textParagraph(style, line)).join('');

// 그림을 media 목록에 넣고 문서에 표시할 코드를 돌려줍니다.
async function imageRun(media, src, maxWidth, maxHeight) {
  const url = /^data:image\/webp/.test(src) ? await shrinkImage(src, 3000, 0.92) : src; // Word는 WebP를 열지 못합니다.
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch (error) {
    console.error(error);
    return textRun('[그림을 열 수 없습니다]');
  }
  const mmPerPixel = Math.min(25.4 / 96, maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
  const width = Math.round(image.naturalWidth * mmPerPixel * EMU_PER_MM);
  const height = Math.round(image.naturalHeight * mmPerPixel * EMU_PER_MM);
  const [, type, data] = /^data:image\/(\w+);base64,(.+)$/.exec(url);
  const number = media.length + 1;
  const name = `image${number}.${type}`;
  media.push({ name, id: `image${number}`, bytes: Uint8Array.from(atob(data), c => c.charCodeAt(0)) });
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${width}" cy="${height}"/><wp:docPr id="${number}" name="${name}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${number}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="image${number}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${width}" cy="${height}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

const BLOCK_STYLES = { P: 'Body', DIV: 'Body', H2: 'Heading2', H3: 'Heading3', BLOCKQUOTE: 'Quote', LI: 'List', UL: 'List', OL: 'List' };

// 편집기로 쓴 본문(HTML)을 Word 문단으로 바꿉니다.
async function bodyParagraphs(html, addImage) {
  const { body } = new DOMParser().parseFromString(cleanHtml(html), 'text/html');
  const result = [];
  let runs = [];
  let style = 'Body';

  function finish() {
    if (runs.length) result.push(paragraph(style, runs.join('')));
    runs = [];
  }

  async function walk(node, format) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.data.replace(/[ \t\r\n]+/g, ' ').replace(/\u00a0/g, ' ');
      if (text.trim() || (text && runs.length)) runs.push(textRun(text, format));
      return;
    }
    const { tagName } = node;
    if (tagName === 'BR') { // 줄을 바꾸면 새 문단으로, 빈 줄은 빈 문단으로 만듭니다.
      if (runs.length) finish();
      else result.push(paragraph('Space', ''));
      return;
    }
    if (tagName === 'IMG') {
      finish();
      result.push(paragraph('Picture', await addImage(node.getAttribute('src'))));
      return;
    }
    const next = {
      bold: format.bold || tagName === 'B' || tagName === 'STRONG',
      italic: format.italic || tagName === 'I' || tagName === 'EM',
      underline: format.underline || tagName === 'U',
    };
    const blockStyle = BLOCK_STYLES[tagName];
    if (!blockStyle) {
      for (const child of node.childNodes) await walk(child, next);
      return;
    }
    finish();
    const outer = style;
    // 인용문이나 목록 안의 일반 문단은 바깥 모양을 따릅니다.
    style = blockStyle === 'Body' && outer !== 'Body' ? outer : blockStyle;
    if (tagName === 'LI') {
      const position = [...node.parentElement.children].indexOf(node) + 1;
      runs.push(textRun(node.parentElement.tagName === 'OL' ? `${position}. ` : '• '));
    }
    for (const child of node.childNodes) await walk(child, next);
    finish();
    style = outer;
  }

  for (const child of body.childNodes) await walk(child, {});
  finish();
  return result.join('');
}

/* ── Word 문서의 모양 ── */

const FONT = '<w:rFonts w:ascii="바탕" w:hAnsi="바탕" w:eastAsia="바탕" w:cs="바탕"/>';

function wordStyle(id, name, paragraphStyle, runStyle, basedOn = 'Normal') {
  return `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/>${id === 'Normal' ? '' : `<w:basedOn w:val="${basedOn}"/>`}<w:qFormat/><w:pPr>${paragraphStyle}</w:pPr><w:rPr>${runStyle}</w:rPr></w:style>`;
}

const size = points => `<w:sz w:val="${points * 2}"/><w:szCs w:val="${points * 2}"/>`;
const CENTER = '<w:jc w:val="center"/>';

const STYLES = [
  wordStyle('Normal', 'Normal', '<w:spacing w:after="0" w:line="408" w:lineRule="auto"/><w:jc w:val="both"/>', FONT + size(10.5)),
  wordStyle('Body', '본문 글', '<w:ind w:firstLine="210"/>', ''),
  wordStyle('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:after="480"/><w:jc w:val="left"/><w:outlineLvl w:val="0"/>', `<w:b/>${size(18)}`),
  wordStyle('Heading2', 'heading 2', '<w:keepNext/><w:spacing w:before="320" w:after="120"/><w:jc w:val="left"/><w:outlineLvl w:val="1"/>', `<w:b/>${size(13)}`),
  wordStyle('Heading3', 'heading 3', '<w:keepNext/><w:spacing w:before="200" w:after="80"/><w:jc w:val="left"/><w:outlineLvl w:val="2"/>', `<w:b/>${size(11)}`),
  wordStyle('Quote', 'Quote', '<w:spacing w:before="120" w:after="120"/><w:ind w:left="400" w:right="400"/>', ''),
  wordStyle('Memory', '그 시절의 기억', '<w:ind w:left="400" w:right="400"/>', size(9.5)),
  wordStyle('Space', '빈 줄', '', ''),
  wordStyle('Picture', '그림', `<w:spacing w:before="120" w:after="120"/>${CENTER}`, ''),
  wordStyle('List', '목록 글', '<w:ind w:left="420" w:hanging="210"/>', ''),
  wordStyle('ChapterNo', '장 번호', '<w:keepNext/><w:pageBreakBefore/><w:spacing w:before="1200" w:after="80"/><w:jc w:val="left"/>', size(10)),
  wordStyle('PartTitle', '차례 제목', '<w:pageBreakBefore/><w:spacing w:before="600" w:after="360"/><w:jc w:val="left"/>', `<w:b/>${size(18)}`),
  wordStyle('TOC1', 'toc 1', '<w:jc w:val="left"/>', ''),
  wordStyle('Title', 'Title', `<w:spacing w:before="2400" w:after="240"/>${CENTER}`, `<w:b/>${size(30)}`),
  wordStyle('Cover', '표제지 글', `<w:spacing w:after="600"/>${CENTER}`, size(11)),
  wordStyle('Footer', 'footer', CENTER, size(9)),
].join('');

const NAMESPACES = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const field = type => `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`;
const fieldCode = code => `<w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r>`;

// Word에서 '필드 업데이트'를 누르면 쪽 번호가 붙는 차례
function tableOfContents(works) {
  const start = field('begin') + fieldCode('TOC \\o "1-1" \\h') + field('separate');
  return works.map((work, index) => paragraph('TOC1',
    (index ? '' : start) + textRun(`${index + 1}. ${chapterTitle(work)} · ${work.name}`) +
    (index === works.length - 1 ? field('end') : ''))).join('');
}

async function bookAsDocx({ works, bios }, sizeName) {
  const { width, height, margin: [top, right, bottom, left] } = PAGE_SIZES[sizeName];
  const media = [];
  const addImage = src => imageRun(media, src, width - left - right, (height - top - bottom) * 0.8);

  const parts = [
    textParagraph('Title', BOOK.title),
    textParagraph('Cover', BOOK.subtitle),
    textParagraph('Cover', works.map(work => work.name).join(' · ')),
    textParagraph('Cover', BOOK.publisher),
    textParagraph('PartTitle', '차례'),
    tableOfContents(works),
  ];
  for (const [index, work] of works.entries()) {
    parts.push(
      textParagraph('ChapterNo', `${index + 1}장 · ${work.name}`),
      textParagraph('Heading1', chapterTitle(work)),
      work.quote ? lineParagraphs('Quote', work.quote) + paragraph('Space', '') : '',
      work.memory ? lineParagraphs('Memory', work.memory) + paragraph('Space', '') : '',
      await bodyParagraphs(work.body, addImage),
    );
  }
  if (bios.length) parts.push(textParagraph('PartTitle', '작가 소개'));
  for (const bio of bios) {
    parts.push(textParagraph('Heading2', bio.name));
    if (bio.photo) parts.push(paragraph('Normal', await imageRun(media, bio.photo, 30, 40)));
    for (const [label, text] of bioParts(bio)) parts.push(textParagraph('Heading3', label), lineParagraphs('Normal', text));
  }

  const page = `<w:sectPr><w:footerReference w:type="default" r:id="footer"/><w:pgSz w:w="${twips(width)}" w:h="${twips(height)}"/><w:pgMar w:top="${twips(top)}" w:right="${twips(right)}" w:bottom="${twips(bottom)}" w:left="${twips(left)}" w:header="${twips(10)}" w:footer="${twips(10)}" w:gutter="0"/><w:titlePg/></w:sectPr>`;
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const wordType = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  const links = list => `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list
    .map(([id, type, target]) => `<Relationship Id="${id}" Type="${office}/${type}" Target="${target}"/>`).join('')}</Relationships>`;

  return makeZip([
    ['[Content_Types].xml', `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Default Extension="gif" ContentType="image/gif"/><Override PartName="/word/document.xml" ContentType="${wordType}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${wordType}.styles+xml"/><Override PartName="/word/settings.xml" ContentType="${wordType}.settings+xml"/><Override PartName="/word/footer.xml" ContentType="${wordType}.footer+xml"/></Types>`],
    ['_rels/.rels', links([['document', 'officeDocument', 'word/document.xml']])],
    ['word/_rels/document.xml.rels', links([
      ['styles', 'styles', 'styles.xml'], ['settings', 'settings', 'settings.xml'], ['footer', 'footer', 'footer.xml'],
      ...media.map(({ id, name }) => [id, 'image', `media/${name}`]),
    ])],
    ['word/document.xml', `${xml}<w:document ${NAMESPACES}><w:body>${parts.join('')}${page}</w:body></w:document>`],
    ['word/styles.xml', `${xml}<w:styles ${NAMESPACES}>${STYLES}</w:styles>`],
    ['word/settings.xml', `${xml}<w:settings ${NAMESPACES}><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`],
    ['word/footer.xml', `${xml}<w:ftr ${NAMESPACES}>${paragraph('Footer', field('begin') + fieldCode('PAGE') + field('separate') + textRun('1') + field('end'))}</w:ftr>`],
    ...media.map(({ name, bytes }) => [`word/media/${name}`, bytes]),
  ]);
}

/* ── ZIP 묶기 (DOCX는 ZIP 파일입니다) ── */

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, number) => {
  let value = number;
  for (let i = 0; i < 8; i++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});

function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
}

// 숫자를 [값, 바이트 수] 묶음에서 리틀 엔디언 바이트로 바꿉니다.
const packNumbers = numbers =>
  Uint8Array.from(numbers.flatMap(([value, length]) => Array.from({ length }, (_, i) => (value >>> (8 * i)) & 255)));

function makeZip(entries) {
  const encoder = new TextEncoder();
  const body = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  for (const [path, content] of entries) {
    const name = encoder.encode(path);
    const bytes = typeof content === 'string' ? encoder.encode(content) : content;
    // 버전, 표시, 압축 안 함, 시각, 날짜(1980-01-01), CRC, 크기 두 번, 이름 길이, 추가 정보 길이
    const common = [[20, 2], [0, 2], [0, 2], [0, 2], [33, 2], [crc32(bytes), 4], [bytes.length, 4], [bytes.length, 4], [name.length, 2], [0, 2]];
    const header = packNumbers([[0x04034b50, 4], ...common]);
    const record = packNumbers([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]);
    body.push(header, name, bytes);
    directory.push(record, name);
    offset += header.length + name.length + bytes.length;
    directorySize += record.length + name.length;
  }
  const end = packNumbers([[0x06054b50, 4], [0, 2], [0, 2], [entries.length, 2], [entries.length, 2], [directorySize, 4], [offset, 4], [0, 2]]);
  return new Blob([...body, ...directory, end], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

/* ── 버튼에서 부르는 함수 ── */

async function makeBook(kind) {
  const book = await collectBook({ onlyCompleted: $('bookCompleted').checked, withBios: $('bookBios').checked });
  const sizeName = $('bookSize').value;
  if (kind === 'print') {
    await printBook(book, sizeName);
    return;
  }
  const url = URL.createObjectURL(await bookAsDocx(book, sizeName));
  downloadUrl(url, `드림낙서2_출판원고_${new Date().toLocaleDateString('sv-SE')}.docx`);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast(`원고 ${book.works.length}편으로 Word 파일을 만들었습니다.`);
}
