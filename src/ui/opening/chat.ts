// Переписка с другом после заставки — вместо анкеты. Только логика: кто что пишет и что из этого следует.
// Друг спрашивает, игрок отвечает своими словами; из ответов собирается своя партия.
// Нейросеть помогает понять идею (resolveIdea получает её ответ), но без неё переписка тоже доходит до конца.
import { content } from '../../content';
import { ideaLexicon, ideaSeeds, ideaThemes, nameParts, themeLexicon, type IdeaSeed, type IdeaThemeId } from '../../content/ideas';
import {
  analyzeIdea,
  audienceForIdea,
  cleanIdea,
  modelForIdea,
  themeForIdea,
  type BusinessModel,
  type CofounderSplit,
  type DifficultyId,
  type GoalId,
  type NewGameSetup,
  type ProductTypeId,
} from '../../core';

export type Stage = 'idea' | 'pickTheme' | 'ideas' | 'pickIdea' | 'audience' | 'name' | 'thinking' | 'pickType' | 'city' | 'partner' | 'goal' | 'done';

/** Идея, которую друг подкинул: от нейросети или из готовых. Тип продукта и аудитория уже известны. */
export interface IdeaOffer {
  text: string;
  productType: ProductTypeId;
  audienceId: string;
  businessModel: BusinessModel;
  /** Тема готовой идеи; у идей от нейросети её нет — определится по словам */
  themeId?: string;
}

/** Одно сообщение. Готовая реплика — ключ перевода; то, что написал игрок или нейросеть, — текст. */
export interface Line {
  from: 'friend' | 'me';
  key?: string;
  /** Числа для подстановки в реплику (деньги показываются как деньги) */
  params?: Record<string, number>;
  text?: string;
  /** Живая реплика друга: ждёт ответа нейросети, а пока не дождалась — стоит заготовка из key */
  live?: boolean;
  /** Живая реплика: на какой вопрос друг заодно предлагает варианты и просит ли игрок совета */
  ask?: Ask;
  help?: boolean;
}

/** Вопросы, на которые друг предлагает варианты ответа. */
export type Ask = 'audience' | 'name';

export interface ChatState {
  stage: Stage;
  lines: Line[];
  idea: string;
  audienceText: string;
  name: string;
  productType?: ProductTypeId;
  audienceId?: string;
  businessModel?: BusinessModel;
  /** Варианты ответа на текущий вопрос — от нейросети или готовые */
  options?: string[];
  /** Подсказка идей: какую тему выбрал игрок (null — любую) и что друг предложил */
  ideaTheme?: IdeaThemeId | null;
  offers?: IdeaOffer[];
  /** Идея взята из подсказки: тип продукта, аудитория и тема уже известны, по словам их не угадываем */
  picked?: boolean;
  themeId?: string;
  /** Город, где открывается компания: от него зависят цены, зарплаты, кандидаты и инвесторы */
  cityId?: string;
  /** Один или с другом — и как поделили компанию */
  cofounder?: CofounderSplit;
  goal?: GoalId;
}

/** Ответ нейросети на идею (как у aiAnalyzeIdea). */
export interface IdeaReviewLike {
  productType: ProductTypeId;
  audienceId: string;
  businessModel: BusinessModel;
  strengths: string;
  risks: string;
}

export interface QuickReply {
  id: string;
  key: string;
  /** Готовый текст вместо ключа перевода — для идей, которые придумала нейросеть */
  text?: string;
  params?: Record<string, number>;
}

/** Короче этого идея — просто слово, друг попросит рассказать подробнее. */
const MIN_IDEA = 12;
const TYPES = Object.keys(content.productTypes) as ProductTypeId[];
/** Все начинают в равных условиях: одни и те же деньги и расходы. Выбора сбережений в переписке нет. */
export const START_DIFFICULTY: DifficultyId = 'normal';
/** Друг называет стартовые деньги и спрашивает про город. */
const askCity = (): Line[] => [{ from: 'friend', key: 'opening.friend.startMoney', params: { cash: content.difficulties[START_DIFFICULTY].startCash } }, ...friend('askCity')];
const GOALS: GoalId[] = ['profit', 'valuation', 'sandbox'];
const PARTNER: CofounderSplit[] = ['equal', 'major', 'solo'];
/** Сколько идей друг подкидывает за раз. */
export const IDEAS_SHOWN = 3;
/** Города по порядку из данных игры. Первый в списке ближе всех к среднему по стране — он же берётся, когда выбора не было. */
const CITIES = content.cities.map((c) => c.id);
export const DEFAULT_CITY = CITIES[0];

