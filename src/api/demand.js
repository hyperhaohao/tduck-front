import request from './index'
import { readSseStream } from '@/utils/sseStream'
import { getToken } from '@/utils/auth'

export const capabilities = () => request.get('/demand-api/capabilities')
export const listForms = () => request.get('/demand-api/forms')
export const formInfo = (key, config) => request.get(`/demand-api/forms/${encodeURIComponent(key)}`, config)
export const listRequests = (params) => request.get('/demand-api/requests', { params })
export const requestSummary = (params) => request.get('/demand-api/requests/summary', { params })
export const requestDetail = (id) => request.get(`/demand-api/requests/${id}`)
export const entrySchema = (key) =>
  request.get(`/demand-api/forms/${encodeURIComponent(key)}/entry/schema`)
export const entryUsers = (key, keyword = '') =>
  request.get(`/demand-api/forms/${encodeURIComponent(key)}/entry/users`, { params: { keyword } })
export const entryTemplate = (key) =>
  request.get(`/demand-api/forms/${encodeURIComponent(key)}/entry/template`, {
    responseType: 'blob',
    silent: true
  })
export const previewEntries = (key, rows) =>
  request.post(`/demand-api/forms/${encodeURIComponent(key)}/entry/preview`, { rows })
export const createEntry = (key, data, config) =>
  request.post(`/demand-api/forms/${encodeURIComponent(key)}/entry`, data, config)
export const lookup = (data) => request.post('/demand-api/lookup', data, { skipAuthentication: true })
export const assign = (id, data, config) => request.post(`/demand-api/requests/${id}/assign`, data, config)
export const urgeRequest = (id, data, config) =>
  request.post(`/demand-api/requests/${id}/urge`, data, config)
export const applyExtension = (id, data, config) =>
  request.post(`/demand-api/requests/${id}/extension`, data, config)
export const decideExtension = (id, data, config) =>
  request.post(`/demand-api/requests/${id}/extension/decision`, data, config)
export const outcome = (id, data, config) => request.post(`/demand-api/requests/${id}/outcome`, data, config)
export const message = (id, data, config) => request.post(`/demand-api/requests/${id}/messages`, data, config)
export const followUp = (id, data, config) => request.post(`/demand-api/requests/${id}/followup`, data, config)
export const deleteRequest = (id, data, config) =>
  request.post(`/demand-api/requests/${id}/delete`, data, config)
export const deletedRequests = () => request.get('/demand-api/requests/deleted')
export const deletedRequestSummary = () => request.get('/demand-api/requests/deleted/summary')
export const deletedRequestPage = (params) =>
  request.get('/demand-api/requests/deleted/page', { params })
export const restoreRequest = (id) =>
  request.post(`/demand-api/requests/${encodeURIComponent(id)}/restore`)
export const purgeRequest = (id) =>
  request.post(`/demand-api/requests/${encodeURIComponent(id)}/purge`)
export const markRead = (data) => request.post('/demand-api/read', data)

/** 用整张工单生成简要公示；服务端开启深度思考并以 SSE 返回。 */
export async function publicationBrief(id, { signal, onEvent } = {}) {
  const base = process.env.VUE_APP_API_ROOT || ''
  const response = await fetch(`${base}/demand-api/requests/${id}/publication/brief`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      token: getToken()
    },
    body: '{}',
    signal,
    cache: 'no-store'
  })
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('text/event-stream')) {
    let message = 'AI 生成失败，可手动填写简要公示内容'
    try {
      const body = await response.json()
      if (body && body.msg) message = body.msg
    } catch (e) {
      // 非 JSON 错误响应，保留默认提示
    }
    throw new Error(message)
  }
  if (!response.body) throw new Error('当前浏览器不支持流式响应，请升级浏览器')
  return readSseStream(response.body, onEvent)
}
export const publications = (includeArchived) =>
  request.get('/demand-api/publications', { params: { includeArchived: includeArchived ? 1 : 0 } })
