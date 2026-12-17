// 大屏展示模式（#board）：只读、深色、大字、自动刷新。
// 给电视 / 会议室大屏 / 挂墙 iPad 用：数据仍由 Agent 或页面写入，这里只负责好看地展示。
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { t, label, weekdayName } from './i18n.js';
import { fetchNow, fetchInsights } from './api.js';

function usePoll(fn, ms) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const load = useCallback(() => {
    fn().then((d) => { setData(d); setErr(null); }).catch((e) => setErr(String(e)));
  }, [fn]);
  useEffect(() => {
    load();
    const id = setInterval(load, ms);
    const onChange = () => load();
    window.addEventListener('pdca:changes', onChange);
    return () => { clearInterval(id); window.removeEventListener('pdca:changes', onChange); };
  }, [load, ms]);
  return { data, err, reload: load };
}

function stripName(name) {
  return String(name ?? '')
    .replace(/^\d{4}年[·：:/／\s]*/, '')
    .replace(/^今日\(\d{1,2}\/\d{1,2}\)[·：:/／\s]*/, '')
    .replace(/^本周\([^)]*\)[·：:/／\s]*/, '')
    .replace(/^第?[一二三四1-4]?季度[·：:/／\s]*/, '')
    .replace(/^Q\d[·：:/／\s]*/, '')
    .replace(/^\d{1,2}月[：:·][\s]*/, '');
}

