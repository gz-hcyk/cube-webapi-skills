/**
 * notify.ts — 告警箱数据层（F-01 顶栏铃铛 / F-02 告警中心 / F-04 推送设备）。
 *
 * ★ 端点实测结论（2026-12-12，本工程 NewLife.Cube 6.17 WebApi + Bearer）：
 *   GET  /api/Admin/Notify              → **404**（本工程没有 Notify 控制器；WebApi 版魔方
 *                                          不提供「站内通知」实体，旧常量指向的是不存在的东西）
 *   GET  /api/Ops/AlertLog              → 200，`{page:{...},data:[...]}`（告警记录 Sys_AlertLog）
 *   GET  /api/Ops/AlertLog/{id}         → 200 单条
 *   PUT/POST/DELETE 告警               → 控制器是 `ScopedReadOnlyEntityController`，**只读**
 * 故本层改读**告警记录**，不再假设任何站内通知端点。
 *
 * ★ 语义口径（必须与后端能力对齐，宁缺毋滥）：
 *   · **没有「未读」**：AlertLog 无 IsRead 列，也不能写。顶栏徽标改为
 *     「近 24 小时新增告警数」——服务端可算（实测 `dtStart`/`dtEnd` 过滤生效）。
 *   · 每条用后端真实的 `recovered` 标注「未恢复 / 恢复通知」，不编造状态。
 *   · 不再提供「标记已读 / 删除」：没有写端点，做出来就是点了必失败的假按钮。
 *   · 列表排序用 `sort=pushTime&desc=true`（实测生效；`sort=id` 无效，别用）。
 *
 * 降级：端点不可用 → 显式返回 { ok:false, reason }，组件给可读提示，
 * 不静默显示空列表（那会让用户以为「没有告警」）。
 */

import { http } from './http';
import { t } from '@/locales';
import { getToken } from './token';

/**
 * 端点集中地：告警记录实体的 area/controller。
 * ⚠️ 只写 `/Ops/AlertLog`：消费方是 `http` 实例，其 baseURL 已含 `/api`，
 *    这里再带 `/api` 会拼成 `/api/api/Ops/AlertLog` → 404（静默轮询失败）。
 */
export const ALERT_BASE = '/Ops/AlertLog';

/** F-03 SSE 推送端点。null = 未启用（上游无此端点）。证实后填实际路径 */
export const NOTIFY_STREAM_URL: string | null = null;

/**
 * H-06 通知发送端点。null = 不存在 —— 本工程没有 Notify 控制器，告警由后端作业
 * （定时扫描数据源/作业/异常存量/接口）写入 `Sys_AlertLog`，前端只读。
 * 若未来新增发送动作，填实际路径（如 '/Ops/AlertLog/Publish'）后 NotifySendView 自动启用。
 */
export const NOTIFY_SEND_URL: string | null = null;

/** 告警级别中文名（后端 Level：1=P1 立即推送 2=P2 每日汇总） */
const LEVEL_TEXT: Record<number, string> = { 1: 'P1', 2: 'P2' };

export interface AlertItem {
  id: string | number;
  /** 展示标题：「P1 · 数据源」 */
  title: string;
  /** 正文（后端 Message） */
  content: string;
  /** 对象类型（数据源 / 作业 / 异常存量 / 接口） */
  category: string;
  /** 对象标识（数据源类型、作业编码、接口编号） */
  targetKey: string;
  /** 原因编码（ZeroNew / JobFailed / ExceptionBacklog / InterfaceFailed / Recovered） */
  reason: string;
  /** 1=P1 2=P2 */
  level: number;
  levelText: string;
  /** 是否恢复通知（后端 Recovered：1=是 0=否） */
  recovered: boolean;
  /** 推送时间（空则回退创建时间） */
  createTime: string;
  /** 去重键 */
  alertKey: string;
}

export interface AlertPage {
  ok: boolean;
  rows: AlertItem[];
  total: number;
  /** 近 24 小时新增告警数（顶栏徽标用；不请求时为 0） */
  fresh24h: number;
  reason?: string;
}

function pickRows(data: any): { rows: any[]; total: number } {
  const d = data?.data ?? data;
  if (Array.isArray(d)) return { rows: d, total: d.length };
  if (Array.isArray(d?.list)) return { rows: d.list, total: d.total ?? d.list.length };
  if (Array.isArray(d?.rows)) return { rows: d.rows, total: d.total ?? d.rows.length };
  return { rows: [], total: 0 };
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * 后端时间条件一律用 `yyyy-MM-dd HH:mm:ss` 字符串比较。
 * ⚠️ 上下界都必须带时分秒：只写 `yyyy-MM-dd` 会与落库的 `yyyy-MM-dd 00:00:00`
 * 比较而漏掉当天整天（DFT-024/DFT-058 已踩过两次）。
 */
function fmtDateTime(d: Date): string {
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  );
}