export const publicationDetail = (id) => request.get(`/demand-api/publications/${id}`)
export const publish = (id, data, config) =>
  request.post(`/demand-api/requests/${id}/publication`, data, config)
export const skipPublication = (id, data, config) =>
  request.post(`/demand-api/requests/${id}/publication/skip`, data, config)
export const archivePublication = (id, data, config) =>
  request.post(`/demand-api/publications/${id}/archive`, data, config)
export const deletePublication = (id, data, config) =>
  request.post(`/demand-api/publications/${id}/delete`, data, config)
export const autoPublish = (id, data, config) =>
  request.post(`/demand-api/requests/${id}/publication/auto`, data, config)
export const handlers = (key) => request.get(`/demand-api/forms/${encodeURIComponent(key)}/handlers`)
export const exportRequests = (params) =>
  request.get('/demand-api/export/requests', {
    params,
    responseType: 'blob',
    timeout: 120000,
    silent: true
  })
export const exportPublications = (params) =>
  request.get('/demand-api/export/publications', {
    params,
    responseType: 'blob',
    timeout: 120000,
    silent: true
  })
export const adminForms = () => request.get('/demand-api/admin/forms')
export const sortForms = (formKeys) =>
  request.post('/demand-api/admin/forms/sort', { formKeys })
export const deletedForms = () => request.get('/demand-api/admin/forms/deleted')
export const deleteCollection = (key) =>
  request.post(`/demand-api/admin/forms/${encodeURIComponent(key)}/delete`)
export const restoreCollection = (key) =>
  request.post(`/demand-api/admin/forms/${encodeURIComponent(key)}/restore`)
export const purgeCollection = (key) =>
  request.post(`/demand-api/admin/forms/${encodeURIComponent(key)}/purge`)
export const configureForm = (key, data) => request.post(`/demand-api/admin/forms/${key}`, data)
export const voidForm = (key, data) => request.post(`/demand-api/admin/forms/${key}/void`, data)
export const members = (key) => request.get(`/demand-api/admin/forms/${key}/members`)
export const saveMember = (key, id, data) => request.post(`/demand-api/admin/forms/${key}/members/${id}`, data)
export const removeMember = (key, id) => request.delete(`/demand-api/admin/forms/${key}/members/${id}`)
export const departments = () => request.get('/demand-api/admin/departments')
export const departmentRoster = () => request.get('/demand-api/admin/departments/members')
export const createDepartment = (data) => request.post('/demand-api/admin/departments', data)
export const updateDepartment = (deptKey, data) =>
  request.put(`/demand-api/admin/departments/${encodeURIComponent(deptKey)}`, data)
export const removeDepartment = (deptKey) =>
  request.delete(`/demand-api/admin/departments/${encodeURIComponent(deptKey)}`)
export const addOrgMember = (deptKey, userId) =>
  request.post(
    `/demand-api/admin/departments/${encodeURIComponent(deptKey)}/members/${encodeURIComponent(userId)}`
  )
export const removeOrgMember = (deptKey, userId) =>
  request.delete(
    `/demand-api/admin/departments/${encodeURIComponent(deptKey)}/members/${encodeURIComponent(userId)}`
  )
export const setUserDepartments = (userId, deptKeys) =>
  request.put(`/demand-api/admin/users/${encodeURIComponent(userId)}/departments`, { deptKeys })
export const departmentMembers = (key) => request.get(`/demand-api/admin/forms/${key}/department-members`)
export const saveDepartmentMember = (key, deptKey, data) =>
  request.post(`/demand-api/admin/forms/${key}/department-members/${encodeURIComponent(deptKey)}`, data)
export const removeDepartmentMember = (key, deptKey) =>
  request.delete(`/demand-api/admin/forms/${key}/department-members/${encodeURIComponent(deptKey)}`)
