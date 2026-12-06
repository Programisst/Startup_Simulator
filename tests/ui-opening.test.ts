// Сцена после заставки: переписка с другом вместо анкеты. Друг спрашивает, игрок отвечает своими словами,
// из ответов собирается своя компания. Нейросеть помогает понять идею, но без неё переписка тоже доходит до конца.
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { createGame } from '../src/core';
import i18n from '../src/ui/i18n';
import { chatSetup, choose, fallbackOptions, offerIdeas, pendingLive, quickReplies, readyIdeas, reply, resolveIdea, settleLive, startChat, type ChatState } from '../src/ui/opening/chat';

const friendKeys = (s: ChatState) => s.lines.filter((l) => l.from === 'friend' && l.key).map((l) => l.key!);
const lastFriend = (s: ChatState) => [...s.lines].reverse().find((l) => l.from === 'friend')!;

/** Довести переписку до места, где друг думает над идеей. */
function upToThinking(idea: string, who = 'Малый бизнес, им некогда возиться с бумагами'): ChatState {
  let s = startChat();
  s = reply(s, idea);
  s = reply(s, who);
  return reply(s, 'Счётчик');
}

const REVIEW = {
  productType: 'marketplace' as const,
  audienceId: content.productTypes.marketplace.audiences[0]!.id,
  businessModel: 'commission' as const,
  strengths: 'Срочная реальная проблема.',
  risks: 'Главный риск — доверие.',
};