function toItem(x: any): AlertItem {
  const level = Number(x?.level ?? 0);
  const category = String(x?.targetType ?? '');
  return {
    id: x?.id ?? x?.Id ?? 0,
    title: `${LEVEL_TEXT[level] ?? 'P?'} · ${category || '未知对象'}`,
    content: String(x?.message ?? ''),
    category,
    targetKey: String(x?.targetKey ?? ''),
    reason: String(x?.reason ?? ''),
    level,
    levelText: LEVEL_TEXT[level] ?? 'P?',
    recovered: Number(x?.recovered ?? 0) === 1,
    createTime: String(x?.pushTime ?? x?.createTime ?? ''),
    alertKey: String(x?.alertKey ?? ''),
  };
}

/**
 * 拉取告警分页。
 * @param opts.page      页码（1 起；后端参数名是 **pageIndex**，不是 page）
 * @param opts.size      每页条数（pageSize）
 * @param opts.keyword   关键字（后端 `Q`，模糊匹配；实测 q/Q 均可）
 * @param opts.level     级别过滤（1=P1 2=P2）
 * @param opts.targetType 对象类型过滤
 * @param opts.fresh24h  是否同时统计近 24 小时新增（顶栏徽标用，多一次轻量请求）
 */
export async function fetchAlertPage(
  opts: {
    page?: number;
    size?: number;
    keyword?: string;
    level?: number | null;
    targetType?: string;
    fresh24h?: boolean;
  } = {},
): Promise<AlertPage> {
  const { page = 1, size = 20, keyword, level = null, targetType, fresh24h = false } = opts;
  const params: Record<string, unknown> = {
    pageIndex: page,
    pageSize: size,
    // 后端默认按 Id 升序（最旧在前）；告警箱要「最新在前」，实测仅 pushTime 排序生效
    sort: 'pushTime',
    desc: 'true',
  };
  if (keyword) params.q = keyword;
  if (level) params.level = level;
  if (targetType) params.targetType = targetType;

  try {
    let fresh = 0;
    if (fresh24h) {
      const now = new Date();
      const before = new Date(now.getTime() - 24 * 3600 * 1000);
      const fr = await http.get(ALERT_BASE, {
        params: {
          pageIndex: 1,
          pageSize: 1,
          dtStart: fmtDateTime(before),
          dtEnd: fmtDateTime(now),
        },
      });
      fresh = pickRows(fr.data).total;
    }
    const r = await http.get(ALERT_BASE, { params });
    const { rows, total } = pickRows(r.data);
    return { ok: true, rows: rows.map(toItem), total, fresh24h: fresh };
  } catch (err: any) {
    const status = err?.response?.status;
    return {
      ok: false,
      rows: [],
      total: 0,
      fresh24h: 0,
      reason: status
        ? `告警端点返回 ${status}（${ALERT_BASE}）。请确认后端已启动且当前账号拥有「告警记录」菜单的查看权限。`
        : `告警端点不可达：${err?.message ?? t('网络错误')}（${ALERT_BASE}）`,
    };
  }
}

/* ---------------------------------------------------------------------------
 * F-03：SSE 实时流（可选启用）。
 * EventSource 无法带 Authorization 头（浏览器限制）—— 令牌放 query。
 * 端点未配置时 connectStream 返回 null，组件只用轮询。
 * ------------------------------------------------------------------------- */

export interface NotifyStreamHandle {
  close: () => void;
}

export function connectAlertStream(onMessage: (m: AlertItem) => void): NotifyStreamHandle | null {
  if (!NOTIFY_STREAM_URL) return null; // 未证实端点：不启用，轮询兜底
  const es = new EventSource(`${NOTIFY_STREAM_URL}?token=${encodeURIComponent(getToken() ?? '')}`);
  es.onmessage = (ev) => {
    try {
      onMessage(toItem(JSON.parse(ev.data)));
    } catch {
      /* 非 JSON 心跳帧忽略 */
    }
  };
  return { close: () => es.close() };
}

/* ---------------------------------------------------------------------------
 * F-02 告警中心（只读）
 * ★ 不提供 markRead / remove：AlertLog 控制器只读，任何写操作都 404/405。
 * ------------------------------------------------------------------------- */

/** H-06 通知发送负载（字段对齐告警记录：category/title/content） */
export interface NotifySendPayload {
  category?: string;
  title: string;
  content: string;
  url?: string;
}