export const importDepartments = (data) => request.post('/demand-api/admin/departments/import', data)
export const users = (keyword = '') => request.get('/demand-api/admin/users', { params: { keyword } })
export const admins = () => request.get('/demand-api/admin/roles')
export const saveAdmin = (id, grant) => request.post(`/demand-api/admin/roles/${id}`, { grant })
export const permissionMatrix = () => request.get('/demand-api/admin/permissions')
export const savePermissions = (id, capabilities) =>
  request.post(`/demand-api/admin/permissions/${id}`, { capabilities })
export const startLogin = (returnPath) => request.get('/auth/oidc/start', { params: { returnPath } })
export const exchangeLogin = (ticket) => request.post('/auth/oidc/exchange', { ticket })
export const downloadAttachment = (id, data) =>
  request.post(`/demand-api/requests/${id}/attachment`, data, {
    responseType: 'blob',
    silent: true,
    skipAuthentication: !!data.queryCode
  })
export const notices = (params) => request.get('/demand-api/notices', { params })
export const readNotice = (id) => request.post(`/demand-api/notices/${id}/read`)
export const readAllNotices = () => request.post('/demand-api/notices/read-all')
export const requiredMembers = (key) =>
  request.get(`/demand-api/admin/forms/${encodeURIComponent(key)}/required-members`)
export const saveRequiredMembers = (key, data) =>
  request.post(`/demand-api/admin/forms/${encodeURIComponent(key)}/required-members`, data)
export const remindRequired = (key, data = {}) =>
  request.post(
    `/demand-api/admin/forms/${encodeURIComponent(key)}/required-members/remind`,
    data
  )
export const nextRound = (key, data) =>
  request.post(`/demand-api/admin/forms/${encodeURIComponent(key)}/round/next`, data)
export const columnConfig = (key) =>
  request.get(`/demand-api/admin/forms/${encodeURIComponent(key)}/column-config`)
export const saveColumnConfig = (key, columns, labels = {}) =>
  request.post(`/demand-api/admin/forms/${encodeURIComponent(key)}/column-config`, {
    columns,
    labels
  })
export const decideApproval = (id, data) =>
  request.post(`/demand-api/requests/${id}/approval`, data)

export const dingtalkStatus = () => request.get('/demand-api/admin/dingtalk/status')
export const dingtalkConfig = () => request.get('/demand-api/admin/dingtalk/config')
export const saveDingtalkConfig = (data) =>
  request.put('/demand-api/admin/dingtalk/config', data)
export const saveDingtalkSettings = (data) =>
  request.put('/demand-api/admin/dingtalk/settings', data)
export const testDingtalkConnection = () => request.post('/demand-api/admin/dingtalk/test-connection')
export const syncDingtalk = () => request.post('/demand-api/admin/dingtalk/sync')
export const dingtalkUsers = (params) => request.get('/demand-api/admin/dingtalk/users', { params })
export const bindDingtalkUser = (dingtalkUserId, data) =>
  request.post(`/demand-api/admin/dingtalk/users/${encodeURIComponent(dingtalkUserId)}/bind`, data)
export const unbindDingtalkUser = (dingtalkUserId) =>
  request.post(`/demand-api/admin/dingtalk/users/${encodeURIComponent(dingtalkUserId)}/unbind`)
export const confirmDingtalkUser = (dingtalkUserId) =>
  request.post(`/demand-api/admin/dingtalk/users/${encodeURIComponent(dingtalkUserId)}/confirm`)
export const setDingtalkCreator = (dingtalkUserId) =>
  request.post(`/demand-api/admin/dingtalk/users/${encodeURIComponent(dingtalkUserId)}/creator`)
export const confirmMatchedDingtalk = () =>
  request.post('/demand-api/admin/dingtalk/confirm-matched')
export const dingtalkLocalUsers = (keyword = '') =>
  request.get('/demand-api/admin/dingtalk/local-users', { params: { keyword } })
export const testDingtalk = () => request.post('/demand-api/admin/dingtalk/test')
export const dingtalkPushes = (params) =>
  request.get('/demand-api/admin/dingtalk/pushes', { params })
export const retryDingtalkPush = (id) =>
  request.post(`/demand-api/admin/dingtalk/pushes/${encodeURIComponent(id)}/retry`)