describe('переписка с другом', () => {
  it('начинается с друга: он здоровается и спрашивает про идею', () => {
    const s = startChat();
    expect(s.stage).toBe('idea');
    expect(s.lines.every((l) => l.from === 'friend')).toBe(true);
    expect(s.lines.length).toBeGreaterThanOrEqual(2);
  });

  it('слишком короткую идею друг просит рассказать подробнее', () => {
    const s = reply(startChat(), 'еда');
    expect(s.stage).toBe('idea');
    expect(lastFriend(s).key).toBe('opening.friend.tooShort');
    expect(s.lines.some((l) => l.from === 'me' && l.text === 'еда')).toBe(true);
  });

  it('после идеи спрашивает, кто платит, потом название, потом думает', () => {
    let s = reply(startChat(), 'Сервис, который сам выставляет счета клиентам малого бизнеса');
    expect(s.stage).toBe('audience');
    s = reply(s, 'Владельцы кафе и салонов');
    expect(s.stage).toBe('name');
    s = reply(s, 'Счётчик');
    expect(s.stage).toBe('thinking');
    expect(s.name).toBe('Счётчик');
  });

  it('название можно пропустить — компания получит обычное имя', () => {
    let s = reply(startChat(), 'Сервис, который сам выставляет счета клиентам малого бизнеса');
    s = reply(s, 'Кафе');
    expect(quickReplies(s).map((o) => o.id)).toContain('skipName');
    s = choose(s, 'skipName');
    expect(s.stage).toBe('thinking');
    expect(s.name).toBe('');
  });

  it('ответ нейросети: друг пересказывает сильную сторону и риск, тип продукта берётся из ответа', () => {
    const s = resolveIdea(upToThinking('Приложение, где мамы находят няню рядом с домом'), REVIEW);
    expect(s.stage).toBe('city');
    expect(s.productType).toBe('marketplace');
    expect(s.businessModel).toBe('commission');
    const texts = s.lines.map((l) => l.text);
    expect(texts).toContain('Срочная реальная проблема.');
    expect(texts).toContain('Главный риск — доверие.');
  });

  it('без нейросети идея разбирается по словам', () => {
    const s = resolveIdea(upToThinking('Мобильное приложение-трекер привычек: сон, вода, зарядка'), null);
    expect(s.stage).toBe('city');
    expect(s.productType).toBe('mobile');
  });

  it('без нейросети и без понятных слов друг предлагает варианты кнопками', () => {
    let s = resolveIdea(upToThinking('Штука, которая делает жизнь лучше', 'Все, кому понравится'), null);
    expect(s.stage).toBe('pickType');
    const options = quickReplies(s).map((o) => o.id);
    expect(options).toEqual(Object.keys(content.productTypes));
    s = choose(s, 'saas');
    expect(s.productType).toBe('saas');
    expect(s.audienceId).toBeTruthy();
    expect(s.stage).toBe('city');
  });

  it('стартовые деньги у всех одни: друг называет их и сразу спрашивает город; цель — цель партии; в конце друг прощается', () => {
    let s = resolveIdea(upToThinking('Сервис, который сам выставляет счета клиентам малого бизнеса'), null);
    expect(s.stage).toBe('city');
    // Выбора сбережений нет: игра по сети, все начинают в равных условиях.
    expect(s.lines.some((l) => l.key?.startsWith('opening.me.savings'))).toBe(false);
    expect(s.lines.find((l) => l.key === 'opening.friend.startMoney')?.params?.cash).toBe(content.difficulties.normal.startCash);
    // Город: кнопки — все города из данных игры; друг отвечает тем, что о городе известно.
    expect(s.lines.at(-1)?.key).toBe('opening.friend.askCity');
    expect(quickReplies(s).map((o) => o.id)).toEqual(content.cities.map((c) => c.id));
    s = choose(s, 'sanJose');
    expect(s.stage).toBe('partner');
    expect(s.cityId).toBe('sanJose');
    expect(s.lines.some((l) => l.from === 'me' && l.key === 'cities.sanJose.name')).toBe(true);
    expect(s.lines.some((l) => l.from === 'friend' && l.key === 'cities.sanJose.note')).toBe(true);
    // Друг предлагает открыться вместе: поровну, 60 на 40 или одному.
    expect(s.lines.at(-1)?.key).toBe('opening.friend.askPartner');
    expect(quickReplies(s).map((o) => o.id)).toEqual(['equal', 'major', 'solo']);
    s = choose(s, 'equal');
    expect(s.stage).toBe('goal');
    expect(s.lines.some((l) => l.from === 'friend' && l.key === 'opening.friend.partner.equal')).toBe(true);
    expect(quickReplies(s).map((o) => o.id)).toEqual(['profit', 'valuation', 'sandbox']);
    s = choose(s, 'valuation');
    expect(s.stage).toBe('done');
    expect(s.goal).toBe('valuation');
    // Выбранный город попадает в партию и меняет её.
    const setup = chatSetup(s, 3, 'Моя компания');
    expect(setup.cityId).toBe('sanJose');
    expect(createGame(setup, content).city?.id).toBe('sanJose');
    expect(setup.difficulty).toBe('normal');
    expect(createGame(setup, content).cash).toBe(content.difficulties.normal.startCash);
    expect(createGame(setup, content).livingCostPerMonth).toBeGreaterThan(content.difficulties.normal.livingCostPerMonth);
    // Вдвоём: у друга половина компании.
    expect(setup.cofounder).toBe('equal');
    expect(createGame(setup, content).cofounder?.share).toBe(0.5);
  });

  it('из переписки собирается партия: своя идея, название, тема', () => {
    let s = resolveIdea(upToThinking('Сервис для малого бизнеса: счета, акты и напоминания клиентам об оплате'), null);
    s = choose(choose(choose(s, 'denver'), 'solo'), 'profit');
    const setup = chatSetup(s, 5, 'Моя компания');
    expect(setup.cityId).toBe('denver');
    // Один — друга в партии нет.
    expect(setup.cofounder).toBeUndefined();
    expect(setup.companyName).toBe('Счётчик');
    expect(setup.idea).toContain('напоминания');
    expect(setup.seed).toBe(5);
    expect(() => createGame(setup, content)).not.toThrow();
  });

  it('каждая реплика и кнопка переписки есть в файле перевода', () => {
    let s = startChat();
    s = reply(s, 'еда');
    s = reply(s, 'Сервис, который сам выставляет счета клиентам малого бизнеса');
    s = reply(s, 'Кафе');
    const keys = [...friendKeys(s), ...quickReplies(s).map((o) => o.key)];
    s = choose(s, 'skipName');
    let unknown = resolveIdea(s, null);
    keys.push(...friendKeys(unknown), ...quickReplies(unknown).map((o) => o.key));
    unknown = choose(unknown, 'ai');
    keys.push(...friendKeys(unknown), ...quickReplies(unknown).map((o) => o.key));
    // Реплика друга о городе своя у каждого города — проверяем все.
    for (const c of content.cities) keys.push(...choose(unknown, c.id).lines.filter((l) => l.key).map((l) => l.key!));
    unknown = choose(unknown, content.cities[0]!.id);
    keys.push(...quickReplies(unknown).map((o) => o.key));
    // Один или вдвоём: у каждого ответа своя реплика друга.
    for (const id of ['equal', 'major', 'solo']) keys.push(...choose(unknown, id).lines.filter((l) => l.key).map((l) => l.key!));
    unknown = choose(unknown, 'major');
    keys.push(...quickReplies(unknown).map((o) => o.key));
    unknown = choose(unknown, 'sandbox');
    keys.push(...friendKeys(unknown), ...unknown.lines.filter((l) => l.key).map((l) => l.key!));
    const missing = [...new Set(keys)].filter((k) => !i18n.exists(k));
    expect(missing).toEqual([]);
  });

  it('на идею и на «кто платит» друг реагирует живо: реплика ждёт нейросеть, без неё — заготовка', () => {
    let s = reply(startChat(), 'Сервис, который сам выставляет счета клиентам малого бизнеса');
    const live = pendingLive(s);
    expect(live).not.toBeNull();
    expect(s.lines[live!]!.key).toBe('opening.friend.likeIt');
    // Пока друг «думает», дальше переписка не идёт, но вопрос уже стоит в очереди.
    expect(s.stage).toBe('audience');
    s = settleLive(s, live!, 'Счета — это вечная боль, я сам с этим мучился.');
    expect(s.lines[live!]!.text).toBe('Счета — это вечная боль, я сам с этим мучился.');
    expect(pendingLive(s)).toBeNull();

    s = reply(s, 'Владельцы кафе');
    const second = pendingLive(s)!;
    s = settleLive(s, second, null);
    expect(s.lines[second]!.text).toBeUndefined();
    expect(i18n.exists(s.lines[second]!.key!)).toBe(true);
    expect(pendingLive(s)).toBeNull();
  });
});

