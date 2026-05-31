import { Directory, File, Paths } from 'expo-file-system';

const RECORDINGS_DIR = new Directory(Paths.document, 'recordings');

function getFileExtension(uri: string) {
  const cleanUri = uri.split('?')[0];
  const match = cleanUri.match(/\.([a-zA-Z0-9]+)$/);
  return match?.[1] ? `.${match[1]}` : '.m4a';
}

function sanitizeFileName(name: string) {
  return name
    .trim()
    .replace(/[^a-zA-Z0-9-_]+/g, '_')
    .replace(/^_+|_+$/g, '') || `recording_${Date.now()}`;
}

export async function copyAudioToPersistentStorage(sourceUri: string, name: string) {
  if (!sourceUri) {
    throw new Error('Source URI is required');
  }

  RECORDINGS_DIR.create({ intermediates: true, idempotent: true });

  const fileName = `${sanitizeFileName(name)}_${Date.now()}${getFileExtension(sourceUri)}`;
  const sourceFile = new File(sourceUri);
  const destinationFile = new File(RECORDINGS_DIR, fileName);

  sourceFile.copy(destinationFile);

  return destinationFile.uri;
}

export async function deleteLocalFile(uri: string) {
  if (!uri) {
    return;
  }

  const file = new File(uri);
  if (file.exists) {
    file.delete();
  }
}
