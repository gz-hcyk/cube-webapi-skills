/**
 * notify.ts — 站内通知传输层（F-01 铃铛 / F-02 消息中心 / F-03 实时流）。
 *
 * 端点口径（与 entityTransfer.ts 同一原则 —— 端点集中在这一处，不假设未证实端点）：
 *   · 列表 / 未读数 / 标记已读 / 删除，走 Notify 实体控制器的标准 REST：
 *       GET    /api/Admin/Notify            （分页 + 查询参数）
 *       PUT    /api/Admin/Notify/{id}       （整体更新，标记已读用它改 isRead）
 *       DELETE /api/Admin/Notify/{id}
 *     若目标工程里 Notify 挂在别的区域，改 NOTIFY_BASE 一处即可。
 *   · SSE 实时流（F-03）：**上游未证实**专用推送端点，默认关闭。
 *     NOTIFY_STREAM_URL 填了才启用 EventSource；断线自动重连；轮询兜底永远在跑
 *     （SSE 只作为「更快得知」的通道，不作为数据权威 —— 避免双通道数据源打架）。
 *
 * 降级：列表端点 404 / 无权限 → 显式返回 { ok:false, reason }，组件给出可读提示，
 * 不静默显示空列表（那会让用户以为「没有通知」）。
 */

import { http } from './http';
import { getToken } from './token';

/** 端点集中地：Notify 实体的 area/controller。端点漂移只改这里 */
export const NOTIFY_BASE = '/api/Admin/Notify';

/** F-03 SSE 推送端点。null = 未启用（上游未证实）。证实后填 '/api/Admin/Notify/stream' 之类 */
export const NOTIFY_STREAM_URL: string | null = null;

/**
 * H-06 通知发送端点。null = 未证实 —— MVC 版魔方的「发布通知」在 WebApi 部署上
 * 没有可假设的对应端点（可能是动作控制器也可能根本没有），**禁止编造**。
 * 证实后填实际路径（如 '/api/Admin/Notify/Publish'），NotifySendView 的发送按钮才可用。
 */
export const NOTIFY_SEND_URL: string | null = null;

export interface NotifyMessage {
  id: string | number;
  title?: string;
  content?: string;
  category?: string;
  isRead?: boolean;
  createTime?: string;
  url?: string; // 处理跳转地址（可选）
}

export interface NotifyPage {
  ok: boolean;
  rows: NotifyMessage[];
  total: number;
  unread: number;
  reason?: string; // ok=false 时的可读原因
}

function pickRows(data: any): { rows: any[]; total: number } {
  // 兼容三种包裹：{data:[...]} 直接数组 / {data:{list,total}} / {data:{rows,total}}
  const d = data?.data ?? data;
  if (Array.isArray(d)) return { rows: d, total: d.length };
  if (Array.isArray(d?.list)) return { rows: d.list, total: d.total ?? d.list.length };
  if (Array.isArray(d?.rows)) return { rows: d.rows, total: d.total ?? d.rows.length };
  return { rows: [], total: 0 };
}

const camelKey = (o: any): any => {
  if (!o || typeof o !== 'object') return o;
  const out: any = {};
  for (const k of Object.keys(o)) {
    const ck = k.startsWith('Is') ? k[0].toLowerCase() + k.slice(1) : k.replace(/^([A-Z])/, (m) => m.toLowerCase());
    out[ck] = o[k];
  }
  return out;
};

/**
 * 拉取通知分页 + 未读数。
 * 未读数实现：同条件查 isRead=false 的 total —— 一次请求只做一件事，避免依赖不存在的统计端点。
 */