const friend = (...keys: string[]): Line[] => keys.map((key) => ({ from: 'friend', key: `opening.friend.${key}` }));
/** Реакция друга на слова игрока: живая от нейросети, заготовка — если та не ответила. ask — на какой вопрос он заодно подкинет варианты. */
const liveLine = (key: string, ask?: Ask): Line => ({ from: 'friend', key: `opening.friend.${key}`, live: true, ...(ask ? { ask } : {}) });

/** Игрок не отвечает, а спрашивает или просит помочь: тогда друг советует, а вопрос остаётся. */
const HELP_WORDS = /подскаж|не знаю|без понятия|хз|помоги|посоветуй|как думаешь|что думаешь|предложи|придумай|варианты|help|no idea|not sure|suggest/i;
export function asksForHelp(text: string): boolean {
  return /\?\s*$/.test(text) || HELP_WORDS.test(text);
}

/** Готовые варианты, если нейросеть не ответила: кто платит — по аудиториям типа продукта; названия — из слогов, по словам идеи. */
export function fallbackOptions(s: ChatState, ask: Ask, audienceNames: (id: string) => string): string[] {
  if (ask === 'audience') {
    const type = s.productType ?? analyzeIdea(s.idea, ideaLexicon, content).productType ?? 'saas';
    return content.productTypes[type].audiences.slice(0, 3).map((a) => audienceNames(a.id));
  }
  let hash = 0;
  for (const ch of s.idea) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const { starts, ends } = nameParts;
  return [0, 1, 2].map((i) => starts[(hash + i * 5) % starts.length]! + ends[(hash + i * 7) % ends.length]!);
}
const say = (s: ChatState, stage: Stage, ...lines: Line[]): ChatState => ({ ...s, stage, lines: [...s.lines, ...lines] });

export function startChat(): ChatState {
  return { stage: 'idea', lines: friend('hello', 'askIdea'), idea: '', audienceText: '', name: '' };
}

/** Игрок написал своими словами. */
export function reply(s: ChatState, raw: string): ChatState {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return s;
  const me: Line = { from: 'me', text };
  // Просит совета или спрашивает — друг отвечает по делу, а вопрос остаётся тем же.
  if ((s.stage === 'audience' || s.stage === 'name') && asksForHelp(text)) return say(s, s.stage, me, { from: 'friend', key: 'opening.friend.helpFallback', live: true, ask: s.stage, help: true });
  if (s.stage === 'idea') {
    if (asksForHelp(text) && text.length < 40) return say(s, 'pickTheme', me, ...friend('askTheme'));
    if (text.length < MIN_IDEA) return say(s, 'idea', me, ...friend('tooShort'));
    return say({ ...s, idea: cleanIdea(text), options: [] }, 'audience', me, liveLine('likeIt', 'audience'), ...friend('askAudience'));
  }
  if (s.stage === 'audience') return say({ ...s, audienceText: text, options: [] }, 'name', me, liveLine('audienceOk', 'name'), ...friend('askName'));
  if (s.stage === 'name') return say({ ...s, name: text.slice(0, 40), options: [] }, 'thinking', me, ...friend('thinking'));
  return s;
}

/** Кнопки-ответы для текущего шага. */
export function quickReplies(s: ChatState): QuickReply[] {
  // Не знаешь, что придумать, — друг подкинет идею.
  if (s.stage === 'idea') return [{ id: 'askIdeas', key: 'opening.me.askIdeas' }];
  if (s.stage === 'pickTheme') return [...ideaThemes.map((id) => ({ id: `theme:${id}`, key: `new.themes.${id}` })), { id: 'theme:any', key: 'opening.me.anyTheme' }];
  if (s.stage === 'pickIdea')
    return [
      ...(s.offers ?? []).map((o, i) => ({ id: `idea:${i}`, key: '', text: o.text })),
      { id: 'moreIdeas', key: 'opening.me.moreIdeas' },
      { id: 'ownIdea', key: 'opening.me.ownIdea' },
    ];
  // Кто платит и как назвать: варианты от друга, «спроси у друга», а у названия — ещё «пока без названия».
  if (s.stage === 'audience' || s.stage === 'name')
    return [
      ...(s.options ?? []).map((text, i) => ({ id: `opt:${i}`, key: '', text })),
      { id: 'askFriend', key: 'opening.me.askFriend' },
      ...(s.stage === 'name' ? [{ id: 'skipName', key: 'opening.me.skipName' }] : []),
    ];
  if (s.stage === 'pickType') return TYPES.map((id) => ({ id, key: `opening.type.${id}` }));
  if (s.stage === 'city') return CITIES.map((id) => ({ id, key: `cities.${id}.name` }));
  if (s.stage === 'partner') return PARTNER.map((id) => ({ id, key: `opening.me.partner.${id}` }));
  if (s.stage === 'goal') return GOALS.map((id) => ({ id, key: `opening.me.goal.${id}` }));
  return [];
}

