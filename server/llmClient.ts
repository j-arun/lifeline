import http from 'http';
import https from 'https';
import { GoogleGenAI } from '@google/genai';
import type { ModelProfileId } from '../src/shared/lifeline.ts';
import { readStoredSettingsRaw } from './storage.ts';

function validateHttpUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid endpoint URL: "${rawUrl}"`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are permitted.');
  }
  return parsed.toString();
}

function sanitizeAndRepairJson(rawCandidate: string): string {
  // Pass 1: escape raw control characters inside strings & fix missing/trailing commas
  let out = '';
  let inString = false;
  let escape = false;
  let lastTokenEndedValue = false;

  const peekNextNonWhitespace = (startIdx: number): string => {
    for (let j = startIdx; j < rawCandidate.length; j++) {
      const ch = rawCandidate[j];
      if (!/\s/.test(ch)) return ch;
    }
    return '';
  };

  for (let i = 0; i < rawCandidate.length; i++) {
    const ch = rawCandidate[i];

    if (inString) {
      if (escape) {
        out += ch;
        escape = false;
        continue;
      }
      if (ch === '\\') {
        out += ch;
        escape = true;
        continue;
      }
      if (ch === '"') {
        const nextNonWs = peekNextNonWhitespace(i + 1);
        const isStructuralFollow =
          nextNonWs === '' ||
          nextNonWs === ',' ||
          nextNonWs === '}' ||
          nextNonWs === ']' ||
          nextNonWs === ':' ||
          nextNonWs === '"' ||
          nextNonWs === '{' ||
          nextNonWs === '[';
        if (!isStructuralFollow) {
          out += '\\"';
          continue;
        }
        out += ch;
        inString = false;
        lastTokenEndedValue = nextNonWs !== ':';
        continue;
      }
      if (ch === '\n') {
        out += '\\n';
        continue;
      }
      if (ch === '\r') {
        out += '\\r';
        continue;
      }
      if (ch === '\t') {
        out += '\\t';
        continue;
      }
      if (ch.charCodeAt(0) < 0x20) {
        out += ' ';
        continue;
      }
      out += ch;
      continue;
    }

    if (/\s/.test(ch)) {
      out += ch;
      continue;
    }

    if (ch === '}' || ch === ']') {
      // Strip trailing comma if present before closing brace/bracket
      out = out.replace(/,\s*$/, '');
      out += ch;
      lastTokenEndedValue = true;
      continue;
    }

    if (ch === ',' || ch === ':') {
      out += ch;
      lastTokenEndedValue = false;
      continue;
    }

    // Starting a new key or value
    if (lastTokenEndedValue) {
      out += ',';
      lastTokenEndedValue = false;
    }

    if (ch === '"') {
      out += ch;
      inString = true;
      continue;
    }

    if (ch === '{' || ch === '[') {
      out += ch;
      lastTokenEndedValue = false;
      continue;
    }

    // Primitive literal (number, true, false, null)
    const rest = rawCandidate.slice(i);
    const primMatch = rest.match(/^(?:true|false|null|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
    if (primMatch) {
      out += primMatch[0];
      i += primMatch[0].length - 1;
      lastTokenEndedValue = true;
      continue;
    }

    out += ch;
  }

  return out;
}

function recoverTruncatedJson(repaired: string): string | null {
  // Trim trailing incomplete string/value back to last safe separator and close open braces/brackets
  let trimmed = repaired.trimEnd();
  if (!trimmed.startsWith('{')) return null;

  // Walk to track bracket stack and position of last valid complete property/element boundary
  const stack: string[] = [];
  let inString = false;
  let escape = false;
  let lastSafeEnd = -1;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{' || ch === '[') {
      stack.push(ch);
    } else if (ch === '}' || ch === ']') {
      stack.pop();
      lastSafeEnd = i + 1;
    } else if (ch === ',') {
      lastSafeEnd = i;
    }
  }

  if (lastSafeEnd <= 0) return null;

  let prefix = trimmed.slice(0, lastSafeEnd).replace(/,\s*$/, '');
  // Recompute open brackets on clean prefix
  const openStack: string[] = [];
  inString = false;
  escape = false;
  for (let i = 0; i < prefix.length; i++) {
    const ch = prefix[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') openStack.push('}');
    else if (ch === '[') openStack.push(']');
    else if (ch === '}' || ch === ']') openStack.pop();
  }

  while (openStack.length > 0) {
    prefix += openStack.pop();
  }
  return prefix;
}

export function extractJsonObject<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const fenceStripped = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(fenceStripped) as T;
  } catch {
    const firstBrace = fenceStripped.indexOf('{');
    const lastBrace = fenceStripped.lastIndexOf('}');
    if (firstBrace < 0) {
      throw new Error('LLM response did not contain a valid JSON object.');
    }

    const slice =
      lastBrace > firstBrace
        ? fenceStripped.slice(firstBrace, lastBrace + 1)
        : fenceStripped.slice(firstBrace);

    try {
      return JSON.parse(slice) as T;
    } catch {
      const repaired = sanitizeAndRepairJson(slice);
      try {
        return JSON.parse(repaired) as T;
      } catch {
        const truncatedRecovered = recoverTruncatedJson(
          sanitizeAndRepairJson(fenceStripped.slice(firstBrace))
        );
        if (truncatedRecovered) {
          try {
            return JSON.parse(truncatedRecovered) as T;
          } catch {
            // fall through to clear error
          }
        }
        throw new Error('LLM response did not contain a valid JSON object.');
      }
    }
  }
}

export async function runGeminiCall(params: {
  systemInstruction: string;
  userPrompt: string;
  expectJson?: boolean;
  modelOverride?: string;
}): Promise<{ text: string; modelUsed: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured in the server environment.'
    );
  }

  const settings = readStoredSettingsRaw();
  const model = params.modelOverride || settings.geminiModel || 'gemini-4-hydrogen';

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const response = await ai.models.generateContent({
    model,
    contents: params.userPrompt,
    config: {
      systemInstruction: params.systemInstruction,
      ...(params.expectJson ? { responseMimeType: 'application/json' } : {}),
    },
  });

  const text = response.text;
  if (!text || !text.trim()) {
    throw new Error(`Gemini (${model}) returned an empty response.`);
  }

  return { text, modelUsed: model };
}

export async function runAnthropicCall(params: {
  systemInstruction: string;
  userPrompt: string;
  expectJson?: boolean;
  modelOverride?: string;
}): Promise<{ text: string; modelUsed: string }> {
  const settings = readStoredSettingsRaw();
  const apiKey = settings.anthropicApiKey || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Anthropic API key is not configured. Add ANTHROPIC_API_KEY on the server or configure an Anthropic key/proxy in Settings.'
    );
  }

  const endpoint = validateHttpUrl(
    settings.anthropicBaseUrl || 'https://api.anthropic.com/v1/messages'
  );
  const model = params.modelOverride || settings.anthropicModel || 'claude-sonnet-4-5';

  const systemText = params.expectJson
    ? `${params.systemInstruction}\n\nIMPORTANT: Return ONLY a valid raw JSON object with no markdown commentary.`
    : params.systemInstruction;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 180000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 16384,
        system: systemText,
        messages: [{ role: 'user', content: params.userPrompt }],
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      content?: Array<{ type?: string; text?: string }>;
      error?: { message?: string };
    };

    if (!res.ok) {
      throw new Error(
        data?.error?.message || `Anthropic endpoint returned HTTP ${res.status}`
      );
    }

    const text = (data.content || [])
      .filter((c) => c.type === 'text' && typeof c.text === 'string')
      .map((c) => c.text)
      .join('\n')
      .trim();

    if (!text) {
      throw new Error(`Anthropic (${model}) returned an empty response.`);
    }

    return { text, modelUsed: model };
  } finally {
    clearTimeout(timeout);
  }
}

export interface OllamaDiscoveredModel {
  name: string;
  sizeBytes?: number;
  family?: string;
  parameterSize?: string;
  isRunning: boolean;
  expiresAt?: string;
  source: 'ollama-ps' | 'ollama-tags' | 'openai-models';
}

export interface OllamaDiscoveryResult {
  reachable: boolean;
  resolvedOrigin: string;
  completionEndpoint: string;
  runningModels: OllamaDiscoveredModel[];
  installedModels: OllamaDiscoveredModel[];
  allModels: OllamaDiscoveredModel[];
  error?: string;
}

export function deriveOllamaOrigin(rawUrl: string): string {
  const valid = validateHttpUrl((rawUrl || 'http://localhost:11434').trim());
  const parsed = new URL(valid);
  let cleanPath = parsed.pathname.replace(/\/+$/, '');
  cleanPath = cleanPath
    .replace(/\/v1\/chat\/completions$/i, '')
    .replace(/\/v1\/models$/i, '')
    .replace(/\/v1$/i, '')
    .replace(/\/api\/chat$/i, '')
    .replace(/\/api\/tags$/i, '')
    .replace(/\/api\/ps$/i, '')
    .replace(/\/chat\/completions$/i, '');
  return `${parsed.origin}${cleanPath}`;
}

export function buildPrivateLlmCompletionTarget(rawUrl: string): {
  endpoint: string;
  mode: 'openai' | 'ollama-native';
} {
  const valid = validateHttpUrl((rawUrl || 'http://localhost:11434').trim());
  const parsed = new URL(valid);
  const cleanPath = parsed.pathname.replace(/\/+$/, '');

  if (/\/api\/chat$/i.test(cleanPath)) {
    return { endpoint: `${parsed.origin}${cleanPath}`, mode: 'ollama-native' };
  }
  if (/\/chat\/completions$/i.test(cleanPath)) {
    return { endpoint: `${parsed.origin}${cleanPath}`, mode: 'openai' };
  }
  if (/\/v1$/i.test(cleanPath)) {
    return { endpoint: `${parsed.origin}${cleanPath}/chat/completions`, mode: 'openai' };
  }
  const basePrefix = cleanPath.replace(/\/api(?:\/(?:tags|ps))?$/i, '');
  return { endpoint: `${parsed.origin}${basePrefix}/v1/chat/completions`, mode: 'openai' };
}

async function fetchWithLocalhostFallback(
  targetUrl: string,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<{ res: Response; usedUrl: string }> {
  const { timeoutMs = 180000, ...fetchInit } = init;
  const parsed = new URL(targetUrl);
  const candidates = [targetUrl];
  if (parsed.hostname.toLowerCase() === 'localhost') {
    const ipv4 = new URL(targetUrl);
    ipv4.hostname = '127.0.0.1';
    candidates.push(ipv4.toString());
  }

  let lastErr: unknown;
  for (let i = 0; i < candidates.length; i++) {
    const candidateUrl = candidates[i];
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(candidateUrl, {
        ...fetchInit,
        signal: controller.signal,
      });
      return { res, usedUrl: candidateUrl };
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Failed to reach local LLM endpoint.');
}

export async function discoverOllamaModels(params: {
  baseUrl?: string;
  authHeaderName?: string;
  authToken?: string;
}): Promise<OllamaDiscoveryResult> {
  const rawInput = (params.baseUrl || 'http://localhost:11434').trim() || 'http://localhost:11434';
  const origin = deriveOllamaOrigin(rawInput);
  const { endpoint: completionEndpoint } = buildPrivateLlmCompletionTarget(rawInput);

  const headers: Record<string, string> = {};
  if (params.authToken) {
    const headerName = params.authHeaderName || 'Authorization';
    const rawVal = params.authToken;
    headers[headerName] =
      headerName.toLowerCase() === 'authorization' && !rawVal.toLowerCase().startsWith('bearer ')
        ? `Bearer ${rawVal}`
        : rawVal;
  }

  const probeJson = async <T>(url: string): Promise<{ ok: boolean; data?: T; usedOrigin?: string; err?: string }> => {
    try {
      const { res, usedUrl } = await fetchWithLocalhostFallback(url, {
        method: 'GET',
        headers,
        timeoutMs: 4500,
      });
      const usedOrigin = new URL(usedUrl).origin;
      if (!res.ok) {
        return { ok: false, usedOrigin, err: `HTTP ${res.status}` };
      }
      const data = (await res.json()) as T;
      return { ok: true, data, usedOrigin };
    } catch (e) {
      return {
        ok: false,
        err: e instanceof Error ? e.message : 'Connection failed',
      };
    }
  };

  const [psRes, tagsRes, v1ModelsRes] = await Promise.all([
    probeJson<{
      models?: Array<{
        name?: string;
        model?: string;
        size?: number;
        expires_at?: string;
        details?: { family?: string; parameter_size?: string };
      }>;
    }>(`${origin}/api/ps`),
    probeJson<{
      models?: Array<{
        name?: string;
        model?: string;
        size?: number;
        details?: { family?: string; parameter_size?: string };
      }>;
    }>(`${origin}/api/tags`),
    probeJson<{
      data?: Array<{ id?: string }>;
    }>(`${origin}/v1/models`),
  ]);

  const reachable = psRes.ok || tagsRes.ok || v1ModelsRes.ok;
  const resolvedOrigin = psRes.usedOrigin || tagsRes.usedOrigin || v1ModelsRes.usedOrigin || origin;

  if (!reachable) {
    const firstErr = psRes.err || tagsRes.err || v1ModelsRes.err || 'Connection refused';
    const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(origin);
    return {
      reachable: false,
      resolvedOrigin,
      completionEndpoint,
      runningModels: [],
      installedModels: [],
      allModels: [],
      error: isLocalhost
        ? `Could not reach Ollama at ${origin} (${firstErr}). Ensure Ollama is running ("ollama serve") and, if using a cloud-hosted app URL, run Lifeline locally on the same machine as Ollama or point Private LLM Base URL to an accessible tunnel URL.`
        : `Could not reach Private LLM endpoint at ${origin} (${firstErr}).`,
    };
  }

  const runningModels: OllamaDiscoveredModel[] = [];
  const runningNames = new Set<string>();
  for (const m of psRes.data?.models || []) {
    const name = String(m.name || m.model || '').trim();
    if (!name || runningNames.has(name)) continue;
    runningNames.add(name);
    runningModels.push({
      name,
      sizeBytes: typeof m.size === 'number' ? m.size : undefined,
      family: m.details?.family,
      parameterSize: m.details?.parameter_size,
      isRunning: true,
      expiresAt: m.expires_at,
      source: 'ollama-ps',
    });
  }

  const installedModels: OllamaDiscoveredModel[] = [];
  const seenInstalled = new Set<string>();
  for (const m of tagsRes.data?.models || []) {
    const name = String(m.name || m.model || '').trim();
    if (!name || seenInstalled.has(name)) continue;
    seenInstalled.add(name);
    installedModels.push({
      name,
      sizeBytes: typeof m.size === 'number' ? m.size : undefined,
      family: m.details?.family,
      parameterSize: m.details?.parameter_size,
      isRunning: runningNames.has(name),
      source: 'ollama-tags',
    });
  }

  for (const m of v1ModelsRes.data?.data || []) {
    const name = String(m.id || '').trim();
    if (!name || seenInstalled.has(name) || runningNames.has(name)) continue;
    seenInstalled.add(name);
    installedModels.push({
      name,
      isRunning: false,
      source: 'openai-models',
    });
  }

  // Merge: running models first, then remaining installed models
  const allMap = new Map<string, OllamaDiscoveredModel>();
  for (const r of runningModels) allMap.set(r.name, r);
  for (const inst of installedModels) {
    if (!allMap.has(inst.name)) allMap.set(inst.name, inst);
  }

  return {
    reachable: true,
    resolvedOrigin,
    completionEndpoint,
    runningModels,
    installedModels,
    allModels: Array.from(allMap.values()),
  };
}

function postJsonSingleRequestNoTimeout(
  targetUrl: string,
  headers: Record<string, string>,
  payload: unknown
): Promise<{ status: number; ok: boolean; rawBody: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const bodyString = JSON.stringify(payload);
    const isHttps = parsed.protocol === 'https:';
    const mod = isHttps ? https : http;

    const req = mod.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port ? Number(parsed.port) : isHttps ? 443 : 80,
        path: `${parsed.pathname}${parsed.search}`,
        method: 'POST',
        timeout: 0,
        headers: {
          ...headers,
          'Content-Length': String(Buffer.byteLength(bodyString, 'utf8')),
        },
      },
      (res) => {
        res.setTimeout(0);
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          const rawBody = Buffer.concat(chunks).toString('utf8');
          const status = res.statusCode || 500;
          resolve({ status, ok: status >= 200 && status < 300, rawBody });
        });
        res.on('error', reject);
      }
    );

    req.setTimeout(0);
    req.on('socket', (socket) => {
      socket.setTimeout(0);
      socket.setKeepAlive(true);
    });
    req.on('error', reject);
    req.write(bodyString);
    req.end();
  });
}

async function postJsonNoTimeoutWithLocalhostFallback(
  targetUrl: string,
  headers: Record<string, string>,
  payload: unknown
): Promise<{ status: number; ok: boolean; data: Record<string, unknown> }> {
  const parsed = new URL(targetUrl);
  const candidates = [targetUrl];
  if (parsed.hostname.toLowerCase() === 'localhost') {
    const ipv4 = new URL(targetUrl);
    ipv4.hostname = '127.0.0.1';
    candidates.push(ipv4.toString());
  }

  let lastErr: unknown;
  for (const candidateUrl of candidates) {
    try {
      const resp = await postJsonSingleRequestNoTimeout(candidateUrl, headers, payload);
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(resp.rawBody) as Record<string, unknown>;
      } catch {
        data = {};
      }
      return { status: resp.status, ok: resp.ok, data };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Failed to reach Private LLM endpoint.');
}

export async function runPrivateLlmCall(params: {
  systemInstruction: string;
  userPrompt: string;
  expectJson?: boolean;
}): Promise<{ text: string; modelUsed: string; elapsedMs: number }> {
  const startedAt = Date.now();
  const settings = readStoredSettingsRaw();
  const baseUrl = (settings.privateLlmBaseUrl || 'http://localhost:11434').trim();
  if (!settings.privateLlmModel) {
    throw new Error(
      'No Private LLM model is selected. Open Settings, load your Ollama models, select one, and save.'
    );
  }

  const { endpoint, mode } = buildPrivateLlmCompletionTarget(baseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (settings.privateLlmAuthToken) {
    const headerName = settings.privateLlmAuthHeaderName || 'Authorization';
    const rawVal = settings.privateLlmAuthToken;
    headers[headerName] =
      headerName.toLowerCase() === 'authorization' && !rawVal.toLowerCase().startsWith('bearer ')
        ? `Bearer ${rawVal}`
        : rawVal;
  }

  const systemText = params.expectJson
    ? `${params.systemInstruction}\n\nRespond ONLY with a valid JSON object.`
    : params.systemInstruction;

  if (mode === 'ollama-native') {
    const resp = await postJsonNoTimeoutWithLocalhostFallback(endpoint, headers, {
      model: settings.privateLlmModel,
      stream: false,
      ...(params.expectJson ? { format: 'json' } : {}),
      messages: [
        { role: 'system', content: systemText },
        { role: 'user', content: params.userPrompt },
      ],
    });

    const data = resp.data as {
      message?: { content?: string };
      error?: string | { message?: string };
    };
    if (!resp.ok) {
      const errMsg = typeof data.error === 'string' ? data.error : data.error?.message;
      throw new Error(errMsg || `Ollama endpoint returned HTTP ${resp.status}`);
    }
    const text = data.message?.content?.trim() || '';
    if (!text) {
      throw new Error(`Private LLM (${settings.privateLlmModel}) returned an empty response.`);
    }
    return {
      text,
      modelUsed: settings.privateLlmModel,
      elapsedMs: Date.now() - startedAt,
    };
  }

  const sendOpenAiRequest = async (includeResponseFormat: boolean) => {
    const resp = await postJsonNoTimeoutWithLocalhostFallback(endpoint, headers, {
      model: settings.privateLlmModel,
      messages: [
        { role: 'system', content: systemText },
        { role: 'user', content: params.userPrompt },
      ],
      ...(includeResponseFormat ? { response_format: { type: 'json_object' } } : {}),
    });
    return {
      status: resp.status,
      ok: resp.ok,
      data: resp.data as {
        choices?: Array<{ message?: { content?: string } }>;
        message?: { content?: string };
        error?: string | { message?: string };
      },
    };
  };

  let attempt = await sendOpenAiRequest(Boolean(params.expectJson));
  if (!attempt.ok && params.expectJson && (attempt.status === 400 || attempt.status === 422)) {
    attempt = await sendOpenAiRequest(false);
  }

  if (!attempt.ok) {
    const errMsg =
      typeof attempt.data?.error === 'string'
        ? attempt.data.error
        : attempt.data?.error?.message;
    throw new Error(errMsg || `Private LLM endpoint returned HTTP ${attempt.status}`);
  }

  const text =
    attempt.data?.choices?.[0]?.message?.content?.trim() ||
    attempt.data?.message?.content?.trim() ||
    '';
  if (!text) {
    throw new Error(`Private LLM (${settings.privateLlmModel}) returned an empty response.`);
  }

  return {
    text,
    modelUsed: settings.privateLlmModel,
    elapsedMs: Date.now() - startedAt,
  };
}

export async function runProfileLlmJson<T>(params: {
  modelProfile: ModelProfileId;
  systemInstruction: string;
  userPrompt: string;
}): Promise<{ data: T; modelUsed: string }> {
  const result =
    params.modelProfile === 'anthropic'
      ? await runAnthropicCall({
          systemInstruction: params.systemInstruction,
          userPrompt: params.userPrompt,
          expectJson: true,
        })
      : await runGeminiCall({
          systemInstruction: params.systemInstruction,
          userPrompt: params.userPrompt,
          expectJson: true,
        });

  const parsed = extractJsonObject<T>(result.text);
  return { data: parsed, modelUsed: result.modelUsed };
}

export async function runQaLlm(params: {
  provider: 'gemini' | 'anthropic' | 'private';
  systemInstruction: string;
  userPrompt: string;
}): Promise<{ text: string; modelUsed: string; elapsedMs: number }> {
  const startedAt = Date.now();
  if (params.provider === 'anthropic') {
    const res = await runAnthropicCall({
      systemInstruction: params.systemInstruction,
      userPrompt: params.userPrompt,
      expectJson: true,
    });
    return { ...res, elapsedMs: Date.now() - startedAt };
  }
  if (params.provider === 'private') {
    return runPrivateLlmCall({
      systemInstruction: params.systemInstruction,
      userPrompt: params.userPrompt,
      expectJson: true,
    });
  }
  const res = await runGeminiCall({
    systemInstruction: params.systemInstruction,
    userPrompt: params.userPrompt,
    expectJson: true,
  });
  return { ...res, elapsedMs: Date.now() - startedAt };
}