function Ring({ pct, size = 190, stroke = 16 }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.min(100, Math.max(0, pct)) / 100);
  return (
    <svg className="board-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.09)" strokeWidth={stroke} />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none"
        stroke="url(#board-ring-grad)" strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={off}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <defs>
        <linearGradient id="board-ring-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7ce3a7" />
          <stop offset="100%" stopColor="#39b98a" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function useClock() {
  const [d, setD] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setD(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return d;
}

export default function BoardPage({ profile, onExit }) {
  const nowq = usePoll(fetchNow, 15_000);
  const inq = usePoll(fetchInsights, 60_000);
  const clock = useClock();
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    const onKey = (e) => {
      if (e.key === 'Escape' && !document.fullscreenElement) onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', onKey);
    };
  }, [onExit]);

  const toggleFs = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { /* 浏览器不支持或被拒绝时静默 */ }
  };

  const now = nowq.data;
  const insights = inq.data ?? { days: [], streak: 0, week: { done: 0, total: 0 } };

  const stats = useMemo(() => {
    if (!now) return null;
    const total = now.todayStats?.total ?? 0;
    const done = now.todayStats?.done ?? 0;
    const pct = total ? Math.round((done / total) * 100) : 0;
    const wg = now.weekGoals ?? [];
    const wDone = wg.filter((g) => g.status === '已完成').length;
    const modules = (now.moduleStatus ?? [])
      .filter((m) => m.hasTodayGoal)
      .map((m) => {
        const mt = m.goals.length;
        const md = m.goals.filter((g) => g.status === '已完成').length;
        return { module: m.module, total: mt, done: md, pct: mt ? Math.round((md / mt) * 100) : 0 };
      });
    return { total, done, pct, weekTotal: wg.length, weekDone: wDone, modules };
  }, [now]);

  const hh = String(clock.getHours()).padStart(2, '0');
  const mm = String(clock.getMinutes()).padStart(2, '0');
  const ss = String(clock.getSeconds()).padStart(2, '0');
  const dateText = now?.today
    ? `${now.today.dateLabel} ${weekdayName(now.today.weekday)}`
    : `${clock.getMonth() + 1}/${clock.getDate()} ${weekdayName(clock.getDay())}`;

  const rec = now?.recommendation;
  const heroTask = now?.sleeping ? t('睡觉时间') : (rec?.task && rec.source !== 'idle' ? rec.task : (now?.todayStats?.total ? t('今天的事都做完了') : t('今天还没有安排')));
  const heroDetail = now?.sleeping ? t('明早再继续。') : (rec?.reason ?? '');
  const ranked = (now?.ranked ?? []).slice(0, 6);

  return (
    <div className="board">
      <header className="board-top">
        <div className="board-brand">
          <span className="board-dot" data-state={nowq.err ? 'off' : 'live'} />
          {profile?.brand?.appName ?? 'PDCA Core'}
          <span className="board-brand-tag">{t('大屏')}</span>
        </div>
        <div className="board-clock">
          <span className="board-time">{hh}:{mm}<i>:{ss}</i></span>
          <span className="board-date">{dateText}</span>
        </div>
        <div className="board-actions">
          <button type="button" className="board-btn" onClick={toggleFs}>{fullscreen ? t('退出全屏') : t('全屏')}</button>
          <button type="button" className="board-btn" onClick={onExit}>{t('退出大屏')}</button>
        </div>
      </header>

      {!now ? (
        <div className="board-empty">{nowq.err ? `${t('加载失败：')}${nowq.err}` : t('加载中…')}</div>
      ) : (
        <main className="board-grid">
          <section className="board-hero">
            <div className="board-kicker">
              {now.sleeping ? t('休息') : t('现在该做')}
              {now.today?.weekLabel ? <span className="board-week"> · {now.today.weekLabel}</span> : null}
            </div>
            <h1 className="board-headline">{heroTask}</h1>
            {heroDetail ? <p className="board-detail">{heroDetail}</p> : null}
            {now.activeTask && !now.sleeping ? (
              <div className="board-tagrow">
                <span className="board-tag">{now.activeTask.time}{now.activeTask.to ? `–${now.activeTask.to}` : ''}</span>
                <span className="board-tag">{label(now.activeTask.module || now.activeTask.name)}</span>
              </div>
            ) : null}
          </section>

          <section className="board-card board-list-card">
            <div className="board-card-title">
              {t('今天还要做')}
              <span className="board-count">{t('{n} 件未完成', { n: Math.max(0, (stats?.total ?? 0) - (stats?.done ?? 0)) })}</span>
            </div>
            {ranked.length ? (
              <ol className="board-list">
                {ranked.map((it, i) => (
                  <li key={`${it.source}-${it.id}`} className={it.source !== 'pdca' ? 'board-list-extra' : ''}>
                    <span className="board-rank">{i + 1}</span>
                    <span className="board-list-name">{stripName(it.name)}</span>
                    {it.priority ? <span className={`board-prio board-prio-${it.priority}`}>{it.priority}</span> : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="board-none">{t('今天没有要推进的目标')}</p>
            )}
          </section>

          <aside className="board-side">
          {stats ? (
            <section className="board-card board-today">
              <div className="board-card-title">{t('今日进度')}</div>
              <div className="board-today-row">
                <div className="board-ring-wrap">
                  <Ring pct={stats.pct} />
                  <div className="board-ring-label">
                    <b>{stats.pct}%</b>
                    <span>{stats.done} / {stats.total}</span>
                  </div>
                </div>
                <div className="board-metrics">
                  <div className="board-metric">
                    <b>{insights.streak ?? 0}</b>
                    <span>{t('连续达标（天）')}</span>
                  </div>
                  <div className="board-metric">
                    <b>{stats.weekDone} / {stats.weekTotal}</b>
                    <span>{t('本周目标')}</span>
                  </div>
                  <div className="board-metric">
                    <b>{insights.week?.total ? Math.round(((insights.week.done ?? 0) / insights.week.total) * 100) : 0}%</b>
                    <span>{t('近 7 天完成率')}</span>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          <section className="board-card board-side-card">
            <div className="board-card-title">{t('按模块')}</div>
            {stats?.modules?.length ? (
              <ul className="board-bars">
                {stats.modules.map((m) => (
                  <li key={m.module}>
                    <div className="board-bar-head">
                      <span>{label(m.module)}</span>
                      <b>{m.done} / {m.total}</b>
                    </div>
                    <div className="board-bar"><i style={{ width: `${m.pct}%` }} /></div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="board-none">{t('今天还没有模块目标')}</p>
            )}
          </section>

          <section className="board-card board-side-card">
            <div className="board-card-title">{t('最近 7 天')}</div>
            <div className="board-days">
              {(insights.days ?? []).map((d) => {
                const pct = d.total ? Math.round((d.done / d.total) * 100) : 0;
                return (
                  <div key={d.date} className={`board-day${d.full ? ' board-day-full' : ''}`}>
                    <div className="board-day-bar">
                      <i style={{ height: `${Math.max(4, pct)}%` }} />
                    </div>
                    <span className="board-day-label">{d.label}</span>
                  </div>
                );
              })}
            </div>
          </section>
          </aside>
        </main>
      )}

      <footer className="board-foot">
        <span className="board-live">{nowq.err ? t('离线') : t('实时')}</span>
        <span>{t('数据由 Agent 或网页写入，大屏只读 · 每 15 秒自动刷新')}</span>
      </footer>
    </div>
  );
}