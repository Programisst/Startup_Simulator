// Свой канал о продукте: ролики на четырёх площадках, просмотры, лайки, комментарии, подписчики, переходы в продукт.
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { applyCommand, founderWorkPerDay, socialView, tick, type GameContent, type GameState, type SocialFormat } from '../src/core';
import { launchedGame, newGame, run } from './helpers';

const cfg = content.config.social;
const quiet: GameContent = { ...content, events: [], milestones: [] };
const post = (s: GameState, format: SocialFormat = 'useful') => run({ ...s, energy: 100 }, { type: 'socialPost', format });
const days = (s: GameState, n: number): GameState => {
  for (let i = 0; i < n; i++) s = tick({ ...s, energy: 100 }, quiet);
  return s;
};
/** Ролик каждый день n дней. */
const daily = (s: GameState, n: number, format: SocialFormat = 'useful'): GameState => {
  for (let i = 0; i < n; i++) s = tick(post(s, format), quiet);
  return s;
};

describe('ролик', () => {
  it('выходит на включённые площадки: сначала короткие ролики и фото; силы уходят; второй за день — нельзя', () => {
    const s = newGame();
    expect(socialView(s, content)).toMatchObject({ started: false, blocked: null });
    const done = post(s);
    expect(done.social!.posts.map((p) => p.platform)).toEqual(['shorts', 'photo']);
    expect(done.energy).toBe(100 - cfg.energy - cfg.energyPerPlatform);
    expect(applyCommand(done, { type: 'socialPost', format: 'fun' }, content)).toEqual({ ok: false, error: 'socialUnavailable' });
    expect(done.news!.at(-1)).toMatchObject({ kind: 'social', id: 'posted' });
  });

  it('площадки включаются и выключаются; длинное видео стоит больше сил', () => {
    let s = run(newGame(), { type: 'socialToggle', platform: 'video', on: true });
    s = run(s, { type: 'socialToggle', platform: 'channel', on: true });
    expect(socialView(s, content).energy).toBe(cfg.energy + cfg.energyPerPlatform * 3 + cfg.videoEnergy);
    expect(post(s).social!.posts.map((p) => p.platform)).toEqual(['shorts', 'photo', 'video', 'channel']);
    for (const p of ['shorts', 'photo', 'video', 'channel'] as const) s = run(s, { type: 'socialToggle', platform: p, on: false });
    expect(socialView(s, content).blocked).toBe('noPlatforms');
  });

  it('в день съёмки основатель работает над продуктом полдня', () => {
    const s = { ...run(newGame(), { type: 'queueFeature', featureId: 'core' }), energy: 100 };
    expect(founderWorkPerDay(post(s), content.config)).toBeCloseTo(founderWorkPerDay({ ...s, energy: 100 - cfg.energy - cfg.energyPerPlatform }, content.config) * cfg.workShareOnPostDay, 6);
  });
});

