// 小组件用的轻量洞察：最近 7 天的日目标完成度 + 连续达标天数。
// 只读 goals 表，不新增存储：日目标靠命名前缀（今日(M/D) / M月D日）归属到日期，
// 和 now.js 的周期判定同源。
import { zonedParts, parseDayGoal } from './now.js';

function pad(n) { return String(n).padStart(2, '0'); }
function keyOf(month, day) { return month * 100 + day; }
function isoDate(y, m, d) { return `${y}-${pad(m)}-${pad(d)}`; }

export function buildInsights(db, date = new Date()) {
  const p = zonedParts(date);
  const rows = db.prepare("SELECT name, status FROM goals WHERE dimension = '日计划'").all();
  const buckets = new Map();
  for (const r of rows) {
    const dp = parseDayGoal(String(r.name ?? ''));
    if (!dp) continue;
    const k = keyOf(dp.month, dp.day);
    const b = buckets.get(k) ?? { total: 0, done: 0 };
    b.total += 1;
    if (r.status === '已完成') b.done += 1;
    buckets.set(k, b);
  }

  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const t = new Date(Date.UTC(p.year, p.month - 1, p.day - i));
    const m = t.getUTCMonth() + 1;
    const d = t.getUTCDate();
    const b = buckets.get(keyOf(m, d)) ?? { total: 0, done: 0 };
    days.push({
      date: isoDate(t.getUTCFullYear(), m, d),
      label: `${m}/${d}`,
      total: b.total,
      done: b.done,
      full: b.total > 0 && b.done === b.total
    });
  }

  // 连续达标：从今天往前数，整天全部完成才算一天；今天还没做完不算断
  let streak = 0;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    const day = days[i];
    if (day.full) { streak += 1; continue; }
    if (i === days.length - 1 && day.total > 0) continue;
    break;
  }

  const today = days[days.length - 1];
  const weekDone = days.reduce((n, d) => n + d.done, 0);
  const weekTotal = days.reduce((n, d) => n + d.total, 0);

  return {
    days,
    streak,
    today,
    week: { done: weekDone, total: weekTotal }
  };
}