export async function fetchNotifyPage(opts: {
  page?: number;
  size?: number;
  keyword?: string;
  category?: string;
  isRead?: boolean | null;
} = {}): Promise<NotifyPage> {
  const { page = 1, size = 20, keyword, category, isRead = null } = opts;
  const params: Record<string, unknown> = { page, pageSize: size };
  if (keyword) params.q = keyword;
  if (category) params.category = category;
  try {
    let unread = 0;
    if (isRead !== false) {
      // 未读统计只在「非纯未读视图」下需要（纯未读视图 total 即未读数）
      const ur = await http.get(NOTIFY_BASE, { params: { ...params, isRead: false, pageSize: 1 } });
      unread = pickRows(ur.data).total;
    }
    const r = await http.get(NOTIFY_BASE, { params: { ...params, ...(isRead === null ? {} : { isRead }) } });
    const { rows, total } = pickRows(r.data);
    return {
      ok: true,
      rows: rows.map(camelKey).map((x: any) => ({
        id: x.id ?? x.ID,
        title: x.title,
        content: x.content ?? x.message,
        category: x.category,
        isRead: x.isRead === true || x.isread === true,
        createTime: x.createTime,
        url: x.url,
      })),
      total,
      unread: isRead === false ? total : unread,
    };
  } catch (err: any) {
    const status = err?.response?.status;
    return {
      ok: false,
      rows: [],
      total: 0,
      unread: 0,
      reason: status
        ? `Notify 端点返回 ${status}（${NOTIFY_BASE}）。若本工程未启用站内通知，可移除顶栏 NotifyBell；若区域不同，改 api/notify.ts 的 NOTIFY_BASE。`
        : `Notify 端点不可达：${err?.message ?? '网络错误'}（${NOTIFY_BASE}）`,
    };
  }
}

/**
 * 标记已读：走实体更新 **PUT /{area}/{controller}**（主键在 body，**不是** PUT /{base}/{id}）。
 * 契约依据同 useEntityResource.update：NewLife.Cube WebApi 的 ObjectController 路由是
 * `[HttpPut("/[area]/[controller]")] Update(TObject obj)` —— 写 `/Notify/{id}` 会 405。
 * 因此这里必须带全行（只改 isRead 会丢其它列，后端按整对象更新）。
 */
export async function markNotifyRead(msg: NotifyMessage): Promise<void> {
  await http.put(NOTIFY_BASE, { ...msg, isRead: true });
}

/** 删除单条通知：DELETE /{area}/{controller}/{id}（删除路由带 id，与更新不同） */
export async function deleteNotify(id: string | number): Promise<void> {
  await http.delete(`${NOTIFY_BASE}/${id}`);
}

/* ---------------------------------------------------------------------------
 * F-03：SSE 实时流（可选启用）。
 * EventSource 无法带 Authorization 头（浏览器限制）—— 令牌放 query（token 参数名
 * 以目标工程网关为准）。端点未配置时 connectStream 返回 null，组件只用轮询。
 * ------------------------------------------------------------------------- */

export interface NotifyStreamHandle {
  close: () => void;
}

/**
 * F-03：SSE 连接状态。connected=正常收流；reconnecting=断线退避重连中；
 * failed=连续重试耗尽（停止自动重试，等下次手动 connect 或刷新页面）。
 */
export type NotifyStreamState = 'connected' | 'reconnecting' | 'failed';

/**
 * 指数退避参数：0.5s 起，×2，封顶 30s；连续 6 次失败后停（约累计 63s），
 * 避免端点失效时空转打后端。EventSource 的浏览器内建重连只覆盖网络层瞬断，
 * 服务端返回非 200（503/404）时 EventSource 会直接死掉不再重试——这就是手动退避存在的理由。
 */
const STREAM_RETRY_MAX = 6;
const STREAM_RETRY_BASE_MS = 500;
const STREAM_RETRY_CAP_MS = 30_000;

export function connectNotifyStream(
  onMessage: (m: NotifyMessage) => void,
  onState?: (s: NotifyStreamState) => void,
): NotifyStreamHandle | null {
  if (!NOTIFY_STREAM_URL) return null; // 未证实端点：不启用，轮询兜底
  let es: EventSource | null = null;
  let closed = false;
  let attempt = 0;
  let retryTimer: number | undefined;

  const cleanup = () => {
    if (es) {
      es.onerror = null;
      es.onopen = null;
      es.onmessage = null;
      es.close();
      es = null;
    }
  };

  const connect = () => {
    if (closed) return;
    cleanup();
    onState?.(attempt === 0 ? 'connected' : 'reconnecting');
    es = new EventSource(`${NOTIFY_STREAM_URL}?token=${encodeURIComponent(getToken() ?? '')}`);
    es.onopen = () => {
      attempt = 0; // 连上即复位退避
      onState?.('connected');
    };
    es.onmessage = (ev) => {
      try {
        onMessage(JSON.parse(ev.data) as NotifyMessage);
      } catch {
        /* 非 JSON 心跳帧忽略 */
      }
    };
    es.onerror = () => {
      cleanup();
      if (closed) return;
      attempt += 1;
      if (attempt > STREAM_RETRY_MAX) {
        onState?.('failed'); // 耗尽：显式交棒给轮询，不再自动重试
        return;
      }
      const delay = Math.min(STREAM_RETRY_BASE_MS * 2 ** (attempt - 1), STREAM_RETRY_CAP_MS);
      retryTimer = window.setTimeout(connect, delay);
    };
  };

  connect();
  return {
    close: () => {
      closed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      cleanup();
    },
  };
}

