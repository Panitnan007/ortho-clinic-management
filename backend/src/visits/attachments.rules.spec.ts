import { cleanFileName, detectFileType } from './attachments.rules.js';

const bytes = (...b: number[]) => Uint8Array.from([...b, ...Array.from({ length: 16 }, () => 0)]);

describe('detectFileType', () => {
  it.each([
    ['JPEG', bytes(0xff, 0xd8, 0xff, 0xe0), 'image/jpeg'],
    ['PNG', bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), 'image/png'],
    ['WebP', bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50), 'image/webp'],
    ['PDF', bytes(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31), 'application/pdf'],
  ])('recognises %s by its signature', (_, b, mime) => {
    expect(detectFileType(b)?.mime).toBe(mime);
  });

  it.each([
    ['HTML renamed to .jpg', new TextEncoder().encode('<html><script>alert(1)</script>')],
    ['SVG (can carry scripts)', new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg">')],
    ['RIFF that is not WebP (WAV)', bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45)],
    ['empty', new Uint8Array()],
  ])('rejects %s', (_, b) => {
    expect(detectFileType(b)).toBeNull();
  });
});

describe('cleanFileName', () => {
  it('restores a Thai UTF-8 name that arrived as Latin-1', () => {
    const latin1 = Buffer.from('ฟันหน้า.jpg', 'utf8').toString('latin1');
    expect(cleanFileName(latin1)).toBe('ฟันหน้า.jpg');
  });
  it('keeps a plain ASCII name', () => {
    expect(cleanFileName('xray-01.png')).toBe('xray-01.png');
  });
  it('drops folders and control characters', () => {
    expect(cleanFileName('..\\..\\evil\u0000"name.pdf')).toBe('evilname.pdf');
    expect(cleanFileName('/etc/passwd')).toBe('passwd');
  });
  it('never returns an empty name', () => {
    expect(cleanFileName('')).toBe('file');
  });
});
