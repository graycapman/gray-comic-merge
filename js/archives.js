// One entry point for every archive format. ZIP/CBZ uses the built-in reader (streams, no size
// limit). RAR, 7z and TAR go through libarchive compiled to WebAssembly, loaded only when needed
// and shipped inside vendor/ so it also works offline.
import { openZip } from './zip.js';

export const FORMATS = {
  zip: 'ZIP / CBZ', rar: 'RAR / CBR', '7z': '7-Zip / CB7', tar: 'TAR / CBT',
};

// Whole-archive loading is how the WebAssembly reader works, so very large files are refused
// with a clear message instead of crashing the tab.
export const WASM_ARCHIVE_LIMIT = 1024 ** 3;

const startsWith = (bytes, sig, at = 0) => sig.every((b, i) => bytes[at + i] === b);

/** Detects the real format from the first bytes; extensions are often wrong (.cbr that is a zip). */
export async function sniffFormat(blob) {
  const head = new Uint8Array(await blob.slice(0, 512).arrayBuffer());
  if (startsWith(head, [0x50, 0x4b])) return 'zip';
  if (startsWith(head, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07])) return 'rar';
  if (startsWith(head, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return '7z';
  if (startsWith(head, [0x75, 0x73, 0x74, 0x61, 0x72], 257)) return 'tar';
  return null;
}

let loader = async () => {
  const mod = await import('../vendor/libarchive/libarchive.js');
  mod.Archive.init({ workerUrl: new URL('../vendor/libarchive/worker-bundle.js', import.meta.url).href });
  return mod.Archive;
};
/** Tests (Node) and alternative hosts can supply their own libarchive binding. */
export const setArchiveLoader = (fn) => { loader = fn; };

function flatten(tree, prefix, out) {
  for (const [key, value] of Object.entries(tree)) {
    if (value instanceof Blob) out.set(`${prefix}${key}`, value);
    else if (value && typeof value === 'object') flatten(value, `${prefix}${key}/`, out);
  }
  return out;
}

async function openWithLibarchive(file, format) {
  if (file.size > WASM_ARCHIVE_LIMIT) {
    throw new Error(`${FORMATS[format]} files over 1 GB cannot be opened in the browser. Convert it to CBZ first.`);
  }
  const Archive = await loader();
  const archive = await Archive.open(file);
  let all = null; // extracted once, on first use: solid archives cannot be read one page at a time
  try {
    if (await archive.hasEncryptedData()) throw new Error('password-protected archives are not supported');
    const listing = await archive.getFilesArray();
    const entries = listing.map(({ file: f, path }) => ({
      name: `${path}${f.name}`, isDir: false, size: f.size, encrypted: false,
    }));
    const extractAll = () => (all ||= archive.extractFiles().then((tree) => flatten(tree, '', new Map())));
    const fetchOne = async (entry) => {
      const hit = (await extractAll()).get(entry.name);
      if (!hit) throw new Error(`"${entry.name}" could not be extracted`);
      return hit;
    };
    return {
      format, entries, read: fetchOne,
      // Checking a page would mean unpacking the whole archive, so only the first check pays for it.
      probe: async (entry) => { await fetchOne(entry); },
      close: () => archive.close(),
    };
  } catch (e) {
    await archive.close().catch(() => {});
    throw e;
  }
}

/** Opens any supported archive. Returns {format, entries, read(entry), probe(entry)}. */
export async function openArchive(file) {
  const format = await sniffFormat(file);
  if (format === 'rar' || format === '7z' || format === 'tar') return openWithLibarchive(file, format);
  try {
    const zip = await openZip(file); // unknown signatures still get a chance (self-extracting zips)
    return { format: 'zip', ...zip };
  } catch (e) {
    if (format) throw e;
    throw new Error('Not a recognised archive. Supported: ZIP/CBZ, RAR/CBR, 7z/CB7, TAR/CBT. The file may be damaged.');
  }
}