/** H-06 通知发送负载（字段对齐 Notify 实体：category/title/content/url） */
export interface NotifySendPayload {
  category?: string;
  title: string;
  content: string;
  url?: string;
}

/**
 * 发送/发布公告（H-06）。NOTIFY_SEND_URL 未证实时显式抛错（不静默、不编造）。
 */
export async function sendNotification(payload: NotifySendPayload): Promise<void> {
  if (!NOTIFY_SEND_URL) {
    throw new Error(
      '通知发送端点未证实（api/notify.ts 的 NOTIFY_SEND_URL = null）。' +
        '请以 GET /Cube/Apis 实测输出确认发送端点后填入常量，本页发送按钮才会启用。',
    )
  }
  await http.post(NOTIFY_SEND_URL, payload)
}

/* ---------------------------------------------------------------------------
 * F-04：移动端推送设备注册/注销。
 * 端点按《魔方皮肤功能清单》口径：POST /Notify/RegisterDevice、/Notify/UnregisterDevice。
 * 设备唯一码 deviceCode 由前端生成并持久化（localStorage），注册/注销都以它为幂等键 ——
 * 同一浏览器重复注册只对应一台设备；deviceCode 生成后不再变化（注销也不删码，
 * 避免注销重注产生新码在后端堆积僵尸行）。
 * 运行期降级：端点 404 / 无权限 → { ok:false, reason }，UI 卡片给可读指引，不静默失败。
 * ------------------------------------------------------------------------- */

/** F-04 设备注册端点。设为 null 可整体停用推送设备功能（消息中心的设备卡片随之隐藏） */
export const NOTIFY_DEVICE_REGISTER_URL: string | null = '/api/Admin/Notify/RegisterDevice';
/** F-04 设备注销端点 */
export const NOTIFY_DEVICE_UNREGISTER_URL = '/api/Admin/Notify/UnregisterDevice';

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
  reason?: string; // ok=false 时的可读原因（含排查指引）
}

function deviceErrText(err: any, op: string): string {
  const status = err?.response?.status;
  if (status === 404)
    return `推送设备端点返回 404：后端未实现 /Notify/RegisterDevice（或目标工程未启用移动端推送）。`;
  if (status) return `推送设备${op}失败：端点返回 ${status}。`;
  return `推送设备${op}失败：${err?.message ?? '网络错误'}`;
}

/** 注册本设备到推送通道（幂等：同 deviceCode 重复注册由后端按唯一键处理） */
export async function registerPushDevice(info: PushDeviceInfo = collectDeviceInfo()): Promise<DeviceOpResult> {
  if (!NOTIFY_DEVICE_REGISTER_URL) {
    return { ok: false, reason: '推送设备功能未启用（api/notify.ts 的 NOTIFY_DEVICE_REGISTER_URL = null）。' };
  }
  try {
    await http.post(NOTIFY_DEVICE_REGISTER_URL, info);
    localStorage.setItem(DEVICE_REGISTERED_KEY, '1');
    return { ok: true };
  } catch (err: any) {
    return { ok: false, reason: deviceErrText(err, '注册') };
  }
}

/** 注销本设备。deviceCode 保留不删（见上注释），只清「已注册」标记 */
export async function unregisterPushDevice(deviceCode: string = getDeviceCode()): Promise<DeviceOpResult> {
  try {
    await http.post(NOTIFY_DEVICE_UNREGISTER_URL, { deviceCode });
    localStorage.removeItem(DEVICE_REGISTERED_KEY);
    return { ok: true };
  } catch (err: any) {
    return { ok: false, reason: deviceErrText(err, '注销') };
  }
}
