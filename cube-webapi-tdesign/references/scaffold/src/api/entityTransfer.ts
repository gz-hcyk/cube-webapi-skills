/**
 * entityTransfer.ts —— 列表页「导出 / 导入 / 删除全部」的传输层。
 *
 * 存在理由：这三件事都属于「皮肤必须做、但端点形态随框架版本漂移」的能力。历史教训是
 * 把端点散落在各页面里，端点一变就全仓搜索；且失败被 `.catch(() => {})` 吞掉，表现为
 * 「点了没反应」。本模块把三件事收敛到**一个端点表 + 一句显式错误**：
 *
 *   1. `TRANSFER_ENDPOINTS` 是唯一改动点 —— 端点不合时只改这里，不改调用方；
 *   2. 任何失败都抛出**带完整 URL 与排查指引**的 Error，绝不静默；
 *   3. 后端未提供端点时（404/405），调用方拿到的是可读提示，而不是空白下载。
 *
 * ⚠️ 端点默认值按魔方实体控制器惯例命名，**上线前必须**用 `GET /Cube/Apis`（区域族带 `/api`）
 * 实测确认：搜 `Export` / `Import` / `DeleteAll` 三个动作在目标部署里是否存在、形参是什么。
 * 清单口径提示：旧 MVC 时代的 `ExportFile` / `ImportFile` 在 WebApi 版**不可假设存在**。
 */
import http from './http'
import { t } from '@/locales';

/** 支持导出的格式（后端不支持时会在导出处显式报错，不做静默降级） */
export type ExportFormat = 'xlsx' | 'csv' | 'json' | 'xml' | 'zip'

export const EXPORT_FORMATS: Array<{ value: ExportFormat; label: string }> = [
  { value: 'xlsx', label: 'Excel（.xlsx，中文表头）' },
  { value: 'csv', label: 'Csv（.csv，英文表头）' },
  { value: 'json', label: 'Json（.json）' },
  { value: 'xml', label: 'Xml（.xml）' },
  { value: 'zip', label: 'Zip（.zip）' },
]

/**
 * 端点模板（**唯一改动点**）。路径相对 `http` 实例的 baseURL（已含 `/api`），
 * 故写成 `/{area}/{controller}/Action`，**不要**再写 `/api` 前缀（双重前缀 → 404）。
 */
export const TRANSFER_ENDPOINTS = {
  /** 导出：`GET /{area}/{controller}/Export?format=xlsx&<当前查询参数>` */
  export: (area: string, controller: string) => `/${area}/${controller}/Export`,
  /** 导入：`POST /{area}/{controller}/Import`（multipart，字段名 `file`） */
  import: (area: string, controller: string) => `/${area}/${controller}/Import`,
  /** 删除全部：`POST /{area}/{controller}/DeleteAll?<当前查询参数>` */
  deleteAll: (area: string, controller: string) => `/${area}/${controller}/DeleteAll`,
  /** 清空表：`POST /{area}/{controller}/Clear`（Develop 动作，仅开发模式；C-09） */
  clearTable: (area: string, controller: string) => `/${area}/${controller}/Clear`,
}

/** 传输动作的结果（调用方只关心 ok + 人话 message，不解析后端私有结构） */
export interface TransferResult {
  ok: boolean
  message: string
  /** 实际请求的完整路径（含 baseURL），失败时用于定位 */
  url: string
}

/** 端点缺失时的统一指引（404/405 都归到这句，避免每个调用方各写一套话术） */
const ENDPOINT_HINT =
  '后端可能未提供该动作。用 GET /Cube/Apis 确认 Export / Import / DeleteAll 是否存在，' +
  '再改 api/entityTransfer.ts 的 TRANSFER_ENDPOINTS（唯一改动点）。'

