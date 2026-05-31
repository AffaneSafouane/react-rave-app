import * as FileSystem from 'expo-file-system/legacy';

type ApiResult = {
  ok: boolean;
  status?: number;
  text?: string;
  error?: string;
};

type ApiError = {
  message?: string;
};

const TRANSFORMED_AUDIO_FILE = 'rave_transformed_audio.wav';

function buildUrl(ip: string, port: string, path: string) {
  const trimmedIp = ip.trim();
  const trimmedPort = port.trim();

  if (!trimmedIp || !trimmedPort) {
    throw new Error('IP or port is empty');
  }

  return `http://${trimmedIp}:${trimmedPort}${path}`;
}

async function fetchWithTimeout(url: string, timeoutMs = 10000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

function normalizeModelList(payload: unknown): string[] {
  if (Array.isArray(payload)) {
    return payload.filter((item): item is string => typeof item === 'string');
  }

  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    const candidates = [record.models, record.availableModels, record.data, record.result];

    for (const candidate of candidates) {
      if (Array.isArray(candidate)) {
        return candidate.filter((item): item is string => typeof item === 'string');
      }
    }
  }

  return [];
}

export async function testServerConnection(ip: string, port: string, timeoutMs = 5000): Promise<ApiResult> {
  try {
    const url = buildUrl(ip, port, '/');
    const response = await fetchWithTimeout(url, timeoutMs);
    const text = await response.text();

    return {
      ok: response.ok,
      status: response.status,
      text,
    };
  } catch (err: unknown) {
    const error = err as ApiError;
    return { ok: false, error: error?.message || 'network error' };
  }
}

export async function fetchModels(ip: string, port: string): Promise<string[]> {
  try {
    const url = buildUrl(ip, port, '/getmodels');
    const response = await fetchWithTimeout(url, 10000);
    const rawText = await response.text();

    if (!response.ok) {
      throw new Error(rawText || `Request failed with status ${response.status}`);
    }

    let parsed: unknown = rawText;
    try {
      parsed = rawText ? JSON.parse(rawText) : [];
    } catch {
      // Keep the raw text fallback.
    }

    return normalizeModelList(parsed);
  } catch (err: unknown) {
    const error = err as ApiError;
    throw new Error(error?.message || 'Unable to fetch models');
  }
}

export async function selectServerModel(ip: string, port: string, modelName: string): Promise<ApiResult> {
  try {
    const url = buildUrl(ip, port, `/selectModel/${encodeURIComponent(modelName)}`);
    const response = await fetchWithTimeout(url, 10000);
    const text = await response.text();

    if (!response.ok) {
      throw new Error(text || `Request failed with status ${response.status}`);
    }

    return { ok: true, status: response.status, text };
  } catch (err: unknown) {
    const error = err as ApiError;
    return { ok: false, error: error?.message || 'Unable to select model' };
  }
}

export async function uploadAudio(ip: string, port: string, fileUri: string): Promise<ApiResult> {
  try {
    const url = buildUrl(ip, port, '/upload');
    const response = await FileSystem.uploadAsync(url, fileUri, {
      httpMethod: 'POST',
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: 'file',
    });

    if (response.status < 200 || response.status >= 300) {
      throw new Error(response.body || `Upload failed with status ${response.status}`);
    }

    return { ok: true, status: response.status, text: response.body };
  } catch (err: unknown) {
    const error = err as ApiError;
    return { ok: false, error: error?.message || 'Unable to upload audio' };
  }
}

export async function getDownloadStatus(ip: string, port: string): Promise<ApiResult> {
  try {
    const url = buildUrl(ip, port, '/download');
    const response = await fetchWithTimeout(url, 5000);
    const text = await response.text();

    return {
      ok: response.ok,
      status: response.status,
      text,
    };
  } catch (err: unknown) {
    const error = err as ApiError;
    return { ok: false, error: error?.message || 'Unable to check download status' };
  }
}

export async function downloadAudio(ip: string, port: string): Promise<string> {
  const url = buildUrl(ip, port, '/download');

  if (!FileSystem.documentDirectory) {
    throw new Error('Document directory is unavailable');
  }

  const destinationUri = `${FileSystem.documentDirectory}${TRANSFORMED_AUDIO_FILE}`;
  const result = await FileSystem.downloadAsync(url, destinationUri);
  return result.uri;
}
