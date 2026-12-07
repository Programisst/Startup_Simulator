// Телефон основателя: друг пишет подсказки как сообщения — та же переписка, что была вечером на компьютере.
// В комнате он в углу, за компьютером лежит слева от монитора.
// Первое сообщение выдвигает телефон само; «Понял» — и телефон уезжает в значок. Новое сообщение — значок жужжит с цифрой.
// Если друг — сооснователь, после подсказок в телефоне идёт рабочая переписка: итоги, срочное, вопросы с выбором,
// а основатель даёт поручения кнопками или своими словами.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { content } from '../../content';
import { friendChatView, roomView, type FriendMsg } from '../../core';
import { money, num } from '../format';
import { usePersonName } from '../names';
import { taskFromText } from './friendWords';
import { SocialApp } from './SocialApp';
import { useEventText } from './EventModal';
import { FriendAvatar } from '../opening/Avatar';
import { useStore } from '../store';
import type { TutorialStep } from '../tutorial';
import { phoneAnswer, phoneClose, phoneOpen, phoneReceive, phoneStart, type PhoneMsg } from './phoneState';
import './phone.css';

/** Сначала рассветает (занавес «День 1»), потом друг пишет. */
const WAKE_MS = 2400;
/** Сколько друг «печатает» сообщение. */
const TYPING_MS = 1100;
/** Ответил — пауза, чтобы увидеть свой ответ, и телефон уезжает. */
const AWAY_MS = 700;
/** Столько сообщение точно остаётся на экране, прежде чем телефон сможет убраться сам. */
export const READ_MS = 2500;
/** Телефон выезжает ~0,6 с — жужжит уже после. */
const BUZZ_DELAY_MS = 620;