/** 从 Content-Disposition 取文件名，取不到则按 controller + 时间戳兜底 */
function filenameFrom(disposition: unknown, fallbackBase: string, ext: string): string {
  const s = typeof disposition === 'string' ? disposition : ''
  // filename*=UTF-8''xxx 优先（RFC 5987，中文名必须走这条）
  const star = /filename\*=UTF-8''([^;]+)/i.exec(s)
  if (star?.[1]) {
    try {
      return decodeURIComponent(star[1])
    } catch {
      /* 解码失败：继续走普通 filename */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(s)
  if (plain?.[1]) return plain[1]
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')
  return `${fallbackBase}_${stamp}.${ext}`
}

/** 触发浏览器下载（objectURL 用完即释放，避免整页生命周期内泄漏） */
function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // 立即 revoke 在部分浏览器会打断下载，延后一拍
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

/** 把后端以 JSON 形式返回的错误信封读成人话（导出响应类型是 blob，错误体也在 blob 里） */
async function readBlobError(blob: Blob): Promise<string> {
  try {
    const text = await blob.text()
    const body = JSON.parse(text) as { message?: string; code?: number }
    if (body?.message) return body.message
    return text.slice(0, 200)
  } catch {
    return '导出失败：后端返回了非文件内容'
  }
}

/**
 * 导出当前查询条件下的数据。
 *
 * @param params 当前查询参数（**必须**是「已应用到列表」的那份，不是输入框里的草稿：
 *               用户改了条件没点查询时，导出应与屏幕上看到的一致）
 */
export async function downloadExport(
  area: string,
  controller: string,
  format: ExportFormat,
  params: Record<string, unknown> = {},
): Promise<TransferResult> {
  const url = TRANSFER_ENDPOINTS.export(area, controller)
  try {
    const resp = await http.get(url, { params: { ...params, format }, responseType: 'blob' })
    const blob = resp.data as Blob
    const ctype = String(resp.headers?.['content-type'] ?? '')
    // 后端把错误当 200 返回时（信封 JSON），不能存成 .xlsx
    if (ctype.includes('application/json') || ctype.includes('text/html')) {
      throw new Error(await readBlobError(blob))
    }
    saveBlob(blob, filenameFrom(resp.headers?.['content-disposition'], controller, format))
    return { ok: true, message: `已导出 ${format.toUpperCase()}`, url }
  } catch (e: unknown) {
    const err = e as { response?: { status?: number; headers?: Record<string, string> } }
    const status = err?.response?.status
    const base = e instanceof Error ? e.message : String(e)
    const message =
      status === 404 || status === 405
        ? `导出失败（HTTP ${status}）：${url} 不可用。${ENDPOINT_HINT}`
        : `导出失败：${base}`
    throw new Error(message)
  }
}

/** 导入结果的归一化形态（后端字段大小写/层级不统一，这里只认「成功数/失败数/逐行错误」） */
export interface ImportOutcome {
  success: number
  failed: number
  message: string
  /** 逐行错误（后端给出时才有），用于「下载失败行」或表格展示 */
  errors: string[]
}

/** 数字兜底：后端可能给 number、字符串数字、或完全不给 */
function toCount(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/**
 * 导入：一个入口自动识别 Excel / Csv / Json / Zip。
 * 识别由**后端**做（扩展名 + 内容嗅探），前端只负责把原文件整份发过去并展示结果——
 * 前端嗅探会与后端规则打架，且 Zip 内部结构前端无法预判。
 *
 * @param onProgress 可选进度回调（大文件时给用户「在传」的确定感）
 */
export async function importEntityFile(
  area: string,
  controller: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<ImportOutcome> {
  const url = TRANSFER_ENDPOINTS.import(area, controller)
  const form = new FormData()
  // 字段名固定 `file`：与 Cube 官方的上传/导入表单约定一致（改这里要同步改后端形参名）
  form.append('file', file, file.name)
  try {
    const resp = await http.post(url, form, {
      onUploadProgress: (evt) => {
        if (!onProgress || !evt.total) return
        onProgress(Math.round((evt.loaded / evt.total) * 100))
      },
    })
    const body = resp.data as { code?: number; message?: string; data?: unknown }
    if (typeof body?.code === 'number' && body.code !== 0) {
      throw new Error(body.message || '导入失败')
    }
    const d = body?.data as Record<string, unknown> | number | string | null | undefined
    const obj = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>
    const success = toCount(obj.success ?? obj.Success ?? (typeof d === 'number' ? d : 0))
    const failed = toCount(obj.failed ?? obj.Fail ?? obj.Failed ?? 0)
    const rawErrors = obj.errors ?? obj.Errors
    const errors = Array.isArray(rawErrors) ? rawErrors.map((x) => String(x)) : []
    const message =
      String(obj.message ?? '') ||
      (failed > 0 ? `导入完成：成功 ${success} 行，失败 ${failed} 行` : `导入完成：成功 ${success} 行`)
    return { success, failed, message, errors }
  } catch (e: unknown) {
    const err = e as { response?: { status?: number; data?: { message?: string } } }
    const status = err?.response?.status
    const base = err?.response?.data?.message || (e instanceof Error ? e.message : String(e))
    if (status === 404 || status === 405) {
      throw new Error(`导入失败（HTTP ${status}）：${url} 不可用。${ENDPOINT_HINT}`)
    }
    throw new Error(`导入失败：${base}`)
  }
}

/**
 * 删除全部：删除**当前查询条件匹配**的行（不是整表清空）。
 * 语义边界（与清单 C-08 / C-09 对齐）：
 *  - 无条件时**禁止**调用：那是「清空表」，属开发模式专属动作，不能用一个普通按钮实现；
 *  - 条件直接取当前查询参数，前端**不做** base64 二次编码（后端已按 pager 解析）。
 */
export async function deleteAllByQuery(
  area: string,
  controller: string,
  params: Record<string, unknown>,
): Promise<TransferResult> {
  const meaningful = Object.keys(params).filter((k) => {
    const v = params[k]
    return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)
  })
  if (!meaningful.length) {
    throw new Error(t('无查询条件时禁止「删除全部」——请先设置筛选条件；清空整表属开发模式动作（C-09）。'))
  }
  const url = TRANSFER_ENDPOINTS.deleteAll(area, controller)
  try {
    const resp = await http.post(url, null, { params })
    const body = resp.data as { code?: number; message?: string; data?: unknown }
    if (typeof body?.code === 'number' && body.code !== 0) {
      throw new Error(body.message || '删除失败')
    }
    const n = toCount(body?.data)
    return { ok: true, message: n > 0 ? `已删除 ${n} 条` : '删除完成', url }
  } catch (e: unknown) {
    const err = e as { response?: { status?: number } }
    const status = err?.response?.status
    const base = e instanceof Error ? e.message : String(e)
    if (status === 404 || status === 405) {
      throw new Error(`删除失败（HTTP ${status}）：${url} 不可用。${ENDPOINT_HINT}`)
    }
    throw new Error(`删除失败：${base}`)
  }
}

/**
 * 前端本地导出 Csv（**不依赖后端**）：把当前页已加载的数据导出。
 * 用途：后端未提供导出端点时的可用降级，或「只导当前页」的轻量需求。
 * 注意：只含**当前页**，不是全量 —— 需要全量请走 `downloadExport`。
 */
export function exportCsvLocally(
  baseName: string,
  columns: Array<{ colKey: string; title?: string }>,
  rows: Array<Record<string, unknown>>,
): TransferResult {
  const cols = columns.filter((c) => c.colKey !== 'operation')
  const esc = (v: unknown): string => {
    if (v === null || v === undefined) return ''
    const s = String(v)
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const head = cols.map((c) => esc(c.title ?? c.colKey)).join(',')
  const body = rows.map((r) => cols.map((c) => esc(r[c.colKey])).join(',')).join('\r\n')
  // BOM：Excel 打开中文不乱码（缺它就是「鍚嶇О」乱码）
  const blob = new Blob(['\uFEFF' + head + '\r\n' + body], { type: 'text/csv;charset=utf-8' })
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')
  saveBlob(blob, `${baseName}_${stamp}.csv`)
  return { ok: true, message: `已导出当前页 ${rows.length} 行`, url: '(local)' }
}

/**
 * 清空整表（C-09）—— **开发模式 + 系统管理员**双重前提，业务上等价于「删库重来」。
 *
 * 与 `deleteAllByQuery` 的区别（两者不是同一件事，绝不能互相替代）：
 *   · deleteAllByQuery：删「当前筛选条件」命中的行，无条件下禁止调用
 *   · clearTable：清整张表，**不需要**条件，危险等级最高
 *
 * 防护（三道，缺一不可）：
 *   1. 调用方必须显式传 confirmText 且精确等于 `'CLEAR'`（防误触/防脚本化调用）
 *   2. 端点名走 TRANSFER_ENDPOINTS.clearTable（后端 Develop 动作，默认仅 DEBUG 编译开放）
 *   3. 失败一律抛带 URL 的错误，不静默成功
 */
export async function clearTable(
  area: string,
  controller: string,
  confirmText: string,
): Promise<TransferResult> {
  if (confirmText !== 'CLEAR') {
    throw new Error(t('清空表需显式确认（confirmText 必须为 "CLEAR"）—— 该动作不可撤销。'))
  }
  const url = TRANSFER_ENDPOINTS.clearTable(area, controller)
  try {
    const resp = await http.post(url)
    const body = resp.data as { code?: number; message?: string; data?: unknown }
    if (typeof body?.code === 'number' && body.code !== 0) {
      throw new Error(body.message || '清空失败')
    }
    const n = toCount(body?.data)
    return { ok: true, message: n > 0 ? `已清空 ${n} 条` : '已清空', url }
  } catch (e: unknown) {
    const err = e as { response?: { status?: number } }
    const status = err?.response?.status
    const base = e instanceof Error ? e.message : String(e)
    if (status === 404 || status === 405) {
      throw new Error(`清空失败（HTTP ${status}）：${url} 不可用。${ENDPOINT_HINT}`)
    }
    if (status === 403) {
      throw new Error(`清空被拒绝（HTTP 403）：${url} 仅在开发模式且系统管理员可用。`)
    }
    throw new Error(`清空失败：${base}`)
  }
}
