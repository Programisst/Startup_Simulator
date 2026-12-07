// Сцена после заставки: вечер в квартире, переписка с другом на компьютере, сон — и утро первого дня.
// Из переписки собирается своя партия. Нейросеть помогает понять идею; нет её — друг понимает по словам.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { aiAnalyzeIdea, aiFriend, aiSuggestIdeas } from '../../ai/client';
import type { NewGameSetup } from '../../core';
import { RoomGuard } from '../office/GameRoom';
import { chatSetup, choose, fallbackOptions, IDEAS_SHOWN, offerIdeas, pendingLive, readyIdeas, reply, resolveIdea, settleLive, startChat, type IdeaOffer } from './chat';
import type { AvatarAppearance } from '../avatar/model';
import { Messenger } from './Messenger';

const IsometricOffice = lazy(() => import('../isometric/IsometricOffice').then((m) => ({ default: m.IsometricOffice })));

/** Друг «думает» над идеей хотя бы столько, даже если нейросеть ответила мгновенно. */
const THINK_MS = 1600;
/** Пауза после последней реплики друга, прежде чем герой встаёт из-за стола. */
const LEAVE_MS = 2200;

export function Opening({ onStart, appearance }: { onStart: (setup: NewGameSetup) => void; appearance?: AvatarAppearance }) {
  const { t, i18n } = useTranslation();
  const [chat, setChat] = useState(startChat);
  const [settled, setSettled] = useState(false);
  const [finished, setFinished] = useState(false);
  const chatRef = useRef(chat);
  chatRef.current = chat;
  // Начальное число партии берётся здесь, а не в ядре: ядро должно оставаться повторяемым.
  const seed = useMemo(() => Math.floor(Math.random() * 2 ** 31), []);

  // Друг думает над идеей: спрашиваем нейросеть, а если её нет — он поймёт по словам.
  useEffect(() => {
    if (chat.stage !== 'thinking') return;
    let alive = true;
    const started = performance.now();
    const lang = i18n.language === 'en' ? 'en' : 'ru';
    void aiAnalyzeIdea(`${chat.idea}. ${chat.audienceText}`, lang).then((review) => {
      const wait = Math.max(0, THINK_MS - (performance.now() - started));
      window.setTimeout(() => {
        if (alive) setChat((s) => resolveIdea(s, review));
      }, wait);
    });
    return () => {
      alive = false;
    };
  }, [chat.stage, chat.idea, chat.audienceText, i18n.language]);

  // Друг подбирает идеи: спрашиваем нейросеть, не ответила — берём готовые идеи по теме.
  const ideasAsked = chat.stage === 'ideas' ? chat.lines.length : -1;
  useEffect(() => {
    if (ideasAsked < 0) return;
    let alive = true;
    const started = performance.now();
    const s = chatRef.current;
    const theme = s.ideaTheme ?? null;
    const label = theme ? t(`new.themes.${theme}`) : null;
    const shown = (s.offers ?? []).map((o) => o.text);
    void aiSuggestIdeas(label, i18n.language === 'en' ? 'en' : 'ru').then((fresh) => {
      const fromAi: IdeaOffer[] = (fresh ?? []).filter((o) => !shown.includes(o.text)).slice(0, IDEAS_SHOWN);
      const offers: IdeaOffer[] =
        fromAi.length > 0
          ? fromAi
          : readyIdeas(theme, []).map((seed) => ({ text: t(`new.ideas.${seed.id}`), productType: seed.productType, audienceId: seed.audienceId, businessModel: seed.businessModel, themeId: seed.theme })).filter((o) => !shown.includes(o.text));
      const wait = Math.max(0, THINK_MS - (performance.now() - started));
      window.setTimeout(() => {
        if (alive) setChat((c) => offerIdeas(c, offers));
      }, wait);
    });
    return () => {
      alive = false;
    };
  }, [ideasAsked, t, i18n.language]);

  // Живая реакция друга на слова игрока: спрашиваем нейросеть, не ответила — остаётся заготовка.
  const live = pendingLive(chat);
  useEffect(() => {
    if (live === null) return;
    let alive = true;
    const s = chatRef.current;
    const line = s.lines[live]!;
    const said = s.lines.slice(0, live);
    // Последняя реплика игрока: свой текст или нажатая кнопка (её подпись).
    const mine = [...said].reverse().find((l) => l.from === 'me');
    const message = mine?.text ?? (mine?.key ? t(mine.key) : '');
    const history = said.slice(0, -1).map((l) => ({ from: l.from === 'me' ? ('player' as const) : ('friend' as const), text: l.text ?? t(l.key ?? '') }));
    const facts = ['It is the evening before the founder starts working on the startup full time.'];
    // Друг должен помнить, что идею предложил он сам, — иначе скажет «сам же придумал».
    if (s.picked) facts.push('You (the friend) suggested this idea yourself a minute ago, and the founder picked it from your suggestions. Do not say the founder came up with it.');
    if (s.audienceText) facts.push(`Who will pay, in the founder's words: ${s.audienceText}`);
    void aiFriend({
      lang: i18n.language === 'en' ? 'en' : 'ru',
      company: { name: s.name, idea: s.idea, facts },
      history,
      message,
      ...(line.ask ? { ask: line.ask } : {}),
      mode: line.help ? 'help' : 'react',
    }).then((answer) => {
      if (!alive) return;
      // Нейросеть не ответила или не дала вариантов — готовые: аудитории типа продукта или названия из слогов.
      const options = answer?.options.length ? answer.options : line.ask ? fallbackOptions(chatRef.current, line.ask, (id) => t(`audiences.${id}`)) : [];
      setChat((c) => settleLive(c, live, answer?.reply ?? null, options));
    });
    return () => {
      alive = false;
    };
  }, [live, t, i18n.language]);

  // Друг попрощался — герой встаёт и идёт спать.
  useEffect(() => {
    if (chat.stage !== 'done' || !settled) return;
    const id = window.setTimeout(() => setFinished(true), LEAVE_MS);
    return () => window.clearTimeout(id);
  }, [chat.stage, settled]);

  const onSlept = useCallback(() => onStart(chatSetup(chatRef.current, seed, t('new.defaultName'))), [onStart, seed, t]);

  const app = (
    <Messenger chat={chat} onReply={(text) => setChat((s) => reply(s, text))} onChoose={(id) => setChat((s) => choose(s, id))} onSettled={setSettled} />
  );

  return (
    <RoomGuard>
      <Suspense fallback={null}>
        <IsometricOffice office="home" appearance={appearance} opening={{ app, title: t('opening.appTitle'), finished, onSlept }} />
      </Suspense>
    </RoomGuard>
  );
}