/** Всё, что игрок рассказал об идее, одним текстом — для разбора по словам. */
const story = (s: ChatState) => `${s.idea}. ${s.audienceText}`;

/** Тип продукта понятен: подбираем аудиторию и способ заработка по словам игрока. */
function withType(s: ChatState, productType: ProductTypeId): ChatState {
  return {
    ...s,
    productType,
    audienceId: audienceForIdea(story(s), productType, ideaLexicon, content),
    businessModel: modelForIdea(story(s), productType, ideaLexicon),
  };
}

/** Игрок нажал кнопку-ответ. */
export function choose(s: ChatState, id: string): ChatState {
  const option = quickReplies(s).find((o) => o.id === id);
  if (!option) return s;
  const me: Line = option.text !== undefined ? { from: 'me', text: option.text } : { from: 'me', key: option.key, ...(option.params ? { params: option.params } : {}) };
  if (s.stage === 'idea') return say(s, 'pickTheme', me, ...friend('askTheme'));
  if (s.stage === 'pickTheme') {
    const theme = id === 'theme:any' ? null : (id.slice('theme:'.length) as IdeaThemeId);
    return say({ ...s, ideaTheme: theme, offers: [] }, 'ideas', me, ...friend('lookingIdeas'));
  }
  if (s.stage === 'pickIdea') {
    if (id === 'moreIdeas') return say(s, 'ideas', me, ...friend('lookingIdeas'));
    if (id === 'ownIdea') return say({ ...s, offers: [] }, 'idea', me, ...friend('writeOwn'));
    const offer = s.offers?.[Number(id.slice('idea:'.length))];
    if (!offer) return s;
    // Взятая идея — как будто игрок написал её сам; тип продукта и аудитория уже известны.
    return say(
      { ...s, idea: cleanIdea(offer.text), productType: offer.productType, audienceId: offer.audienceId, businessModel: offer.businessModel, picked: true, ...(offer.themeId ? { themeId: offer.themeId } : {}) },
      'audience',
      me,
      liveLine('likeIt', 'audience'),
      ...friend('askAudience'),
    );
  }
  if ((s.stage === 'audience' || s.stage === 'name') && id.startsWith('opt:')) {
    const option = s.options?.[Number(id.slice(4))];
    return option ? reply(s, option) : s;
  }
  if ((s.stage === 'audience' || s.stage === 'name') && id === 'askFriend') return say(s, s.stage, me, { from: 'friend', key: 'opening.friend.helpFallback', live: true, ask: s.stage, help: true });
  if (s.stage === 'name') return say({ ...s, name: '' }, 'thinking', me, ...friend('thinking'));
  if (s.stage === 'pickType') return say(withType(s, id as ProductTypeId), 'city', me, ...friend(`react.${id}`), ...askCity());
  // Друг отвечает тем, что известно о городе: его описание лежит рядом с данными городов.
  if (s.stage === 'city') return say({ ...s, cityId: id }, 'partner', me, { from: 'friend', key: `cities.${id}.note` }, ...friend('askPartner'));
  // Друг предлагает открыться вместе: ответ решает, будет ли у компании второй основатель.
  if (s.stage === 'partner') return say({ ...s, cofounder: id as CofounderSplit }, 'goal', me, ...friend(`partner.${id}`, 'askGoal'));
  if (s.stage === 'goal') return say({ ...s, goal: id as GoalId }, 'done', me, ...friend(`goal.${id}`, 'bye', 'byeSleep'));
  return s;
}

