// AI-разъём со стороны игры. Любая неудача (нет посредника, нет сети, долгий ответ, кривой ответ)
// возвращает null — экран молча берёт запасной путь: разбор по словам и готовые идеи.
import { content } from '../content';
import { ideaLexicon } from '../content/ideas';
import { checkIdeaAnswer, cleanIdea, type IdeaVerdict, type TalkOutcome } from '../core';
import { AI_ROUTES, type AiAnalyzeRequest, type AiAnalyzeResponse, type AiIdeasRequest, type AiIdeasResponse, type AiLang, type AiStatus, type AiTalkRequest, type AiTalkResponse, type AiFriendRequest, type AiFriendResponse } from './protocol';

const TIMEOUT_MS = 45_000;

export interface IdeaReview extends IdeaVerdict {
  strengths: string;
  risks: string;
}

export interface SuggestedIdea extends IdeaVerdict {
  text: string;
}

async function call<T>(url: string, body?: unknown, timeoutMs = TIMEOUT_MS): Promise<T | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: abort.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const text = (x: unknown, max: number): string => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Есть ли сейчас живая нейросеть. В собранной для пересылки игре посредника нет — ответ false. */
export async function aiAvailable(): Promise<boolean> {
  const status = await call<AiStatus>(AI_ROUTES.status, undefined, 4000);
  return status?.available === true;
}

/** Разбор идеи нейросетью. Тип, аудитория и доход проходят ту же проверку, что и любой чужой ответ. */
export async function aiAnalyzeIdea(idea: string, lang: AiLang): Promise<IdeaReview | null> {
  const clean = cleanIdea(idea);
  if (!clean) return null;
  const raw = await call<AiAnalyzeResponse>(AI_ROUTES.analyze, { idea: clean, lang } satisfies AiAnalyzeRequest);
  const verdict = checkIdeaAnswer(raw, clean, ideaLexicon, content);
  if (!raw || !verdict) return null;
  return { ...verdict, strengths: text(raw.strengths, 400), risks: text(raw.risks, 400) };
}

/** Свежие идеи от нейросети. Идеи с неизвестным типом продукта или пустым текстом отбрасываются. */
export async function aiSuggestIdeas(theme: string | null, lang: AiLang): Promise<SuggestedIdea[] | null> {
  const raw = await call<AiIdeasResponse>(AI_ROUTES.ideas, { theme, lang } satisfies AiIdeasRequest);
  if (!raw || !Array.isArray(raw.ideas)) return null;
  const out: SuggestedIdea[] = [];
  for (const item of raw.ideas) {
    const ideaText = cleanIdea(text(item?.text, 1000));
    const verdict = checkIdeaAnswer(item, ideaText, ideaLexicon, content);
    if (ideaText && verdict) out.push({ ...verdict, text: ideaText });
  }
  return out.length > 0 ? out : null;
}

/**
 * Реплика сотрудника в разговоре один на один. Исход принимается только из трёх известных значений;
 * что угодно другое считается «без изменений». Пустой ответ — как будто ответа не было.
 */
export async function aiTalk(request: AiTalkRequest): Promise<{ reply: string; outcome: TalkOutcome } | null> {
  const raw = await call<AiTalkResponse>(AI_ROUTES.talk, request);
  const reply = text(raw?.reply, 500);
  if (!raw || !reply) return null;
  const outcome: TalkOutcome = raw.outcome === 'better' || raw.outcome === 'worse' ? raw.outcome : 'same';
  return { reply, outcome };
}

/** Сколько ждать живую реплику друга: дольше — друг говорит заготовку, переписка не замирает. */
const FRIEND_TIMEOUT_MS = 8000;

/** Ответ друга: реплика и варианты ответа кнопками. */
export interface FriendAnswer {
  reply: string;
  options: string[];
}

/** Варианты ответа от нейросети: строки, без пустых и повторов, не больше трёх, короткие. Названия — ещё короче и без кавычек. */
export function cleanOptions(raw: unknown, ask: AiFriendRequest['ask']): string[] {
  if (!Array.isArray(raw)) return [];
  const max = ask === 'name' ? 40 : 140;
  const out: string[] = [];
  for (const item of raw) {
    const option = text(item, 400).replace(ask === 'name' ? /["«»“”']/g : /^$/, '');
    if (!option || option.length > max || out.some((o) => o.toLowerCase() === option.toLowerCase())) continue;
    out.push(option);
    if (out.length === 3) break;
  }
  return out;
}

/** Живая реплика старого друга в переписке. Пустой или неудачный ответ — null: игра берёт заготовку. */
export async function aiFriend(request: AiFriendRequest): Promise<FriendAnswer | null> {
  const raw = await call<AiFriendResponse>(AI_ROUTES.friend, request, FRIEND_TIMEOUT_MS);
  const reply = text(raw?.reply, 400);
  return reply ? { reply, options: cleanOptions(raw?.options, request.ask) } : null;
}
