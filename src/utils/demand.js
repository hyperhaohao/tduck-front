import Vue from 'vue'
import { capabilities } from '@/api/demand'

export const demandState = Vue.observable({
  enabled: false,
  admin: false,
  documentAccess: false,
  formManage: false,
  formSort: false,
  org: false,
  userManage: false,
  permissionApi: false,
  granted: [],
  global: false,
  handler: false,
  manage: false,
  viewAny: false,
  ledger: false,
  mineUnread: 0,
  pending: 0,
  publicationUnread: 0,
  noticeUnread: 0,
  approvalPending: 0,
  approver: false
})
export async function refreshDemand() {
  const response = await capabilities()
  const data = response.data || {}
  // 旧后端没有新字段时回退到原 admin 语义，保证前端可先行部署。
  const documentAccess =
    data.documentAccess === undefined ? !!data.admin : !!data.documentAccess
  const formManage = data.formManage === undefined ? documentAccess : !!data.formManage
  const org = data.org === undefined ? documentAccess : !!data.org
  Object.assign(demandState, {
    enabled: !!data.enabled,
    admin: documentAccess,
    documentAccess,
    formManage,
    formSort: !!data.formSort,
    org,
    userManage: !!data.userManage,
    permissionApi: !!data.permissionApi,
    granted: Array.isArray(data.granted) ? data.granted : [],
    global: !!data.global,
    handler: !!data.handler,
    manage: !!data.manage,
    viewAny: !!data.viewAny,
    ledger:
      data.ledger === undefined
        ? !!data.manage || !!data.viewAny || !!data.handler
        : !!data.ledger,
    mineUnread: data.mineUnread || 0,
    pending: data.pending || 0,
    publicationUnread: data.publicationUnread || 0,
    noticeUnread: data.noticeUnread || 0,
    approvalPending: data.approvalPending || 0,
    approver: !!data.approver
  })
  return demandState
}
export const decisions = {
  PENDING: '待评估',
  ACCEPTED: '采纳',
  DEFERRED: '暂缓',
  REJECTED: '不采纳',
  APPROVAL_REJECTED: '已驳回'
}
export const approvalModes = {
  NONE: '不审批',
  DIRECT: '直属主管审批',
  HIERARCHY: '逐级审批'
}
export const approvalStepStatuses = {
  WAITING: '未开始',
  PENDING: '待审批',
  APPROVED: '已通过',
  REJECTED: '已驳回',
  SKIPPED: '已跳过'
}
export const outcomeDecisions = { ACCEPTED: '采纳', DEFERRED: '暂缓', REJECTED: '不采纳' }
export const progresses = { NONE: '—', PLANNED: '待实施', IN_PROGRESS: '实施中', COMPLETED: '已完成' }
export const dueStatuses = { NONE: '未设置', NORMAL: '正常', DUE_SOON: '临期', OVERDUE: '超期' }
export const extensionStatuses = {
  NONE: '',
  PENDING: '延期待审',
  APPROVED: '已延期',
  REJECTED: '延期驳回'
}
export const badgeValue = (value) => Math.max(0, Number(value) || 0)

/** 上传字段只有文件名、没有有效地址时返回文件名；提交前用于阻止坏附件入库。 */
export function brokenAttachmentNames(model) {
  const names = new Set()
  const uploadKey = /^(upload|image_upload)/i
  function checkValue(value) {
    if (Array.isArray(value)) {
      value.forEach(checkValue)
      return
    }
    if (!value || typeof value !== 'object') return
    const name = String(value.name == null ? '' : value.name).trim()
    const url = String(value.url == null ? '' : value.url).trim()
    if (name && (!url || ['undefined', 'null'].includes(url.toLowerCase()))) {
      names.add(name)
      return
    }
    Object.keys(value).forEach((key) => scanValue(value[key]))
  }
  function scanValue(value) {
    if (Array.isArray(value)) {
      value.forEach(scanValue)
      return
    }
    if (!value || typeof value !== 'object') return
    Object.keys(value).forEach((key) => {
      if (uploadKey.test(key)) checkValue(value[key])
      else scanValue(value[key])
    })
  }
  scanValue(model)
  return Array.from(names)
}
export function safeLocalPath(path, fallback = '/demand/home') {
  return typeof path === 'string' &&
    path.startsWith('/') &&
    !path.startsWith('//') &&
    !/[\\\r\n]/.test(path) &&
    !/%2f|%5c/i.test(path)
    ? path
    : fallback
}

export const implementationProgresses = { PLANNED: '待实施', IN_PROGRESS: '实施中', COMPLETED: '已完成' }

/** 解析导出响应；服务端返回 JSON 错误时给出具体提示。 */
export async function resolveXlsxBlob(response) {
  const blob = response instanceof Blob ? response : response && response.data
  if (!(blob instanceof Blob)) throw new Error('导出失败，请稍后重试')
  if ((blob.type || '').includes('json')) {
    let message = '导出失败，请稍后重试'
    try {
      const body = JSON.parse(await blob.text())
      if (body && body.msg) message = body.msg
    } catch (e) {
      /* 非标准错误体使用默认提示。 */
    }
    throw new Error(message)
  }
  return blob
}

/** 导出文件名时间戳，精确到分钟。 */
export function exportStamp() {
  const d = new Date()
  const p = (n) => (n < 10 ? '0' + n : '' + n)
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}