/**
 * 发送/发布公告（H-06）。NOTIFY_SEND_URL 未证实时显式抛错（不静默、不编造）。
 */
export async function sendNotification(_payload: NotifySendPayload): Promise<void> {
  if (!NOTIFY_SEND_URL) {
    throw new Error(
      '本工程没有通知发送端点：告警由后端作业扫描后写入 Sys_AlertLog，前端只读。' +
        '（api/notify.ts 的 NOTIFY_SEND_URL = null）',
    );
  }
  await http.post(NOTIFY_SEND_URL, _payload);
}

/* ---------------------------------------------------------------------------
 * F-04：移动端推送设备注册/注销。
 * ★ 实测（2026-12-12）：`POST /api/Admin/Notify/RegisterDevice` → 404（无 Notify 控制器），
 *   故常量置 null —— 消息中心里的设备卡片自动隐藏（`pushEnabled = !!URL`）。
 *   将来后端补了推送网关，填回实际路径即可，组件零改动。
 * ------------------------------------------------------------------------- */

export const NOTIFY_DEVICE_REGISTER_URL: string | null = null;
export const NOTIFY_DEVICE_UNREGISTER_URL: string | null = null;

export interface PushDeviceInfo {
  /** 设备唯一码（前端生成持久化，幂等键） */
  deviceCode: string;
  /** 设备名称（UA 精简描述，给人看） */
  deviceName: string;
  /** 平台：ios / android / harmony / desktop / other */
  platform: string;
  /** 推送令牌（厂商通道 / Web Push 订阅，通道未定前可空） */
  pushToken?: string;
}

/** 本地「已注册」标记（视角是本机：准确状态以后端为准，这里只管 UI 初值） */
const DEVICE_CODE_KEY = 'cube.push.deviceCode';
const DEVICE_REGISTERED_KEY = 'cube.push.deviceRegistered';

function detectPlatform(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/HarmonyOS/i.test(ua)) return 'harmony';
  if (/Windows|Macintosh|Linux/i.test(ua)) return 'desktop';
  return 'other';
}

/** 取/生成设备唯一码：优先复用 localStorage 已有码；无则生成并落盘 */
export function getDeviceCode(): string {
  let code = localStorage.getItem(DEVICE_CODE_KEY);
  if (!code) {
    code =
      'web-' +
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
    localStorage.setItem(DEVICE_CODE_KEY, code);
  }
  return code;
}

/** 收集当前设备信息（pushToken 待推送通道定论后补，不影响注册主流程） */
export function collectDeviceInfo(): PushDeviceInfo {
  return {
    deviceCode: getDeviceCode(),
    deviceName: navigator.userAgent.slice(0, 120),
    platform: detectPlatform(),
  };
}

/** 本机是否标记为已注册（UI 初值用；后端才是权威） */
export function isDeviceRegisteredLocally(): boolean {
  return localStorage.getItem(DEVICE_REGISTERED_KEY) === '1';
}

export interface DeviceOpResult {
  ok: boolean;
  reason?: string;
}

function deviceErrText(err: any, op: string): string {
  const status = err?.response?.status;
  if (status === 404) return `推送设备端点返回 404：后端未实现该端点（或未启用移动端推送）。`;
  if (status) return `推送设备${op}失败：端点返回 ${status}。`;
  return `推送设备${op}失败：${err?.message ?? '网络错误'}`;
}

/** 注册本设备到推送通道（幂等：同 deviceCode 重复注册由后端按唯一键处理） */
export async function registerPushDevice(info: PushDeviceInfo = collectDeviceInfo()): Promise<DeviceOpResult> {
  if (!NOTIFY_DEVICE_REGISTER_URL) {
    return { ok: false, reason: '推送设备功能未启用（后端无此端点，见 api/notify.ts）。' };
  }
  try {
    await http.post(NOTIFY_DEVICE_REGISTER_URL, info);
    localStorage.setItem(DEVICE_REGISTERED_KEY, '1');
    return { ok: true };
  } catch (err: any) {
    return { ok: false, reason: deviceErrText(err, '注册') };
  }
}

/** 注销本设备 */
export async function unregisterPushDevice(deviceCode: string = getDeviceCode()): Promise<DeviceOpResult> {
  if (!NOTIFY_DEVICE_UNREGISTER_URL) {
    return { ok: false, reason: '推送设备功能未启用（后端无此端点，见 api/notify.ts）。' };
  }
  try {
    await http.post(NOTIFY_DEVICE_UNREGISTER_URL, { deviceCode });
    localStorage.removeItem(DEVICE_REGISTERED_KEY);
    return { ok: true };
  } catch (err: any) {
    return { ok: false, reason: deviceErrText(err, '注销') };
  }
}
