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
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      const candidate = fenceStripped.slice(firstBrace, lastBrace + 1);
      return JSON.parse(candidate) as T;
    }
    throw new Error('LLM response did not contain a valid JSON object.');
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

export async function runPrivateLlmCall(params: {
  systemInstruction: string;
  userPrompt: string;
  expectJson?: boolean;
}): Promise<{ text: string; modelUsed: string }> {
  const settings = readStoredSettingsRaw();
  if (!settings.privateLlmBaseUrl || !settings.privateLlmModel) {
    throw new Error(
      'Custom Private LLM Base URL and Model Identifier must be configured in Settings first.'
    );
  }

  const endpoint = validateHttpUrl(settings.privateLlmBaseUrl);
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

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 180000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers,
      body: JSON.stringify({
        model: settings.privateLlmModel,
        messages: [
          { role: 'system', content: systemText },
          { role: 'user', content: params.userPrompt },
        ],
        ...(params.expectJson ? { response_format: { type: 'json_object' } } : {}),
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };

    if (!res.ok) {
      throw new Error(
        data?.error?.message || `Private LLM endpoint returned HTTP ${res.status}`
      );
    }

    const text = data.choices?.[0]?.message?.content?.trim() || '';
    if (!text) {
      throw new Error(`Private LLM (${settings.privateLlmModel}) returned an empty response.`);
    }

    return { text, modelUsed: settings.privateLlmModel };
  } finally {
    clearTimeout(timeout);
  }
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
}): Promise<{ text: string; modelUsed: string }> {
  if (params.provider === 'anthropic') {
    return runAnthropicCall({
      systemInstruction: params.systemInstruction,
      userPrompt: params.userPrompt,
      expectJson: true,
    });
  }
  if (params.provider === 'private') {
    return runPrivateLlmCall({
      systemInstruction: params.systemInstruction,
      userPrompt: params.userPrompt,
      expectJson: true,
    });
  }
  return runGeminiCall({
    systemInstruction: params.systemInstruction,
    userPrompt: params.userPrompt,
    expectJson: true,
  });
}