describe('как в жизни: просмотры, вовлечённость, подписчики', () => {
  it('почти все ролики набирают мало, изредка один «залетает»', () => {
    const totals: number[] = [];
    let viral = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const p = post(newGame({ seed })).social!.posts.find((x) => x.platform === 'shorts')!;
      totals.push(p.total);
      if (p.viral) viral++;
    }
    totals.sort((a, b) => a - b);
    const median = totals[150]!;
    const top = totals[297]!;
    expect(median).toBeLessThan(cfg.platforms.shorts.discovery);
    expect(top).toBeGreaterThan(median * 20);
    expect(viral).toBeGreaterThan(0);
    expect(viral).toBeLessThan(30);
  });

  it('лайкают и комментируют 3–5% зрителей; просмотры приходят не сразу, длинные видео — неделями', () => {
    let s = run(newGame(), { type: 'socialToggle', platform: 'video', on: true });
    s = days(post(s), 3);
    const view = socialView(s, content);
    for (const p of view.platforms.filter((x) => x.views > 100)) {
      expect(p.engagementPct, p.id).toBeGreaterThan(2);
      expect(p.engagementPct, p.id).toBeLessThan(6);
    }
    const short = s.social!.posts.find((p) => p.platform === 'shorts')!;
    const long = s.social!.posts.find((p) => p.platform === 'video')!;
    expect(short.views / short.total).toBeGreaterThan(0.9);
    expect(long.views / long.total).toBeLessThan(0.5);
  });

  it('регулярность растит охват и подписчиков; бросил — подписчики понемногу уходят', () => {
    const regular = daily(newGame(), 30);
    const rare = (() => {
      let s = newGame();
      for (let i = 0; i < 30; i++) s = i % 10 === 0 ? tick(post(s), quiet) : tick({ ...s, energy: 100 }, quiet);
      return s;
    })();
    const followers = (s: GameState) => socialView(s, content).platforms.reduce((sum, p) => sum + p.followers, 0);
    expect(followers(regular)).toBeGreaterThan(followers(rare) * 2);
    expect(socialView(regular, content).regularPct).toBe(Math.round(cfg.regularBonus * cfg.regularMax * 100));
    const abandoned = days(regular, 120);
    expect(followers(abandoned)).toBeLessThan(followers(days(regular, 20)));
    expect(abandoned.social!.accounts.shorts.today.followers).toBeLessThan(0);
  });

  it('реклама в лоб: переходов больше, но часть подписчиков отписывается сразу', () => {
    const grown = daily(newGame(), 20);
    const before = grown.social!.accounts.shorts.followers;
    const promo = post(grown, 'promo');
    expect(promo.social!.accounts.shorts.followers).toBeLessThan(before);
    expect(cfg.formats.promo.click).toBeGreaterThan(cfg.formats.useful.click);
  });

  it('канал в мессенджере растёт из других площадок', () => {
    const s = run(newGame(), { type: 'socialToggle', platform: 'channel', on: true });
    expect(socialView(daily(s, 20), content).platforms.find((p) => p.id === 'channel')!.followers).toBeGreaterThan(0);
  });
});

describe('польза для продукта', () => {
  it('после запуска перешедшие становятся пользователями — и это видно в разборе дня', () => {
    const s = daily({ ...launchedGame(), cash: 1e5 }, 15);
    expect(s.social!.usersTotal).toBeGreaterThan(0);
    expect(socialView(s, content).usersTotal).toBeGreaterThan(0);
    const next = tick(post(s), quiet);
    expect(next.lastDay.social ?? 0).toBeGreaterThan(0);
  });

  it('до запуска перешедшие подписываются на список ожидания, если страница есть; без неё — нет', () => {
    const withPage = run({ ...newGame(), energy: 100 }, { type: 'dayAction', action: 'landing' });
    const a = daily(tick(withPage, quiet), 15);
    const b = daily(tick({ ...newGame(), energy: 100 }, quiet), 15);
    const organicOnly = days(tick(withPage, quiet), 15);
    expect(a.founderDay!.waitlist!).toBeGreaterThan(organicOnly.founderDay!.waitlist!);
    expect(b.founderDay?.waitlist ?? null).toBeNull();
  });
});

describe('друг снимает за основателя', () => {
  it('поручение «сними ролик»: на следующий день ролик выходит, силы основателя не тратятся', () => {
    const s: GameState = { ...newGame({ cofounder: 'equal' }), energy: 100 };
    const asked = run(s, { type: 'friendTask', task: 'post' });
    const next = tick(asked, quiet);
    expect(next.social!.posts.length).toBeGreaterThan(0);
    expect(next.social!.posts.every((p) => p.by === 'friend')).toBe(true);
    expect(next.cofounder!.inbox!.some((m) => m.kind === 'done' && m.topic === 'post')).toBe(true);
  });
});

describe('совместимость', () => {
  it('без роликов партия идёт как раньше', () => {
    const a = days(newGame(), 30);
    expect(a.social).toBeUndefined();
    expect(a.lastDay.social).toBeUndefined();
  });
});
