import { File, Paths } from 'expo-file-system';
import * as FS from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import * as Picker from 'expo-document-picker';
import * as Print from 'expo-print';
import { toBase64 } from './base64';

export const MIME = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const FOLDER = 'export_folder';

async function share(uri: string, mimeType: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device');
  await Sharing.shareAsync(uri, { mimeType });
}

function cacheFile(name: string, content: string | Uint8Array) {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(content);
  return file;
}

export async function shareText(name: string, content: string, mime: string) {
  const file = cacheFile(name, content);
  try { await share(file.uri, mime); } finally { if (file.exists) file.delete(); }
}

export async function shareBytes(name: string, bytes: Uint8Array, mime: string) {
  // Left in the cache: the receiving app may read it after this returns.
  await share(cacheFile(name, bytes).uri, mime);
}

export async function pdfBytes(html: string): Promise<Uint8Array | string> {
  const { uri, base64 } = await Print.printToFileAsync({ html, base64: true });
  const printed = new File(uri);
  if (printed.exists) printed.delete();
  if (!base64) throw new Error('The PDF could not be created');
  return base64;
}
export async function sharePdf(name: string, html: string) {
  const { uri } = await Print.printToFileAsync({ html });
  const target = new File(Paths.cache, name);
  if (target.exists) target.delete();
  await new File(uri).move(target);
  await share(target.uri, MIME.pdf);
}

async function pickFolder() {
  const res = await FS.StorageAccessFramework.requestDirectoryPermissionsAsync(FS.StorageAccessFramework.getUriForDirectoryInRoot('Download'));
  if (!res.granted) return null;
  await SecureStore.setItemAsync(FOLDER, res.directoryUri);
  return res.directoryUri;
}
export const forgetFolder = () => SecureStore.deleteItemAsync(FOLDER);
export const hasFolder = async () => !!(await SecureStore.getItemAsync(FOLDER));

async function write(folder: string, name: string, data: Uint8Array | string, mime: string) {
  // Android appends the extension from the MIME type and numbers duplicates, so nothing is overwritten.
  const uri = await FS.StorageAccessFramework.createFileAsync(folder, name.replace(/\.[^.]+$/, ''), mime);
  try {
    await FS.writeAsStringAsync(uri, typeof data === 'string' ? data : toBase64(data), { encoding: FS.EncodingType.Base64 });
  } catch (e) {
    await FS.StorageAccessFramework.deleteAsync(uri).catch(() => {});
    throw e;
  }
}

/** Saves into the user's chosen folder; asks only the first time. Returns false if the user cancels. */
export async function saveToDevice(name: string, data: Uint8Array | string, mime: string): Promise<boolean> {
  const saved = await SecureStore.getItemAsync(FOLDER);
  if (saved) {
    try { await write(saved, name, data, mime); return true; } catch { await forgetFolder(); /* folder removed or access revoked */ }
  }
  const folder = await pickFolder();
  if (!folder) return false;
  try { await write(folder, name, data, mime); } catch { await forgetFolder(); throw new Error('Could not save there. Choose another folder, such as Documents, and check free space.'); }
  return true;
}

export async function pickText(): Promise<string | null> {
  const res = await Picker.getDocumentAsync({ type: ['application/json', 'text/*', 'application/octet-stream'], copyToCacheDirectory: true });
  if (res.canceled) return null;
  if ((res.assets[0].size ?? 0) > 20_000_000) throw new Error('File is too large');
  const file = new File(res.assets[0].uri);
  try { return await file.text(); } finally { if (file.exists) file.delete(); }
}
