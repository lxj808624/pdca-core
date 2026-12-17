// 小组件（插件）：可开关的卡片，开关存 meta.plugins（经 /api/settings）。
// 每个插件只读自己需要的接口数据，不引入额外依赖。
import React, { useEffect, useMemo, useState } from 'react';
import { t } from './i18n.js';
import { createGoal, updateGoal, importDemo, saveSettings } from './api.js';

function todayPrefix() {
  const d = new Date();
  return `今日(${d.getMonth() + 1}/${d.getDate()})·`;
}

function todayKey() {
  const d = new Date();
  return `pdca_focus_${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

// ---------- 今日进度 ----------

function TodayProgress({ now }) {
  const total = now.todayStats?.total ?? 0;
  const done = now.todayStats?.done ?? 0;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="wg-body wg-progress">
      <div className="wg-ring" style={{ '--pct': pct }} aria-label={`${pct}%`}>
        <span>{pct}%</span>
      </div>
      <div className="wg-progress-info">
        <b>{done} / {total}</b>
        <span>{t('今日已完成')}</span>
      </div>
    </div>
  );
}

// ---------- 本周目标（可勾选） ----------

function WeekGoals({ now }) {
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState('');
  const list = now.weekGoals ?? [];

  const toggle = async (g) => {
    setBusy(g.id); setErr('');
    try {
      await updateGoal(g.id, { status: g.status === '已完成' ? '进行中' : '已完成' });
      window.dispatchEvent(new Event('pdca:changes'));
    } catch (e) {
      setErr(e.message || t('保存失败'));
    } finally { setBusy(null); }
  };

  return (
    <div className="wg-body">
      {list.length ? (
        <ul className="wg-check-list">
          {list.map((g) => (
            <li key={g.id} className={g.status === '已完成' ? 'wg-check-done' : ''}>
              <button
                type="button"
                className={`wg-check${g.status === '已完成' ? ' wg-check-on' : ''}`}
                disabled={busy === g.id}
                onClick={() => toggle(g)}
                aria-label={t('切换完成状态')}
              >
                {g.status === '已完成' ? '✓' : ''}
              </button>
              <span className="wg-check-name">{g.name}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="wg-empty">{t('本周还没有目标')}</p>
      )}
      {err ? <p className="form-errors-inline">{err}</p> : null}
    </div>
  );
}

// ---------- 快速加一条今日目标 ----------

function QuickAdd({ profile }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setBusy(true); setErr('');
    const mod = profile.modules?.[0];
    const sub = mod?.subLines?.[0] ?? '';
    try {
      await createGoal({
        name: `${todayPrefix()}${body}${sub ? ` ${sub}` : ''}`,
        dimension: '日计划',
        priority: 'P1',
        module: mod?.name ?? null
      });
      setText('');
      window.dispatchEvent(new Event('pdca:changes'));
    } catch (e2) {
      const list = e2.errors?.length ? e2.errors : [e2.message];
      setErr(list.join('；'));
    } finally { setBusy(false); }
  };

  return (
    <div className="wg-body">
      <form className="wg-quickadd" onSubmit={submit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('加一条今天要做的事…')}
          maxLength={80}
          aria-label={t('加一条今天要做的事…')}
        />
        <button type="submit" className="btn-primary btn-small" disabled={busy || !text.trim()}>
          {busy ? t('保存中…') : t('添加')}
        </button>
      </form>
      {err ? <p className="form-errors-inline">{err}</p> : null}
    </div>
  );
}

// ---------- 连续达标 + 最近 7 天 ----------

function Streak({ insights }) {
  const days = insights?.days ?? [];
  return (
    <div className="wg-body">
      <div className="wg-streak-top">
        <b className="wg-streak-num">{insights?.streak ?? 0}</b>
        <span>{t('天连续达标')}</span>
      </div>
      <div className="wg-bars" role="img" aria-label={t('最近 7 天完成度')}>
        {days.map((d) => {
          const pct = d.total ? Math.round((d.done / d.total) * 100) : 0;
          return (
            <div key={d.date} className={`wg-bar-col${d.full ? ' wg-bar-full' : ''}`} title={`${d.label} ${d.done}/${d.total}`}>
              <div className="wg-bar-track">
                <div className="wg-bar-fill" style={{ height: `${pct}%` }} />
              </div>
              <span>{d.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- 专注计时（番茄钟） ----------

const FOCUS_SECONDS = 25 * 60;

function FocusTimer() {
  const [left, setLeft] = useState(FOCUS_SECONDS);
  const [running, setRunning] = useState(false);
  const [sessions, setSessions] = useState(() => {
    try { return Number(localStorage.getItem(todayKey()) || 0) || 0; } catch { return 0; }
  });

  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(() => {
      setLeft((v) => {
        if (v <= 1) {
          setRunning(false);
          setSessions((s) => {
            const next = s + 1;
            try { localStorage.setItem(todayKey(), String(next)); } catch { /* ignore */ }
            return next;
          });
          return FOCUS_SECONDS;
        }
        return v - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');

  return (
    <div className="wg-body wg-focus">
      <div className="wg-focus-time">{mm}:{ss}</div>
      <div className="wg-focus-actions">
        <button type="button" className="btn-primary btn-small" onClick={() => setRunning((r) => !r)}>
          {running ? t('暂停') : t('开始专注')}
        </button>
        <button type="button" className="btn-ghost btn-small" onClick={() => { setRunning(false); setLeft(FOCUS_SECONDS); }}>
          {t('重置')}
        </button>
      </div>
      <p className="wg-focus-note">{t('今天完成 {n} 个番茄', { n: sessions })}</p>
    </div>
  );
}

// ---------- 当前时段倒计时 ----------

function mmOf(hhmm) {
  const m = String(hhmm ?? '').match(/^(\d{1,2}):(\d{2})$/);
  return m ? +m[1] * 60 + +m[2] : null;
}

function BlockCountdown({ now }) {
  const [nowMin, setNowMin] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  useEffect(() => {
    const t = setInterval(() => {
      const d = new Date();
      setNowMin(d.getHours() * 60 + d.getMinutes());
    }, 30_000);
    return () => clearInterval(t);
  }, []);

  const a = now.activeTask;
  const to = mmOf(a?.to);
  let remain = to != null ? to - nowMin : null;
  if (remain != null && remain < 0) remain += 1440;

  return (
    <div className="wg-body">
      {a ? (
        <>
          <div className="wg-block-name">{a.name}{a.module ? ` · ${a.module}` : ''}</div>
          <div className="wg-block-time">
            {a.time}{a.to ? `–${a.to}` : ''}
            {remain != null ? <b>{t('还剩 {n} 分钟', { n: remain })}</b> : null}
          </div>
        </>
      ) : (
        <p className="wg-empty">{t('当前没有时段')}</p>
      )}
      {now.nextTask ? <p className="wg-block-next">{t('下一段：{time} {name}', { time: now.nextTask.time, name: now.nextTask.name })}</p> : null}
    </div>
  );
}

// ---------- 注册表 ----------

export const WIDGETS = [
  { id: 'today-progress', name: '今日进度', icon: '◎', Component: TodayProgress },
  { id: 'week-goals', name: '本周目标', icon: '✓', Component: WeekGoals },
  { id: 'quick-add', name: '快速添加', icon: '+', Component: QuickAdd },
  { id: 'streak', name: '连续达标', icon: '▤', Component: Streak },
  { id: 'focus-timer', name: '专注计时', icon: '◷', Component: FocusTimer },
  { id: 'block-countdown', name: '时段剩余', icon: '⌛', Component: BlockCountdown }
];

export function widgetById(id) {
  return WIDGETS.find((w) => w.id === id);
}

export function WidgetsGrid({ enabled, profile, now, insights }) {
  const active = WIDGETS.filter((w) => enabled.includes(w.id));
  if (!active.length) return null;
  return (
    <section className="wg-grid" aria-label={t('小组件')}>
      {active.map(({ id, name, icon, Component }) => (
        <section key={id} className="card wg-card">
          <h3 className="wg-title"><span className="wg-icon">{icon}</span>{t(name)}</h3>
          <Component profile={profile} now={now} insights={insights} />
        </section>
      ))}
    </section>
  );
}

export function WidgetsModal({ profile, onClose }) {
  const enabled = profile.plugins ?? [];
  const [busy, setBusy] = useState(false);

  const toggle = async (id) => {
    setBusy(true);
    const next = enabled.includes(id) ? enabled.filter((x) => x !== id) : [...enabled, id];
    try {
      await saveSettings({ plugins: next });
      window.dispatchEvent(new Event('pdca:profile-changed'));
      window.dispatchEvent(new Event('pdca:changes'));
    } catch { /* 失败保持原样 */ } finally { setBusy(false); }
  };

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="goal-form widgets-modal" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <h3>{t('小组件')}</h3>
          <button type="button" className="drawer-close" onClick={onClose} aria-label={t('关闭')}>×</button>
        </div>
        <p className="onboard-lead">{t('挑几个放在「当下」页的小组件，开关立即生效。')}</p>
        <ul className="wg-pick-list">
          {WIDGETS.map((w) => {
            const on = enabled.includes(w.id);
            return (
              <li key={w.id}>
                <button type="button" className={`wg-pick${on ? ' wg-pick-on' : ''}`} disabled={busy} onClick={() => toggle(w.id)}>
                  <span className="wg-icon">{w.icon}</span>
                  <span className="wg-pick-name">{t(w.name)}</span>
                  <span className="wg-pick-state">{on ? t('开') : t('关')}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}