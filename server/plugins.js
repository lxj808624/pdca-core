// 小组件（插件）目录与开关。
// 每个插件是一块可开关的卡片：前端按 id 渲染，用户偏好存 meta.plugins（JSON 数组），
// profile.default.json 的 plugins 字段可改默认启用项，不写就用这里的默认值。
import { PROFILE } from './profile.js';
import { getMeta, setMeta } from './db.js';

export const PLUGIN_CATALOG = [
  { id: 'today-progress', default: true },
  { id: 'week-goals', default: true },
  { id: 'quick-add', default: true },
  { id: 'streak', default: true },
  { id: 'focus-timer', default: false },
  { id: 'block-countdown', default: false }
];

export const PLUGIN_IDS = PLUGIN_CATALOG.map((p) => p.id);

export function defaultPlugins() {
  const fromProfile = Array.isArray(PROFILE.plugins)
    ? PROFILE.plugins.filter((id) => PLUGIN_IDS.includes(id))
    : null;
  if (fromProfile?.length) return fromProfile;
  return PLUGIN_CATALOG.filter((p) => p.default).map((p) => p.id);
}

export function enabledPlugins(db) {
  const raw = getMeta(db, 'plugins');
  if (!raw) return defaultPlugins();
  try {
    const list = JSON.parse(raw);
    if (Array.isArray(list)) return list.filter((id) => PLUGIN_IDS.includes(id));
  } catch { /* 损坏的偏好按默认处理 */ }
  return defaultPlugins();
}

export function setEnabledPlugins(db, ids) {
  const list = [...new Set(ids.filter((id) => PLUGIN_IDS.includes(id)))];
  setMeta(db, 'plugins', JSON.stringify(list));
  return list;
}