/** Друг подобрал идеи — показывает их кнопками. Пусто — честно говорит, что не придумал, и ждёт своих слов. */
export function offerIdeas(s: ChatState, offers: IdeaOffer[]): ChatState {
  if (s.stage !== 'ideas') return s;
  if (offers.length === 0) return say({ ...s, offers: [] }, 'idea', ...friend('noIdeas'));
  return say({ ...s, offers: offers.slice(0, IDEAS_SHOWN) }, 'pickIdea', ...friend('ideasHere'));
}

/**
 * Готовые идеи по теме: по возможности не те, что уже показаны. random — для повторяемых проверок.
 * Нужны, когда нейросети нет или она не ответила.
 */
export function readyIdeas(theme: IdeaThemeId | null, shown: string[], random: () => number = Math.random): IdeaSeed[] {
  const pool = ideaSeeds.filter((seed) => theme === null || seed.theme === theme);
  const fresh = pool.filter((seed) => !shown.includes(seed.id));
  const from = (fresh.length >= IDEAS_SHOWN ? fresh : pool).slice();
  const out: IdeaSeed[] = [];
  while (out.length < IDEAS_SHOWN && from.length > 0) out.push(from.splice(Math.floor(random() * from.length), 1)[0]!);
  return out;
}

/**
 * Друг подумал над идеей. Есть ответ нейросети — он пересказывает её разбор своими словами.
 * Нет — понимает по словам; не понял — спрашивает кнопками, что это за продукт.
 */
export function resolveIdea(s: ChatState, review: IdeaReviewLike | null): ChatState {
  if (s.stage !== 'thinking') return s;
  if (review) {
    // Идея из подсказки уже знает свой тип: разбор нейросети добавляет только сильные стороны и риски.
    const next = s.picked ? s : { ...s, productType: review.productType, audienceId: review.audienceId, businessModel: review.businessModel };
    const lines: Line[] = [];
    if (review.strengths) lines.push(...friend('strong'), { from: 'friend', text: review.strengths });
    if (review.risks) lines.push(...friend('risk'), { from: 'friend', text: review.risks });
    if (lines.length === 0) lines.push(...friend(`react.${next.productType ?? review.productType}`));
    return say(next, 'city', ...lines, ...askCity());
  }
  if (s.picked && s.productType) return say(s, 'city', ...friend(`react.${s.productType}`), ...askCity());
  const guess = analyzeIdea(story(s), ideaLexicon, content).productType;
  if (!guess) return say(s, 'pickType', ...friend('askType'));
  return say(withType(s, guess), 'city', ...friend(`react.${guess}`), ...askCity());
}

/** Партия из переписки. Начальное число и обычное название приходят снаружи: логика остаётся повторяемой. */
export function chatSetup(s: ChatState, seed: number, defaultName: string): NewGameSetup {
  const productType = s.productType ?? 'saas';
  const themeId = s.themeId ?? themeForIdea(story(s), themeLexicon);
  return {
    seed,
    companyName: s.name || defaultName,
    idea: s.idea,
    ...(themeId ? { themeId } : {}),
    productType,
    audienceId: s.audienceId ?? audienceForIdea(story(s), productType, ideaLexicon, content),
    businessModel: s.businessModel ?? modelForIdea(story(s), productType, ideaLexicon),
    goal: s.goal ?? 'profit',
    ...(s.cofounder && s.cofounder !== 'solo' ? { cofounder: s.cofounder } : {}),
    difficulty: START_DIFFICULTY,
    ...((s.cityId ?? DEFAULT_CITY) ? { cityId: s.cityId ?? DEFAULT_CITY } : {}),
  };
}

/** Номер живой реплики друга, которая ещё ждёт нейросеть; null — таких нет. */
export function pendingLive(s: ChatState): number | null {
  const i = s.lines.findIndex((l) => l.live);
  return i < 0 ? null : i;
}

/**
 * Нейросеть ответила (text и варианты) или нет (null — остаётся заготовка, варианты готовые).
 * Варианты ставятся, только если вопрос, на который они, всё ещё открыт.
 */
export function settleLive(s: ChatState, index: number, text: string | null, options: string[] = []): ChatState {
  const line = s.lines[index];
  if (!line?.live) return s;
  const settled: Line = { from: line.from, ...(line.key ? { key: line.key } : {}), ...(text ? { text } : {}) };
  const next = { ...s, lines: s.lines.map((l, i) => (i === index ? settled : l)) };
  return line.ask && line.ask === s.stage && options.length > 0 ? { ...next, options } : next;
}