export function Phone({ step }: { step: TutorialStep | null }) {
  const { t } = useTranslation();
  const game = useStore((s) => s.game);
  const endTutorial = useStore((s) => s.endTutorial);
  const computerOpen = useStore((s) => s.computerOpen);
  const dispatch = useStore((s) => s.dispatch);
  const nameOf = usePersonName();
  const chat = game ? friendChatView(game, content) : null;
  const friendMsgs = chat?.messages ?? [];
  /** Сообщения друга-сооснователя, которые уже видели (открытый телефон — видно сразу). */
  const friendIn = friendMsgs.filter((m) => m.kind !== 'me').length;
  const [seen, setSeen] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  /** Ответ друга на слова, которые не стали поручением: живёт только на экране */
  const [note, setNote] = useState<string | null>(null);
  /** Что открыто в телефоне: переписка или свой канал */
  const [tab, setTab] = useState<'chat' | 'social'>('chat');
  const hasSocial = game?.social !== undefined;
  // События приходят сюда же: друг пишет, что случилось, ответ — кнопками. Пока не ответили, время стоит.
  const eventText = useEventText();
  const pendingDef = game && game.status === 'running' && game.pendingEvent !== null ? content.events.find((e) => e.id === game.pendingEvent) : undefined;
  const pendingEntry = pendingDef ? game!.eventLog[game!.eventLog.length - 1] : undefined;
  const pastEvents = game ? game.eventLog.filter((e) => e.choiceId !== null).slice(-15) : [];
  const [phone, setPhone] = useState(phoneStart);
  const [awake, setAwake] = useState(false);
  const [typing, setTyping] = useState(false);
  /** Больше нуля — телефон жужжит прямо сейчас; чётность перезапускает дрожь на каждое сообщение. */
  const [buzz, setBuzz] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const count = useRef(0);
  const replyTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(replyTimer.current), [step]);

  useEffect(() => {
    const id = window.setTimeout(() => setAwake(true), WAKE_MS);
    return () => window.clearTimeout(id);
  }, []);

  // Подсказка сменилась — друг пишет. Числа берём сейчас: сообщение остаётся таким, каким его написали.
  const core = game ? t(`productTypes.${game.productType}.core`) : '';
  const days = game ? (roomView(game, content).task?.daysLeft ?? 0) : 0;
  useEffect(() => {
    if (!awake) return;
    setPhone((s) => phoneReceive(s, step, { core, days }, true));
    // Числа нужны только в момент, когда пришло новое сообщение.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, awake]);

  // Новое сообщение друга: телефон жужжит, а если открыт — друг сначала «печатает».
  const friendCount = phone.msgs.filter((m) => m.from === 'friend').length + friendIn;

  // Партия открылась — то, что уже было в переписке, считаем прочитанным, кроме вопроса, который ждёт ответа.
  useEffect(() => {
    if (game) setSeen(friendIn - (chat?.ask ? 1 : 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.seed]);
  useEffect(() => {
    if (phone.open) setSeen(friendIn);
  }, [phone.open, friendIn]);
  const friendUnread = (seen === null ? 0 : Math.max(0, friendIn - seen)) + (pendingDef && !phone.open ? 1 : 0);

  // Случилось событие — телефон выезжает сам и открывает переписку: решать надо сейчас.
  useEffect(() => {
    if (!pendingDef) return;
    setTab('chat');
    setPhone(phoneOpen);
    setBuzz((n) => Math.abs(n) + 1);
    const id = window.setTimeout(() => setBuzz((n) => -Math.abs(n)), 550);
    return () => window.clearTimeout(id);
    // Только когда появляется новое событие.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.pendingEvent, game?.day]);
  useEffect(() => {
    if (friendCount <= count.current) return;
    count.current = friendCount;
    // Жужжит, когда телефон уже выехал: иначе дрожь перебьёт плавный выезд.
    const ids = [window.setTimeout(() => setBuzz((n) => Math.abs(n) + 1), BUZZ_DELAY_MS), window.setTimeout(() => setBuzz((n) => -Math.abs(n)), BUZZ_DELAY_MS + 550)];
    if (phone.open) {
      setTyping(true);
      ids.push(window.setTimeout(() => setTyping(false), TYPING_MS));
    }
    return () => ids.forEach((id) => window.clearTimeout(id));
    // Срабатывает только на новое сообщение.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [friendCount]);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    // Кнопки-ответы выезжают 0,3 с и поджимают список — докручиваем, когда они встали.
    const id = window.setTimeout(() => el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }), 340);
    return () => window.clearTimeout(id);
  }, [phone.msgs.length, typing, phone.open]);

  // За компьютером открытый телефон закрывает меню, очередь и плашку набора. Как только игрок берётся за дело
  // (нажал клавишу или щёлкнул мимо телефона), телефон убирается в значок; новое сообщение позовёт цифрой.
  // Сообщению даётся время, чтобы его успели прочитать.
  const lastShownAt = useRef(0);
  useEffect(() => {
    lastShownAt.current = Date.now();
  }, [friendCount, phone.open]);
  useEffect(() => {
    if (!computerOpen || !phone.open || pendingDef) return;
    const tuck = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('.ph-wrap')) return;
      if (Date.now() - lastShownAt.current < READ_MS) return;
      setPhone(phoneClose);
    };
    window.addEventListener('keydown', tuck);
    window.addEventListener('pointerdown', tuck);
    return () => {
      window.removeEventListener('keydown', tuck);
      window.removeEventListener('pointerdown', tuck);
    };
  }, [computerOpen, phone.open, pendingDef]);

  if (!game) return null;

  const shown = typing ? phone.msgs.slice(0, -1) : phone.msgs;
  const last = phone.msgs.at(-1);
  // Отвечать можно, пока идёт обучение и последнее слово — за другом.
  const canAnswer = !typing && !pendingDef && step !== null && last?.from === 'friend' && last.step === step;

  const answer = (key: string, end: boolean) => {
    setPhone((s) => phoneAnswer(s, key));
    window.clearTimeout(replyTimer.current);
    if (end) {
      endTutorial();
      setPhone(phoneClose);
      return;
    }
    replyTimer.current = window.setTimeout(() => setPhone(phoneClose), AWAY_MS);
  };

  const textOf = (m: PhoneMsg) => (m.from === 'me' ? t(m.key) : t(`coach.${m.step}`, m.params));

  // Сообщения друга-сооснователя: тексты по виду и теме, числа из расчёта.
  const params = (m: FriendMsg) => {
    const v = m.values ?? [];
    const asMoney = m.topic === 'ads' || m.topic === 'price' || m.topic === 'hire';
    return {
      a: asMoney ? money(v[0] ?? 0) : num(v[0] ?? 0),
      b: asMoney ? money(v[1] ?? 0) : num(v[1] ?? 0),
      users: num(v[0] ?? 0),
      revenue: money(v[1] ?? 0),
      mood: num(v[2] ?? 0),
      name: m.topic === 'hire' ? nameOf(v[1] ?? 0) : '',
      feature: m.ref ? t(`features.${m.ref}`) : '',
    };
  };
  const friendText = (m: FriendMsg) => (m.kind === 'me' ? t(`friendChat.me.${m.topic}`) : t(`friendChat.${m.kind}.${m.topic}`, params(m)));
  const optionText = (m: FriendMsg, option: string) => {
    if (m.topic === 'pitch' && option !== 'no') {
      const i = m.options!.indexOf(option);
      return t('friendChat.pitchIdea', { name: t(`marketing.campaigns.items.${option}.name`), cost: money(m.values?.[i] ?? 0) });
    }
    return t(`friendChat.options.${m.topic}.${option}`, params(m));
  };
  const ask = chat?.ask ?? null;
  /** Переписка по дням: сообщения друга и прошедшие события с ответами. */
  const timeline: { day: number; msg?: FriendMsg; event?: (typeof pastEvents)[number] }[] = [
    ...pastEvents.map((event) => ({ day: event.day, event })),
    ...friendMsgs.map((msg) => ({ day: msg.day, msg })),
  ].sort((a, b) => a.day - b.day);
  const freeTasks = chat && !ask && !chat.task ? chat.tasks.filter((x) => x.blocked === null) : [];
  const answerFriend = (option: string) => ask && dispatch({ type: 'friendAnswer', msgId: ask.id, option });
  const send = () => {
    const text = draft.trim();
    if (!text || !chat) return;
    setDraft('');
    const task = taskFromText(text);
    const state = task ? chat.tasks.find((x) => x.id === task) : undefined;
    if (!task || !state) return setNote(t('friendChat.notUnderstood'));
    if (state.blocked) return setNote(t('friendChat.cantNow', { why: t(`friendChat.blocked.${state.blocked}`) }));
    setNote(null);
    dispatch({ type: 'friendTask', task });
  };

  return (
    <div className="ph-wrap" hidden={phone.msgs.length === 0 && !chat && !hasSocial && !pendingDef && pastEvents.length === 0}>
      <section className={`ph${phone.open ? ' open' : ''}${buzz > 0 ? ` buzz${buzz % 2}` : ''}`} inert={!phone.open} aria-label={t('phone.title')}>
        <header className="ph-head">
          <FriendAvatar size={30} className="ph-avatar" />
          <div>
            <b>{t('coach.label')}</b>
            <span className={typing ? 'typing' : ''}>{typing ? t('phone.typing') : t('phone.online')}</span>
          </div>
          <button type="button" className="ph-x" aria-label={t('phone.hide')} onClick={() => setPhone(phoneClose)}>
            <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true">
              <path d="M2 2l6 6M8 2l-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
            </svg>
          </button>
        </header>

        {hasSocial && (
          <nav className="ph-tabs">
            <button type="button" className={tab === 'chat' ? 'active' : ''} onClick={() => setTab('chat')} data-phone-tab="chat">
              {t('social.friendTab')}
            </button>
            <button type="button" className={tab === 'social' ? 'active' : ''} onClick={() => setTab('social')} data-phone-tab="social">
              {t('social.tab')}
            </button>
          </nav>
        )}
        {hasSocial && tab === 'social' && <SocialApp />}

        <div className="ph-list" ref={listRef} role="log" aria-live="polite" hidden={hasSocial && tab === 'social'}>
          <div className="ph-day">{t('phone.yesterday')}</div>
          <div className="ph-msg friend old">
            <p>{t('opening.friend.byeSleep')}</p>
          </div>
          <div className="ph-day">{t('phone.today')}</div>
          {shown.map((m, i) => (
            <div key={i} className={`ph-msg ${m.from}${shown[i - 1]?.from === m.from ? ' cont' : ''}`}>
              <p>{textOf(m)}</p>
            </div>
          ))}
          {timeline.map((item, i) => {
            const prev = timeline[i - 1];
            const day = (!prev || prev.day !== item.day) && <div className="ph-day">{t('friendChat.day', { day: item.day + 1 })}</div>;
            if (item.event) {
              const e = item.event;
              const text = eventText(game, e);
              return (
                <div key={`e${e.day}-${e.eventId}-${i}`} data-phone-event={e.eventId}>
                  {day}
                  <div className="ph-msg friend event">
                    <p>
                      <b>{text.title}</b>
                      <br />
                      {text.body}
                    </p>
                  </div>
                  {e.choiceId && (
                    <div className="ph-msg me">
                      <p>{text.choice(e.choiceId)}</p>
                    </div>
                  )}
                </div>
              );
            }
            const m = item.msg!;
            const from = m.kind === 'me' ? 'me' : 'friend';
            return (
              <div key={`f${m.id}`} data-friend-msg={m.kind} data-friend-topic={m.topic}>
                {day}
                <div className={`ph-msg ${from}${m.kind === 'urgent' ? ' urgent' : ''}`}>
                  <p>{friendText(m)}</p>
                </div>
                {m.kind === 'ask' && m.answer && m.answer !== 'ignored' && (
                  <div className="ph-msg me">
                    <p>{optionText(m, m.answer)}</p>
                  </div>
                )}
              </div>
            );
          })}
          {pendingDef && pendingEntry && (
            <div data-phone-event-pending={pendingDef.id}>
              <div className={`ph-msg friend event${pendingDef.mood === 'good' ? ' win' : ''}`}>
                <p>
                  <b>{eventText(game, pendingEntry).title}</b>
                  <br />
                  {eventText(game, pendingEntry).body}
                </p>
              </div>
            </div>
          )}
          {note && (
            <div className="ph-msg friend" data-friend-note>
              <p>{note}</p>
            </div>
          )}
          {typing && (
            <div className="ph-msg friend ph-dots" aria-label={t('phone.typing')}>
              <i />
              <i />
              <i />
            </div>
          )}
        </div>

        <div className={`ph-quick${(canAnswer || ask || freeTasks.length > 0 || pendingDef) && tab === 'chat' ? ' shown' : ''}`} hidden={hasSocial && tab === 'social'}>
          {pendingDef &&
            pendingEntry &&
            pendingDef.choices.map((c) => (
              <button key={c.id} type="button" className="ph-chip" data-event-choice={c.id} onClick={() => dispatch({ type: 'chooseEvent', choiceId: c.id })}>
                {eventText(game, pendingEntry).choice(c.id)}
              </button>
            ))}
          {!canAnswer && !pendingDef && ask &&
            ask.options!.map((o) => (
              <button key={o} type="button" className={`ph-chip${o === 'no' ? ' ghost' : ''}`} data-friend-option={o} onClick={() => answerFriend(o)}>
                {optionText(ask, o)}
              </button>
            ))}
          {!canAnswer &&
            !pendingDef &&
            freeTasks.map((x) => (
              <button key={x.id} type="button" className="ph-chip ghost" data-friend-task={x.id} onClick={() => dispatch({ type: 'friendTask', task: x.id })}>
                {t(`friendChat.tasks.${x.id}`)}
              </button>
            ))}
          {canAnswer && (
            <>
              <button type="button" className="ph-chip" onClick={() => answer('coach.gotIt', step === 'done')}>
                {t('coach.gotIt')}
              </button>
              {step !== 'done' && (
                <button type="button" className="ph-chip ghost" onClick={() => answer('coach.skip', true)}>
                  {t('coach.skip')}
                </button>
              )}
            </>
          )}
        </div>
        {chat && tab === 'chat' && (
          <form
            className="ph-input"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            {chat.task && <small data-friend-busy>{t('friendChat.busy', { days: chat.task.daysLeft })}</small>}
            <input value={draft} placeholder={t('friendChat.placeholder')} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.stopPropagation()} data-friend-input />
            <button type="submit" className="ph-chip" disabled={!draft.trim()}>
              {t('friendChat.send')}
            </button>
          </form>
        )}
        <i className="ph-home" aria-hidden="true" />
      </section>

      <button
        type="button"
        className={`ph-icon${phone.unread + friendUnread ? ' ring' : ''}`}
        hidden={phone.open}
        aria-label={phone.unread + friendUnread ? t('phone.unread', { count: phone.unread + friendUnread }) : t('phone.title')}
        onClick={() => setPhone(phoneOpen)}
      >
        <FriendAvatar size={24} className="ph-icon-face" />
        {phone.unread + friendUnread > 0 && <b>{Math.min(9, phone.unread + friendUnread)}</b>}
      </button>
    </div>
  );
}
