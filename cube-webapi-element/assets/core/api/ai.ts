/**
 * ai.ts —— AI 能力传输层（E-03 AI 诊断 / I-01 AI 助手）。
 *
 * 与 api/notify.ts 同一纪律：端点随框架版本/部署开关漂移，因此——
 *   1) 端点集中在 AI_ENDPOINTS 一处（漂移只改这里）；
 *   2) 未证实/未开启的能力**显式降级**（返回 unavailable 而不是静默隐藏或假装可用）；
 *   3) SSE 走 fetch + ReadableStream（EventSource 不支持 Authorization 头，不能用）。
 *
 * 开关契约（I-01）：`GET /Cube/GetAiConfig`（根族控制器，无 [Area] ⇒ **不带 /api**，走 rawHttp）。
 *   约定响应形如 { site: { features: { ai: { enabled: boolean, ... } } } } 或 { enabled: boolean }。
 *   本模块做多键自适应（features.ai.enabled → aiEnabled → enabled），全不命中视为 disabled ——
 *   宁可不显示入口，不可显示一个点了没反应的假按钮。
 */

import http, { getRaw, rawHttp } from './http';
import { getToken } from './token';

/** 端点表（唯一改动点）。key 前缀 `raw:` 表示根族（不带 /api）。 */
export const AI_ENDPOINTS = {
  /** GET 配置：I-01 开关判定（根族 /Cube/GetAiConfig，不带 /api） */
  config: () => '/Cube/GetAiConfig',
  /** POST 对话：I-01（SSE 或普通信封，按响应 Content-Type 自适应；fetch 直连，相对根路径） */
  chat: () => '/Ai/AiChat',
  /** POST 操作结果（表单桥接回执）：I-01 */
  operationResult: () => '/Ai/OperationResult',
  /** POST AI 诊断：E-03（区域族 /api/Admin/Index/AiDiagnose，带 /api —— 走 http 实例） */
  diagnose: () => '/Admin/Index/AiDiagnose',
} as const;

export interface AiConfig {
  available: boolean;
  /** 不 available 时的人话原因（用于控制台 warn 与降级提示） */
  reason?: string;
  /** 透传其余配置（模型名、欢迎语等），组件可按需读取 */
  raw?: any;
}

/** 拉取 AI 能力开关。任何失败都归一化为 { available:false, reason }，绝不抛出。 */
export async function fetchAiConfig(): Promise<AiConfig> {
  try {
    const env = await getRaw<any>(AI_ENDPOINTS.config());
    const p = env && typeof env === 'object' && 'code' in env ? (env as any).data : env;
    if (!p) return { available: false, reason: 'GetAiConfig 返回空' };
    const features = p?.site?.features?.ai ?? p?.features?.ai ?? p?.ai ?? p;
    const enabled = features?.enabled ?? features?.Enabled ?? p?.aiEnabled ?? p?.AIEnabled ?? false;
    if (!enabled) return { available: false, reason: 'AI 功能未开启（Site.features.ai.enabled）', raw: p };
    return { available: true, raw: p };
  } catch (e: any) {
    return { available: false, reason: `GetAiConfig 不可达：${e?.message ?? e}` };
  }
}

/* ---------------------------------------------------------------------------
 * SSE（fetch 流式读取）。EventSource 无法带 Authorization 头，故用 fetch 手工解析
 * `data: ...\n\n` 帧；失败/中断都通过 onEvent({type:'error'}) 显式外抛，不静默。
 * ------------------------------------------------------------------------- */

export type AiSseHandler = (ev: {
  type: 'delta' | 'done' | 'error';
  /** delta：增量文本；error：错误信息 */
  text?: string;
  status?: number;
}) => void;

/**
 * POST 发起流式请求并逐帧回调。返回 abort 函数（关闭抽屉/切换页面时调用）。
 * body 由调用方组（{ question, context... }），本层不猜测字段名。
 */
export function openAiSse(url: string, body: unknown, onEvent: AiSseHandler): () => void {
  const ctrl = new AbortController();
  (async () => {
    try {
      const token = getToken();
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body ?? {}),
        signal: ctrl.signal,
      });
      if (!resp.ok) {
        onEvent({
          type: 'error',
          status: resp.status,
          text:
            resp.status === 403
              ? '没有权限使用 AI 功能（403）。'
              : resp.status === 404
                ? `AI 端点不存在（404）：${url}。请确认部署版块是否内置 AI。`
                : `AI 请求失败（HTTP ${resp.status}）`,
        });
        return;
      }
      const ct = resp.headers.get('content-type') ?? '';
      // 非流式响应（普通 JSON 信封）：一次成型，不打字机效果
      if (!ct.includes('text/event-stream')) {
        const env = await resp.json().catch(() => null);
        const text = env?.data?.answer ?? env?.data?.content ?? env?.data ?? '';
        onEvent({ type: 'delta', text: typeof text === 'string' ? text : JSON.stringify(text) });
        onEvent({ type: 'done' });
        return;
      }
      // SSE 流：按空行分帧，取 data: 行
      const reader = resp.body?.getReader();
      if (!reader) {
        onEvent({ type: 'error', text: '响应无可读流（body 为空）' });
        return;
      }
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let idx: number;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const frame = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          for (const line of frame.split('\n')) {
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (payload === '[DONE]') {
              onEvent({ type: 'done' });
              return;
            }
            // 帧体优先按 JSON 解析（{content|answer|text}），失败按纯文本
            try {
              const j = JSON.parse(payload);
              const t = j?.content ?? j?.answer ?? j?.text ?? j?.data ?? '';
              if (t) onEvent({ type: 'delta', text: String(t) });
            } catch {
              if (payload) onEvent({ type: 'delta', text: payload });
            }
          }
        }
      }
      onEvent({ type: 'done' });
    } catch (e: any) {
      if (e?.name === 'AbortError') return; // 主动取消不算错误
      onEvent({ type: 'error', text: e?.message ?? String(e) });
    }
  })();
  return () => ctrl.abort();
}

/** AI 诊断（E-03）：POST /api/Admin/Index/AiDiagnose，走 http 实例（baseURL 已带 /api）。
 *  响应可能是普通信封（诊断文本）；SSE 流式版本组件层用 openAiSse 接，此处只提供信封路径。 */
export async function fetchAiDiagnose(): Promise<string> {
  const resp = await http.post(AI_ENDPOINTS.diagnose());
  const body = resp.data as any;
  if (typeof body?.code === 'number' && body.code !== 0) {
    throw new Error(body.message || 'AI 诊断失败');
  }
  const d = body?.data;
  return typeof d === 'string' ? d : d ? JSON.stringify(d, null, 2) : '';
}

/** rawHttp 供 SSE 组件判断根族路径前缀使用（I-01） */
export { rawHttp };