describe('друг подкидывает идею', () => {
  const OFFERS = [
    { text: 'Сервис, который сам напоминает клиентам об оплате счетов', productType: 'saas' as const, audienceId: 'smallBusiness', businessModel: 'subscription' as const },
    { text: 'Приложение, где соседи делятся едой, которая скоро испортится', productType: 'marketplace' as const, audienceId: 'everyone', businessModel: 'commission' as const, themeId: 'food' },
  ];
  const keysOf = (s: ChatState) => [...friendKeys(s), ...quickReplies(s).filter((o) => o.key).map((o) => o.key)];

  it('на первом вопросе есть кнопка «подкинь»; дальше друг спрашивает тему — все темы и «любая»', () => {
    let s = startChat();
    expect(quickReplies(s).map((o) => o.id)).toEqual(['askIdeas']);
    s = choose(s, 'askIdeas');
    expect(s.stage).toBe('pickTheme');
    expect(lastFriend(s).key).toBe('opening.friend.askTheme');
    expect(quickReplies(s).map((o) => o.id)).toEqual([...['finance', 'health', 'education', 'games', 'food', 'travel', 'work', 'creative', 'family', 'city', 'dev'].map((id) => `theme:${id}`), 'theme:any']);
    const any = choose(s, 'theme:any');
    expect(any).toMatchObject({ stage: 'ideas', ideaTheme: null });
    const food = choose(s, 'theme:food');
    expect(food).toMatchObject({ stage: 'ideas', ideaTheme: 'food' });
    expect(lastFriend(food).key).toBe('opening.friend.lookingIdeas');
  });

  it('идеи приходят кнопками с готовым текстом; взятая идея — как свой ответ, тип продукта уже известен', () => {
    let s = offerIdeas(choose(choose(startChat(), 'askIdeas'), 'theme:food'), OFFERS);
    expect(s.stage).toBe('pickIdea');
    expect(quickReplies(s).map((o) => o.text ?? o.id)).toEqual([OFFERS[0]!.text, OFFERS[1]!.text, 'moreIdeas', 'ownIdea']);
    s = choose(s, 'idea:1');
    expect(s.stage).toBe('audience');
    expect(s.idea).toBe(OFFERS[1]!.text);
    expect(s.lines.at(-3)).toEqual({ from: 'me', text: OFFERS[1]!.text });
    expect(s).toMatchObject({ productType: 'marketplace', audienceId: 'everyone', businessModel: 'commission', picked: true, themeId: 'food' });
    // Дальше всё как обычно: кто платит, название, разбор — но тип продукта не угадывается заново.
    s = reply(reply(s, 'Соседи в многоэтажках'), 'Делись');
    const guessed = resolveIdea(s, null);
    expect(guessed.stage).toBe('city');
    expect(guessed.productType).toBe('marketplace');
    const reviewed = resolveIdea(s, { ...REVIEW, productType: 'saas', audienceId: 'smallBusiness', businessModel: 'subscription' });
    expect(reviewed.productType).toBe('marketplace');
    expect(reviewed.lines.map((l) => l.text)).toContain('Срочная реальная проблема.');
    const setup = chatSetup(choose(choose(guessed, 'austin'), 'profit'), 1, 'X');
    expect(setup).toMatchObject({ productType: 'marketplace', audienceId: 'everyone', businessModel: 'commission', themeId: 'food', idea: OFFERS[1]!.text });
    expect(() => createGame(setup, content)).not.toThrow();
  });

  it('«ещё варианты» — друг думает снова; «напишу сам» — назад к своим словам; ничего не придумал — тоже назад', () => {
    const offered = offerIdeas(choose(choose(startChat(), 'askIdeas'), 'theme:any'), OFFERS);
    const more = choose(offered, 'moreIdeas');
    expect(more.stage).toBe('ideas');
    expect(more.offers).toEqual(OFFERS);
    const own = choose(offered, 'ownIdea');
    expect(own.stage).toBe('idea');
    expect(lastFriend(own).key).toBe('opening.friend.writeOwn');
    expect(reply(own, 'Сервис для репетиторов: расписание и оплата уроков').stage).toBe('audience');
    const empty = offerIdeas(choose(choose(startChat(), 'askIdeas'), 'theme:any'), []);
    expect(empty.stage).toBe('idea');
    expect(lastFriend(empty).key).toBe('opening.friend.noIdeas');
    // Вне подбора идеи не принимаются.
    expect(offerIdeas(startChat(), OFFERS)).toEqual(startChat());
  });

  it('готовые идеи — по теме, без повторов, и все с текстом', () => {
    const seq = [0.1, 0.5, 0.9, 0.3, 0.7];
    let i = 0;
    const random = () => seq[i++ % seq.length]!;
    for (const theme of ['finance', 'food', 'dev', null] as const) {
      const ideas = readyIdeas(theme, [], random);
      expect(ideas.length).toBeGreaterThan(0);
      expect(ideas.length).toBeLessThanOrEqual(3);
      expect(new Set(ideas.map((x) => x.id)).size).toBe(ideas.length);
      for (const idea of ideas) {
        if (theme) expect(idea.theme).toBe(theme);
        expect(i18n.exists(`new.ideas.${idea.id}`), idea.id).toBe(true);
      }
    }
    // «Ещё варианты» без темы не повторяют только что показанные; в теме, где всего три идеи, повтор неизбежен.
    const first = readyIdeas(null, [], () => 0);
    const again = readyIdeas(null, first.map((x) => x.id), () => 0);
    expect(again.filter((x) => first.some((f) => f.id === x.id))).toEqual([]);
  });

  it('все реплики и кнопки подсказки есть в переводе', () => {
    let s = choose(startChat(), 'askIdeas');
    const keys = keysOf(startChat());
    keys.push(...keysOf(s));
    s = choose(s, 'theme:any');
    keys.push(...friendKeys(s));
    s = offerIdeas(s, OFFERS);
    keys.push(...keysOf(s), ...keysOf(choose(s, 'ownIdea')), ...friendKeys(offerIdeas(choose(choose(startChat(), 'askIdeas'), 'theme:any'), [])));
    expect([...new Set(keys)].filter((k) => !i18n.exists(k))).toEqual([]);
  });
});

describe('с другом можно советоваться', () => {
  /** Идея рассказана, и реакция друга уже пришла (без вариантов): идёт вопрос «кто платит». */
  const toAudience = () => {
    const s = reply(startChat(), 'Приложение, которое помогает найти свободную парковку в центре города');
    return settleLive(s, pendingLive(s)!, null, []);
  };
  const live = (s: ChatState) => s.lines[pendingLive(s)!]!;

  it('после идеи друг откликается и заодно предлагает варианты, кто платит; после ответа — варианты названия', () => {
    let s = reply(startChat(), 'Приложение, которое помогает найти свободную парковку в центре города');
    expect(s.stage).toBe('audience');
    expect(live(s)).toMatchObject({ live: true, ask: 'audience' });
    s = settleLive(s, pendingLive(s)!, 'Ого, больная тема.', ['Водители в центре', 'Владельцы парковок', 'Торговые центры']);
    expect(quickReplies(s).map((o) => o.text ?? o.id)).toEqual(['Водители в центре', 'Владельцы парковок', 'Торговые центры', 'askFriend']);
    // Вариант — как свой ответ.
    s = choose(s, 'opt:1');
    expect(s).toMatchObject({ stage: 'name', audienceText: 'Владельцы парковок', options: [] });
    expect(live(s)).toMatchObject({ ask: 'name' });
    s = settleLive(s, pendingLive(s)!, 'Логично.', ['Паркуйся', 'Место', 'Стоянка']);
    expect(quickReplies(s).map((o) => o.text ?? o.id)).toEqual(['Паркуйся', 'Место', 'Стоянка', 'askFriend', 'skipName']);
    s = choose(s, 'opt:0');
    expect(s).toMatchObject({ stage: 'thinking', name: 'Паркуйся' });
  });

  it('вопрос или просьба помочь — не ответ: друг советует, вопрос остаётся тем же', () => {
    for (const text of ['без понятия, подскажи', 'а ты как думаешь?', 'не знаю', 'Предложи варианты']) {
      const s = reply(toAudience(), text);
      expect(s.stage, text).toBe('audience');
      expect(s.audienceText, text).toBe('');
      expect(live(s), text).toMatchObject({ help: true, ask: 'audience', key: 'opening.friend.helpFallback' });
    }
    // Обычный ответ, даже с вопросительными словами внутри, — ответ.
    expect(reply(toAudience(), 'Водители, которые по полчаса ищут, где встать').stage).toBe('name');
    // Кнопка «Спроси у друга» — то же самое.
    const asked = choose(toAudience(), 'askFriend');
    expect(asked.stage).toBe('audience');
    expect(asked.lines.at(-2)).toEqual({ from: 'me', key: 'opening.me.askFriend' });
    expect(live(asked)).toMatchObject({ help: true, ask: 'audience' });
    // На первом вопросе «подскажи» — это просьба подкинуть идею.
    expect(reply(startChat(), 'подскажи').stage).toBe('pickTheme');
  });

  it('варианты ставятся, только пока их вопрос открыт; без вариантов кнопка «Спроси у друга» всё равно есть', () => {
    const s = reply(startChat(), 'Приложение, которое помогает найти свободную парковку в центре города');
    const index = pendingLive(s)!;
    // Игрок уже ответил, а варианты на прошлый вопрос пришли поздно — их не показываем.
    expect(settleLive({ ...s, stage: 'name' }, index, 'Ок', ['A', 'B']).options ?? []).toEqual([]);
    expect(quickReplies(settleLive(s, index, null)).map((o) => o.id)).toEqual(['askFriend']);
  });

  it('готовые варианты: кто платит — аудитории типа продукта, названия — три разных и одни и те же для одной идеи', () => {
    const s = { ...toAudience(), productType: 'saas' as const };
    expect(fallbackOptions(s, 'audience', (id) => id)).toEqual(['smallBusiness', 'enterprise', 'freelancers']);
    const names = fallbackOptions(s, 'name', (id) => id);
    expect(names).toHaveLength(3);
    expect(new Set(names).size).toBe(3);
    expect(fallbackOptions(s, 'name', (id) => id)).toEqual(names);
    for (const n of names) expect(n.length).toBeLessThanOrEqual(12);
  });

  it('все новые реплики и кнопки есть в переводе', () => {
    const keys = ['opening.friend.helpFallback', 'opening.me.askFriend'];
    expect(keys.filter((k) => !i18n.exists(k))).toEqual([]);
  });
});
