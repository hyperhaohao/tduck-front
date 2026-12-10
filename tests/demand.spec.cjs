const { test, expect } = require('@playwright/test')
const path = require('path')
const notices = { enabled: true, admin: true, global: true, handler: true, manage: true, mineUnread: 2, pending: 5, publicationUnread: 3, noticeUnread: 2 }

for (const width of [1280, 320]) {
  test(`ICP footer is compact on entry and home and absent on content routes at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await login(page)
    await mockApi(page)
    for (const route of ['/login/entry', '/demand/home']) {
      await page.goto(route)
      const footer = page.getByRole('contentinfo', { name: 'ICP备案信息' })
      await expect(footer).toBeVisible()
      await expect(footer.getByRole('link', { name: '鲁ICP备2026076462号-1', exact: true })).toHaveAttribute('href', 'https://beian.miit.gov.cn/')
      await expect(footer.getByRole('link', { name: '工业和信息化部备案管理系统' })).toHaveAttribute('href', 'https://beian.miit.gov.cn/')
      const bounds = await footer.boundingBox()
      expect(bounds.x).toBeGreaterThanOrEqual(0)
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1)
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(801)
      expect(bounds.height).toBeLessThanOrEqual(32)
      expect(await footer.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    }
    await page.goto('/demand/home')
    if (width < 768) await page.getByRole('button', { name: '打开导航菜单' }).click()
    await page.getByRole('menuitem', { name: '消息中心' }).click()
    await expect(page).toHaveURL(/\/demand\/messages/)
    await expect(page.getByRole('contentinfo', { name: 'ICP备案信息' })).toHaveCount(0)
    await expect(page.locator('#app')).not.toHaveClass(/has-icp-footer/)
    await page.goBack()
    await expect(page.getByRole('contentinfo', { name: 'ICP备案信息' })).toBeVisible()
    for (const route of ['/demand/forms', '/s/A', '/404']) {
      await page.goto(route)
      await expect(page.getByRole('contentinfo', { name: 'ICP备案信息' })).toHaveCount(0)
    }
  })
}
function capabilityResponse(role, opts = {}) {
  const base = {
    ...notices,
    admin: false,
    documentAccess: false,
    formManage: false,
    org: false,
    userManage: false,
    permissionApi: true,
    viewAny: false,
    granted: []
  }
  const roles = {
    all: { admin: true, documentAccess: true, formManage: true, org: true, userManage: true, global: true, handler: true, manage: true },
    assigned: { admin: true, documentAccess: true, formManage: true, org: false, userManage: false, global: false, handler: true, manage: true },
    handlerOnly: { admin: true, documentAccess: true, formManage: false, org: false, userManage: false, global: false, handler: true, manage: false },
    manager: { admin: true, documentAccess: true, formManage: false, org: false, userManage: false, global: false, handler: true, manage: true },
    consoleOnly: { admin: true, documentAccess: true, formManage: false, org: false, userManage: false, global: false, handler: false, manage: false },
    orgOnly: { admin: true, documentAccess: true, formManage: false, org: true, userManage: false, global: false, handler: false, manage: false },
    userManageOnly: { admin: false, documentAccess: false, formManage: false, org: false, userManage: true, global: false, handler: false, manage: false },
    viewer: { admin: false, documentAccess: false, formManage: false, org: false, userManage: false, global: false, handler: false, manage: false, viewAny: true },
    ordinary: { admin: false, documentAccess: false, formManage: false, org: false, userManage: false, global: false, handler: false, manage: false }
  }
  const capabilities = { ...base, ...(roles[role] || roles.ordinary) }
  capabilities.approvalPending = opts.approver ? opts.approvalPending || 1 : 0
  capabilities.approver = !!opts.approver
  if (opts.permissionApi === false) {
    capabilities.permissionApi = false
    capabilities.documentAccess = !!capabilities.admin
    capabilities.formManage = capabilities.documentAccess
    capabilities.org = capabilities.documentAccess
    capabilities.userManage = false
  }
  capabilities.granted = capabilities.formManage
    ? ['form.manage']
    : capabilities.org
      ? ['org']
      : capabilities.userManage
        ? ['user.manage']
        : []
  return capabilities
}
const formSeed = [
  { formKey: 'A', name: '信息化需求征集', summary: '征集业务系统优化、报表改进与工作流程建议。', status: 2, published: true, visibility: 'LOGIN', allowAnonymous: true, revision: 0, demandCount: 2, collectOnly: false, canFill: true, canHandle: true, canManage: true },
  { formKey: 'B', name: '设备改善需求征集', summary: '提交设备维护、现场改善和安全优化需求。', status: 2, published: true, visibility: 'LOGIN', allowAnonymous: false, revision: 0, demandCount: 0, collectOnly: false, canFill: true, canHandle: true, canManage: true }
]
let forms = []
const deletedForms = [
  { formKey: 'D', name: '已删除收集单', demandCount: 2, dataCount: 2, deletedAt: '2026-11-16 10:00:00', deletedByName: '维护管理员' },
  { formKey: 'E', name: '空收集单', demandCount: 0, dataCount: 0, deletedAt: '2026-11-16 10:10:00', deletedByName: '维护管理员' }
]
const departmentSeed = [
  { deptKey: 'D1', name: '技术部', parentKey: null, path: '/D1', sortNo: 1, memberCount: 3 },
  { deptKey: 'D2', name: '研发组', parentKey: 'D1', path: '/D1/D2', sortNo: 2, memberCount: 2 }
]
const departmentRosterSeed = [
  { userId: '30', name: '测试经办人', deptKey: 'D2' },
  { userId: '31', name: '新增成员', deptKey: 'D1' },
  { userId: '32', name: '未分配成员', deptKey: null }
]
const publicationSeed = [
  { id: 'pub-1', mode: 'FULL', demandId: 'demand-1', title: '设备维护记录查询优化', summary: '', decision: 'ACCEPTED', progress: 'IN_PROGRESS', version: 1, unread: true, archived: false, formKey: 'A', requestNo: 'REQ-20261113-TEST001', submitterName: '测试员工', handlerName: '测试经办人', createTime: '2026-11-13 09:00:00', formName: '信息化需求征集', updateTime: '2026-11-13 10:00:00' },
  { id: 'pub-2', mode: 'BRIEF', demandId: 'demand-2', title: '车间照明分区控制', summary: '已采纳车间照明改善建议，等待排期。', decision: 'DEFERRED', progress: 'NONE', version: 1, unread: false, archived: false, formKey: 'B', requestNo: 'REQ-20261113-TEST002', submitterName: '匿名', handlerName: '测试经办人', createTime: '2026-11-12 09:00:00', formName: '设备改善需求征集', updateTime: '2026-11-12 10:00:00' },
  { id: 'pub-3', mode: 'FULL', demandId: 'demand-1', title: '已归档的历史公示', summary: '', decision: 'ACCEPTED', progress: 'COMPLETED', version: 2, unread: false, archived: true, formKey: 'A', requestNo: 'REQ-20261113-TEST003', submitterName: '测试员工', handlerName: '测试经办人', createTime: '2026-11-11 09:00:00', formName: '信息化需求征集', updateTime: '2026-11-11 10:00:00' }
]
let publicationRows = []
const noticeSeed = [
  { id: 'notice-1', kind: 'PUBLICATION', formKey: 'A', demandId: 'demand-1', publicationId: 'pub-1', title: '新公示：设备维护记录查询优化', content: '已采纳设备维护历史查询建议，当前正在实施。', unread: true, createTime: '2026-11-13 10:00:00' },
  { id: 'notice-2', kind: 'REPLY', formKey: 'A', demandId: 'demand-1', publicationId: null, title: '您的需求有新回复', content: '已完成初步评估，目前正在实施。', unread: true, createTime: '2026-11-13 11:00:00' },
  { id: 'notice-3', kind: 'ASSIGN', formKey: 'A', demandId: 'demand-1', publicationId: null, title: '有新的需求分派给您', content: '优化设备维护记录查询', unread: false, createTime: '2026-11-12 09:00:00' }
]
let noticeRows = []
const dingtalkStatusSeed = {
  masterEnabled: true,
  requestedEnabled: true,
  enabled: true,
  configured: true,
  todoEnabled: true,
  creatorConfigured: true,
  linkBase: 'http://example.test',
  events: {
    APPROVAL: { work: true, todo: true },
    APPROVAL_RESULT: { work: true, todo: false },
    REQUIRED: { work: true, todo: true },
    REPLY: { work: true, todo: false },
    RESULT: { work: true, todo: false },
    ASSIGN: { work: false, todo: false },
    FOLLOWUP: { work: false, todo: false },
    NEW_DEMAND: { work: false, todo: false },
    PUBLICATION: { work: false, todo: false }
  },
  quiet: { start: '20:00', end: '08:00', bypassApproval: true },
  mapping: { total: 2, confirmed: 1, PENDING_CONFIRM: 1, UNMATCHED: 0, CONFLICT: 0 },
  pushes: { PENDING: 1, SENT: 1, total: 2 }
}
const dingtalkUsersSeed = {
  rows: [
    { dingtalkUserId: 'ding-1', unionId: 'union-1', name: '钉钉甲', deptNames: '技术部', emailMasked: 'ab***@example.com', localName: '测试经办人', status: 'CONFIRMED', creator: false },
    { dingtalkUserId: 'ding-2', unionId: 'union-2', name: '钉钉乙', deptNames: '研发组', emailMasked: 'cd***@example.com', localName: null, status: 'PENDING_CONFIRM', creator: false }
  ],
  total: 2,
  counts: { total: 2, confirmed: 1, PENDING_CONFIRM: 1, UNMATCHED: 0, CONFLICT: 0 }
}
const dingtalkConfigSeed = {
  enabled: true,
  appKey: 'ding-test-key',
  secretConfigured: true,
  agentId: 123456,
  linkBase: 'http://example.test',
  todoEnabled: true,
  creatorUserId: '30',
  creatorUnionId: 'union-1'
}
const dingtalkPushesSeed = {
  rows: [
    { id: 'push-1', channel: 'TODO', action: 'CREATE', kind: 'APPROVAL', title: '【瑞玛问卷】待审批', status: 'SENT', attempts: 1, lastError: null },
    { id: 'push-2', channel: 'WORK', action: 'CREATE', kind: 'APPROVAL', title: '【瑞玛问卷】待审批', status: 'FAILED', attempts: 1, lastError: 'timeout' }
  ],
  total: 2,
  counts: { PENDING: 1, SENT: 1, FAILED: 1 }
}
const dingtalkLocalSeed = {
  rows: [{ userId: '30', name: '测试经办人', emailMasked: 'ab***@example.com', bound: false }]
}
let dingtalkStatus = null
let dingtalkConfig = null
let dingtalkUsers = null
let dingtalkPushes = null
let requiredSettings = null
let departments = []
let departmentRoster = []
let departmentGrants = []
let memberGrants = []
let permissionUsers = []
const row = { id: 'demand-1', title: '优化设备维护记录查询', requestNo: 'REQ-20261113-TEST001', formKey: 'A', formName: '信息化需求征集', submitterName: '测试员工', handlerId: '30', handlerName: '测试经办人', decision: 'ACCEPTED', progress: 'IN_PROGRESS', unread: true, revision: 1, publicVersion: 3, createTime: '2026-11-13 09:00:00', replyTime: '2026-11-13 10:00:00', publicationPublished: false, publicationSkipped: false, publicationVersion: 0, canHandle: true, canManage: true, followupPending: false, collectOnly: false }
const rowA2 = { ...row, id: 'demand-3', title: '新增报表导出字段', requestNo: 'REQ-20261113-TEST003', revision: 5, unread: false, formName: '信息化需求征集与设备改善需求联合征集（超长名称用于验证省略）' }
const rowB = { ...row, id: 'demand-2', title: '车间照明改善', requestNo: 'REQ-20261113-TEST002', formKey: 'B', formName: '设备改善需求征集', unread: false }
let detail
let calls = []
let options = {}
function makeDetail(opts = {}) {
  const staff = opts.canViewTable !== false
  const collectOnly = !!opts.collectOnly
  const approvalStatus = opts.approvalStatus || 'NONE'
  const approvalMode = opts.approvalMode || (approvalStatus === 'PENDING' ? 'DIRECT' : 'NONE')
  const approvalStep = opts.approvalStep || (approvalStatus === 'PENDING' ? 1 : 0)
  const defaultSteps = approvalStatus === 'PENDING'
    ? [{
        stepNo: 1,
        deptName: opts.approvalDeptName || '技术部',
        status: 'PENDING',
        comment: '',
        actedByName: null,
        actedAt: null,
        approvers: [{ userId: '20', name: opts.approvalLeaderName || '人员20' }]
      }]
    : []
  return { ...row, collectOnly, decision: opts.pendingDecision ? 'PENDING' : row.decision, department: opts.department || ['瑞玛电气 / 技术中心'], canViewTable: staff, canHandle: !collectOnly && staff && opts.canHandle !== false, canAssign: !collectOnly && staff && opts.canAssign !== false, canPublish: !collectOnly && staff && opts.canPublish !== false, canManage: staff && opts.canManage !== false, canFollowUp: !collectOnly && !!opts.canFollowUp, followupPending: !collectOnly && !!opts.followupPending, publicationSkipped: false, approvalStatus, approvalMode, approvalStep, approvalSteps: opts.approvalSteps || defaultSteps, approvalLeaderName: opts.approvalLeaderName || null, approvalComment: opts.approvalComment || '', canApprove: !!opts.canApprove, originalData: opts.originalData || { title: row.title, description: '希望能按设备编号查询维护历史，减少重复查找。' }, formFields: opts.formFields || [{ value: 'title', label: '需求标题' }, { value: 'description', label: '需求说明' }], reason: '采纳，已安排实施。', completion: '', messages: opts.noReply ? [] : [{ id: 'reply-1', kind: 'REPLY', authorName: '测试经办人', content: '已完成初步评估，目前正在实施。', createTime: '2026-11-13 10:00:00' }], publication: opts.publication || null }
}
async function mockApi(page, role = 'all', opts = {}) {
  detail = makeDetail(opts)
  options = opts
  forms = formSeed.map(item => ({
    ...item,
    collectOnly: !!opts.collectOnly,
    requiredOfMe: !!opts.required && item.formKey === 'A',
    requiredSubmitted: !!opts.required && !!opts.requiredSubmitted && item.formKey === 'A',
    roundMode: opts.required && item.formKey === 'A' ? 'SINGLE' : 'NONE',
    endTime: opts.required && item.formKey === 'A' ? '2026-12-31 18:00:00' : null,
    roundEndTime: opts.required && item.formKey === 'A' ? '2026-12-31 18:00:00' : null,
    roundDeadline: opts.required && item.formKey === 'A' ? '2026-12-31 18:00:00' : null,
    reminderMode: 'DEFAULT',
    requireMembers: false
  }))
  noticeRows = noticeSeed.map(item => ({ ...item }))
  dingtalkStatus = JSON.parse(JSON.stringify(dingtalkStatusSeed))
  dingtalkConfig = JSON.parse(JSON.stringify(dingtalkConfigSeed))
  dingtalkUsers = JSON.parse(JSON.stringify(dingtalkUsersSeed))
  dingtalkPushes = JSON.parse(JSON.stringify(dingtalkPushesSeed))
  requiredSettings = {
    roundMode: opts.required ? 'SINGLE' : 'NONE',
    roundPeriod: 'MONTH',
    roundNo: opts.required ? 1 : 0,
    roundStartTime: '2026-11-01 00:00:00',
    roundEndTime: opts.required ? '2026-12-31 18:00:00' : null,
    reminderMode: 'DEFAULT',
    requireMembers: false,
    subjects: opts.required ? [{ type: 'USER', id: '30', name: '测试经办人' }] : [],
    members: opts.required
      ? [{ userId: '30', name: '测试经办人', departments: '技术部 / 研发组', sources: ['USER'], submitted: !!opts.requiredSubmitted }]
      : [],
    stats: {
      total: opts.required ? 1 : 0,
      submitted: opts.required && opts.requiredSubmitted ? 1 : 0,
      pending: opts.required && !opts.requiredSubmitted ? 1 : 0,
      anonymous: 0,
      roundStarted: !!opts.required
    }
  }
  calls = []
  departmentGrants = [{ deptKey: 'D1', name: '技术部', memberCount: 3, canFill: false, canHandle: false, canManage: !opts.noDeptManager, viewScope: 'NONE', viewLeaderOnly: true }]
  memberGrants = [{ userId: '30', name: '测试经办人', canFill: !opts.noMemberFill, canHandle: true, canManage: true, viewScope: 'NONE' }]
  permissionUsers = (opts.permissionUsers || []).map((user) => ({ ...user, capabilities: [...(user.capabilities || [])] }))
  departments = departmentSeed.map(item => ({ ...item }))
  departmentRoster = departmentRosterSeed.map(item => ({ ...item }))
  const canManagePublications = role === 'all' || role === 'manager' || role === 'assigned'
  publicationRows = publicationSeed.map(item => ({ ...item, canManage: canManagePublications && item.formKey === 'A' }))
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.hostname !== '127.0.0.1') return route.abort()
    if (!['xhr', 'fetch'].includes(route.request().resourceType())) return route.continue()
    const api = url.pathname.replace(/^\/tduck-api/, '')
    if (api.startsWith('/form/file/upload/')) {
      calls.push({ type: 'entryUpload' })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, msg: null, data: '/u/synthetic/entry.pdf' }) })
    }
    if (!url.pathname.includes('tduck-api') && !api.startsWith('/demand-api/') && !api.startsWith('/auth/') && !api.startsWith('/user/') && !api.startsWith('/mange/')) return route.continue()
    if (api === '/demand-api/export/requests' || api === '/demand-api/export/publications') {
      if (options.exportError) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 400, msg: '导出数据超过上限' }) })
      return route.fulfill({ status: 200, headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': "attachment; filename*=UTF-8''synthetic.xlsx" }, body: Buffer.from('synthetic-xlsx') })
    }
    if (api === '/demand-api/admin/departments' && route.request().method() === 'POST') {
      const body = route.request().postDataJSON()
      const leaderIds = Array.isArray(body.leaderIds) ? body.leaderIds.map(String) : body.leaderId ? [String(body.leaderId)] : []
      const leaders = leaderIds.map((userId) => ({ userId, name: departmentRoster.find((item) => String(item.userId) === userId)?.name || '成员' + userId }))
      const department = { deptKey: 'D' + (departments.length + 1), name: body.name, parentKey: body.parentKey || null, path: '/' + body.name, sortNo: body.sortNo || 0, memberCount: 0, leaderIds, leaderNames: leaders.map((leader) => leader.name), leaders, leaderId: leaderIds[0] || null, leaderName: leaders[0]?.name || null }
      departments.push(department)
      calls.push({ type: 'createDepartment', body })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: department, msg: null }) })
    }
    if (/^\/demand-api\/admin\/departments\/[^/]+$/.test(api) && ['PUT', 'DELETE'].includes(route.request().method())) {
      const deptKey = decodeURIComponent(api.split('/').pop())
      if (route.request().method() === 'PUT') {
        const body = route.request().postDataJSON()
        calls.push({ type: 'updateDepartment', deptKey, body })
        const department = departments.find((item) => item.deptKey === deptKey)
        if (department) {
          Object.assign(department, body)
          const leaderIds = Array.isArray(body.leaderIds)
            ? body.leaderIds.map(String)
            : body.leaderId ? [String(body.leaderId)] : []
          const leaders = leaderIds.map((userId) => ({
            userId,
            name: departmentRoster.find((item) => String(item.userId) === userId)?.name || '成员' + userId
          }))
          department.leaderIds = leaderIds
          department.leaderNames = leaders.map((leader) => leader.name)
          department.leaders = leaders
          department.leaderId = leaderIds[0] || null
          department.leaderName = leaders[0]?.name || null
        }
      } else {
        calls.push({ type: 'removeDepartment', deptKey })
        departments = departments.filter((item) => item.deptKey !== deptKey)
        departmentRoster = departmentRoster.filter((item) => item.deptKey !== deptKey)
      }
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/^\/demand-api\/admin\/departments\/[^/]+\/members\/[^/]+$/.test(api)) {
      const parts = api.split('/'); const deptKey = decodeURIComponent(parts[4]); const userId = decodeURIComponent(parts[6])
      if (route.request().method() === 'POST') {
        calls.push({ type: 'addOrgMember', deptKey, userId })
        if (!departmentRoster.some((item) => String(item.userId) === userId && item.deptKey === deptKey)) {
          const known = departmentRoster.find((item) => String(item.userId) === userId)
          departmentRoster.push({ userId, name: known ? known.name : userId === '30' ? '测试经办人' : userId === '31' ? '新增成员' : '成员' + userId, deptKey })
        }
      } else {
        calls.push({ type: 'removeOrgMember', deptKey, userId })
        departmentRoster = departmentRoster.filter((item) => !(String(item.userId) === userId && item.deptKey === deptKey))
      }
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/^\/demand-api\/admin\/users\/[^/]+\/departments$/.test(api) && route.request().method() === 'PUT') {
      const userId = decodeURIComponent(api.split('/')[4]); const body = route.request().postDataJSON()
      calls.push({ type: 'setUserDepartments', userId, deptKeys: body.deptKeys || [] })
      const known = departmentRoster.find((item) => String(item.userId) === userId)
      departmentRoster = departmentRoster.filter((item) => String(item.userId) !== userId)
      ;(body.deptKeys || []).forEach((deptKey) => departmentRoster.push({ userId, name: known ? known.name : '成员' + userId, deptKey }))
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/^\/demand-api\/admin\/forms\/[^/]+\/dept-field$/.test(api) && route.request().method() === 'POST') {
      calls.push({ type: 'ensureDeptField', key: api.split('/')[4] })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/\/demand-api\/requests\/[^/]+\/approval$/.test(api) && route.request().method() === 'POST') {
      const id = api.split('/')[3]
      const body = route.request().postDataJSON() || {}
      calls.push({ type: 'decideApproval', id, body })
      const steps = detail.approvalSteps || []
      const current = steps.find((step) => Number(step.stepNo) === Number(detail.approvalStep) && step.status === 'PENDING')
      if (body.decision === 'APPROVE') {
        if (current) {
          current.status = 'APPROVED'
          current.comment = body.comment || ''
          current.actedByName = detail.approvalLeaderName || '人员20'
          current.actedAt = '2026-11-13 14:00:00'
        }
        const next = steps.find((step) => Number(step.stepNo) > Number(detail.approvalStep) && step.status === 'WAITING')
        if (next) {
          next.status = 'PENDING'
          detail.approvalStatus = 'PENDING'
          detail.approvalStep = next.stepNo
          detail.canApprove = true
          detail.approvalLeaderName = (next.approvers || []).map((approver) => approver.name).join('、')
        } else {
          detail.approvalStatus = 'APPROVED'
          detail.canApprove = false
        }
      } else {
        if (current) {
          current.status = 'REJECTED'
          current.comment = body.comment || ''
          current.actedByName = detail.approvalLeaderName || '人员20'
          current.actedAt = '2026-11-13 14:00:00'
        }
        steps.filter((step) => step.status === 'WAITING').forEach((step) => { step.status = 'SKIPPED' })
        detail.approvalStatus = 'REJECTED'
        detail.canApprove = false
      }
      detail.approvalComment = body.comment || ''
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/\/demand-api\/requests\/[^/]+\/assign$/.test(api)) {
      const id = api.split('/')[3]
      calls.push({ type: 'assign', id, body: route.request().postDataJSON() })
      if (options.failAssignId === id) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 409, msg: '需求已更新，请刷新后重试' }) })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/\/demand-api\/requests\/[^/]+\/outcome$/.test(api)) {
      calls.push({ type: 'outcome', id: api.split('/')[3], body: route.request().postDataJSON() })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/\/demand-api\/requests\/[^/]+\/followup$/.test(api)) {
      const id = api.split('/')[3]
      const body = route.request().postDataJSON()
      calls.push({ type: 'followUp', id, body })
      detail.messages.push({ id: 'followup-1', kind: 'FOLLOWUP', authorName: '测试员工', content: body.content, createTime: '2026-11-13 12:00:00' })
      detail.followupPending = true
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/\/demand-api\/requests\/[^/]+\/publication\/brief$/.test(api)) {
      calls.push({ type: 'publicationBrief', id: api.split('/')[3] })
      const payload = JSON.stringify({ title: 'AI 简要标题', summary: 'AI 摘要', content: 'AI 生成的简要正文' })
      return route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
        body: `data: ${JSON.stringify({ type: 'meta', thinking: true })}\n\ndata: ${JSON.stringify({ type: 'content', delta: payload })}\n\ndata: ${JSON.stringify({ type: 'done' })}\n\n`
      })
    }
    if (/\/demand-api\/requests\/[^/]+\/publication\/auto$/.test(api)) {
      calls.push({ type: 'autoPublish', id: api.split('/')[3], body: route.request().postDataJSON() })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { published: true, unchanged: false }, msg: null }) })
    }
    if (/\/demand-api\/requests\/[^/]+\/publication\/skip$/.test(api)) {
      calls.push({ type: 'skip', id: api.split('/')[3], body: route.request().postDataJSON() })
      detail.publicationSkipped = true
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { changed: true, skipped: true }, msg: null }) })
    }
    if (/\/demand-api\/admin\/forms\/[^/]+\/void$/.test(api)) {
      calls.push({ type: 'void', key: api.split('/')[4], body: route.request().postDataJSON() })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/\/demand-api\/admin\/forms\/[^/]+\/delete$/.test(api)) {
      calls.push({ type: 'deleteForm', key: api.split('/')[4] })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { demandCount: 2, dataCount: 2 }, msg: null }) })
    }
    if (/\/demand-api\/admin\/forms\/[^/]+\/restore$/.test(api)) {
      calls.push({ type: 'restore', key: api.split('/')[4] })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/\/demand-api\/admin\/forms\/[^/]+\/purge$/.test(api)) {
      calls.push({ type: 'purge', key: api.split('/')[4] })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { purged: true }, msg: null }) })
    }
    if (/\/demand-api\/admin\/forms\/[^/]+\/members\/[^/]+$/.test(api)) {
      const key = api.split('/')[4]
      const memberId = decodeURIComponent(api.split('/').pop())
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON()
        calls.push({ type: 'member', key, memberId, body })
        const index = memberGrants.findIndex((m) => String(m.userId) === memberId)
        const next = { userId: memberId, name: (memberGrants[index] || {}).name || memberId, ...body }
        if (index >= 0) memberGrants[index] = next
        else memberGrants.push(next)
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
      }
      if (route.request().method() === 'DELETE') {
        if (options.failRemoveMember)
          return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 409, msg: '每个收集单至少保留一名有效单据管理员' }) })
        calls.push({ type: 'removeMember', key, memberId })
        memberGrants = memberGrants.filter((m) => String(m.userId) !== memberId)
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
      }
    }
    if (/\/demand-api\/admin\/forms\/[^/]+\/department-members\/[^/]+$/.test(api)) {
      const key = api.split('/')[4]
      const deptKey = decodeURIComponent(api.split('/').pop())
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON()
        calls.push({ type: 'departmentMember', key, deptKey, body })
        const meta = departments.find((d) => d.deptKey === deptKey) || { name: deptKey, memberCount: 0 }
        const row = {
          deptKey,
          name: meta.name,
          memberCount: meta.memberCount,
          canFill: !!body.canFill,
          canHandle: !!body.canHandle,
          canManage: !!body.canManage
        }
        const index = departmentGrants.findIndex((d) => d.deptKey === deptKey)
        if (index >= 0) departmentGrants[index] = row
        else departmentGrants.push(row)
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
      }
      if (route.request().method() === 'DELETE') {
        calls.push({ type: 'removeDepartmentMember', key, deptKey })
        departmentGrants = departmentGrants.filter((d) => d.deptKey !== deptKey)
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
      }
    }
    if (api === '/demand-api/admin/departments/import') {
      calls.push({ type: 'importDepartments', body: route.request().postDataJSON() })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { departments: 2, memberships: 1, replaced: true }, msg: null }) })
    }
    if (api === '/demand-api/admin/forms/sort' && route.request().method() === 'POST') {
      const body = route.request().postDataJSON() || {}
      calls.push({ type: 'sortForms', formKeys: body.formKeys })
      const byKey = new Map(forms.map((form) => [form.formKey, form]))
      const ordered = (body.formKeys || []).map((key) => byKey.get(key)).filter(Boolean)
      const rest = forms.filter((form) => !(body.formKeys || []).includes(form.formKey))
      forms = [...ordered, ...rest]
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/^\/demand-api\/requests\/[^/]+\/delete$/.test(api) && route.request().method() === 'POST') {
      const id = api.split('/')[3]
      calls.push({ type: 'deleteDemand', id, body: route.request().postDataJSON() })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/^\/demand-api\/requests\/[^/]+\/attachment$/.test(api) && route.request().method() === 'POST') {
      const body = route.request().postDataJSON() || {}
      calls.push({ type: 'downloadAttachment', url: body.url })
      return route.fulfill({
        status: 200,
        headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="attachment.png"' },
        body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
      })
    }
    if (/^\/demand-api\/admin\/forms\/[^/]+$/.test(api) && route.request().method() === 'POST') {
      const key = decodeURIComponent(api.split('/')[4])
      const body = route.request().postDataJSON() || {}
      calls.push({ type: 'configure', key, body })
      const form = forms.find((item) => item.formKey === key)
      if (form) Object.assign(form, body)
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/^\/demand-api\/admin\/forms\/[^/]+\/required-members$/.test(api) && route.request().method() === 'POST') {
      const key = decodeURIComponent(api.split('/')[4])
      const body = route.request().postDataJSON() || {}
      calls.push({ type: 'saveRequiredMembers', key, body })
      requiredSettings.subjects = (body.subjects || []).map((subject) => {
        if (subject.type === 'DEPT') {
          const dept = departments.find((item) => item.deptKey === subject.id)
          return { type: 'DEPT', id: subject.id, name: dept ? dept.name : subject.id }
        }
        const member = departmentRoster.find((item) => String(item.userId) === String(subject.id))
        return { type: 'USER', id: String(subject.id), name: member ? member.name : '成员' + subject.id }
      })
      requiredSettings.requireMembers = !!body.requireMembers
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/^\/demand-api\/notices\/[^/]+\/read$/.test(api) && route.request().method() === 'POST') {
      const id = decodeURIComponent(api.split('/')[3])
      const notice = noticeRows.find((item) => item.id === id)
      if (notice) notice.unread = false
      calls.push({ type: 'readNotice', id })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (api === '/demand-api/notices/read-all' && route.request().method() === 'POST') {
      noticeRows.forEach((item) => { item.unread = false })
      calls.push({ type: 'readAllNotices' })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (api === '/demand-api/admin/dingtalk/config' && route.request().method() === 'PUT') {
      const body = route.request().postDataJSON() || {}
      calls.push({ type: 'saveDingtalkConfig', body })
      Object.assign(dingtalkConfig, body)
      if (body.appSecret) dingtalkConfig.secretConfigured = true
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: dingtalkConfig, msg: null }) })
    }
    if (api === '/demand-api/admin/dingtalk/settings' && route.request().method() === 'PUT') {
      const body = route.request().postDataJSON() || {}
      calls.push({ type: 'saveDingtalk', body })
      dingtalkStatus.requestedEnabled = !!body.enabled
      dingtalkStatus.enabled = !!body.enabled
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: dingtalkStatus, msg: null }) })
    }
    if (api === '/demand-api/admin/dingtalk/sync' && route.request().method() === 'POST') {
      calls.push({ type: 'syncDingtalk' })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { users: 2, departments: 2, matched: 1, pendingConfirm: 1, unmatched: 0, conflict: 0, invalid: 0, durationMs: 12 }, msg: null }) })
    }
    if (api === '/demand-api/admin/dingtalk/test-connection' && route.request().method() === 'POST') {
      calls.push({ type: 'testDingtalkConnection' })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { workToken: true, todoToken: true, latencyMs: 12 }, msg: null }) })
    }
    if (api === '/demand-api/admin/dingtalk/test' && route.request().method() === 'POST') {
      calls.push({ type: 'testDingtalk' })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { taskId: 'work-task', todoTaskId: 'todo-task' }, msg: null }) })
    }
    if (api === '/demand-api/admin/dingtalk/confirm-matched' && route.request().method() === 'POST') {
      calls.push({ type: 'confirmMatchedDingtalk' })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: 1, msg: null }) })
    }
    if (/^\/demand-api\/admin\/dingtalk\/users\/[^/]+\/(confirm|bind|unbind|creator)$/.test(api) && route.request().method() === 'POST') {
      const parts = api.split('/'); calls.push({ type: 'dingtalkUserAction', action: parts[6], id: decodeURIComponent(parts[5]) })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: true, msg: null }) })
    }
    if (/^\/demand-api\/admin\/dingtalk\/pushes\/[^/]+\/retry$/.test(api) && route.request().method() === 'POST') {
      calls.push({ type: 'retryDingtalkPush', id: api.split('/')[5] })
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: true, msg: null }) })
    }
    let data = null
    if (api === '/demand-api/capabilities') data = capabilityResponse(role, opts)
    else if (api === '/mange/user/page') data = { records: [], total: 0, current: 1, size: 10 }
    else if (api === '/demand-api/forms') data = forms
    else if (api === '/demand-api/notices') {
      const kind = url.searchParams.get('kind') || ''
      const unreadOnly = url.searchParams.get('unreadOnly') === 'true'
      let rows = noticeRows.slice()
      if (kind) rows = rows.filter((item) => item.kind === kind)
      if (unreadOnly) rows = rows.filter((item) => item.unread)
      calls.push({ type: 'listNotices', kind, unreadOnly })
      data = { rows, total: rows.length, page: 1, size: 20, unread: noticeRows.filter((item) => item.unread).length }
    }
    else if (/^\/demand-api\/admin\/forms\/[^/]+\/required-members$/.test(api)) data = requiredSettings
    else if (api === '/demand-api/admin/forms') {
      let visible = forms
      if (role === 'assigned' || role === 'manager') visible = forms.filter((f) => f.formKey === 'A')
      if (role === 'consoleOnly' || role === 'orgOnly' || role === 'userManageOnly') visible = []
      data = visible.map((f) => ({ ...f, voided: options.voidedKey === f.formKey }))
    }
    else if (api === '/demand-api/admin/dingtalk/status') data = dingtalkStatus
    else if (api === '/demand-api/admin/dingtalk/config') data = dingtalkConfig
    else if (api === '/demand-api/admin/dingtalk/users') data = dingtalkUsers
    else if (api === '/demand-api/admin/dingtalk/pushes') data = dingtalkPushes
    else if (api === '/demand-api/admin/dingtalk/local-users') data = dingtalkLocalSeed
    else if (api === '/demand-api/admin/forms/deleted') data = deletedForms
    else if (/^\/demand-api\/forms\/[^/]+\/handlers$/.test(api)) data = [{ userId: '30', name: '测试经办人' }]
    else if (/^\/demand-api\/admin\/forms\/[^/]+\/column-config$/.test(api)) {
      if (route.request().method() === 'POST') {
        calls.push({ type: 'saveColumnConfig', body: route.request().postDataJSON() })
        data = null
      } else {
        data = {
          columnConfig: options.adminColumnConfig || [
            { key: 'title', label: '需求', type: 'SYSTEM' },
            { key: 'submitterName', label: '填报者', type: 'SYSTEM' },
            { key: 'decision', label: '采纳结果', type: 'SYSTEM' },
            { key: 'progress', label: '实施进度', type: 'SYSTEM' },
            { key: 'createTime', label: '提报时间', type: 'SYSTEM' },
            { key: 'replyTime', label: '回复时间', type: 'SYSTEM' }
          ],
          fieldOptions: [{ value: 'score', label: '评分', type: 'INPUT' }]
        }
      }
    }
    else if (/^\/demand-api\/forms\/[^/]+\/entry\/template$/.test(api)) {
      calls.push({ type: 'entryTemplate' })
      return route.fulfill({ status: 200, headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': "attachment; filename*=UTF-8''entry.xlsx" }, body: Buffer.from('synthetic-xlsx') })
    }
    else if (/^\/demand-api\/forms\/[^/]+\/entry\/schema$/.test(api)) {
      calls.push({ type: 'entrySchema' })
      data = {
        formKey: 'A',
        formName: '信息化需求征集',
        fields: [
          { key: 'f1', label: '需求标题', type: 'INPUT', required: true, supported: true, batchSupported: true, multiple: false, options: [], placeholder: '' },
          { key: 'f2', label: '需求说明', type: 'TEXTAREA', required: true, supported: true, batchSupported: true, multiple: false, options: [], placeholder: '' },
          { key: 'f3', label: '需求类别', type: 'RADIO', required: false, supported: true, batchSupported: true, multiple: false, options: [{ label: '设备', value: '1' }, { label: '安全', value: '2' }], placeholder: '' },
          { key: 'f4', label: '附件', type: 'UPLOAD', required: false, supported: true, batchSupported: false, multiple: false, options: [], placeholder: '', accept: '', limit: 2, fileSize: 10, sizeUnit: 'MB', buttonText: '点击上传' },
          { key: 'f5', label: '多选类别', type: 'CHECKBOX', required: false, supported: true, batchSupported: true, multiple: true, options: [{ label: '设备', value: '1' }, { label: '安全', value: '2' }], placeholder: '' },
          { key: 'f6', label: '图片选择', type: 'IMAGE_SELECT', required: false, supported: true, batchSupported: true, multiple: true, options: [{ label: '现场一', value: 'p1' }, { label: '现场二', value: 'p2' }], placeholder: '' }
        ]
      }
    }
    else if (/^\/demand-api\/forms\/[^/]+\/entry\/users$/.test(api)) {
      calls.push({ type: 'entryUsers', keyword: url.searchParams.get('keyword') || '' })
      data = [{ id: '30', name: '测试经办人' }, { id: '31', name: '新增成员' }]
    }
    else if (/^\/demand-api\/forms\/[^/]+\/entry\/preview$/.test(api)) {
      const body = route.request().postDataJSON() || {}
      calls.push({ type: 'previewEntries', body })
      data = {
        rows: (body.rows || []).map((row, index) => {
          const values = row.values || {}
          const errors = []
          const missing = []
          if (!values.f1) { errors.push('请填写：需求标题'); missing.push('需求标题') }
          if (!values.f2) { errors.push('请填写：需求说明'); missing.push('需求说明') }
          if (values.f3 && !['设备', '安全', '1', '2'].includes(values.f3)) errors.push('“需求类别”的选项不存在：' + values.f3)
          if (row.submitter === '不存在') errors.push('填报人不存在：不存在')
          const submitterName = !row.submitter ? '测试员工' : row.submitter === '不存在' ? '' : row.submitter
          return {
            index: index + 1,
            submitterId: row.submitter === '不存在' ? null : row.submitter ? '30' : null,
            submitterName,
            title: values.f1 || '需求反馈',
            display: [{ label: '需求标题', text: values.f1 || '' }, { label: '需求说明', text: values.f2 || '' }].filter((item) => item.text),
            errors,
            warnings: [],
            missing,
            valid: !errors.length
          }
        })
      }
    }
    else if (/^\/demand-api\/forms\/[^/]+\/entry$/.test(api) && route.request().method() === 'POST') {
      const body = route.request().postDataJSON() || {}
      calls.push({ type: 'createEntry', body })
      data = { id: 'demand-entry-' + calls.length, requestNo: 'REQ-20261205-ENTRY', title: (body.values && body.values.f1) || '需求反馈', submitterId: body.submitterId || null, submitterName: body.submitterId ? '测试经办人' : '测试员工' }
    }
    else if (/^\/demand-api\/forms\//.test(api)) data = { managed: true, allowAnonymous: api.endsWith('/A'), ...(options.formColumnConfig ? { columnConfig: options.formColumnConfig } : {}) }
    else if (api === '/demand-api/requests') {
      const formKey = url.searchParams.get('formKey')
      const scope = url.searchParams.get('scope')
      const collectOnly = !!options.collectOnly
      calls.push({ type: 'listRequests', formKey, scope })
      if (scope === 'approval') {
        data = { rows: [{ ...row, approvalStatus: 'PENDING', decision: 'PENDING', progress: 'NONE', handlerName: '', collectOnly: false }], total: 1 }
      } else {
        const listApprovalStatus = options.listApprovalStatus
        const aRows = [{ ...row, approvalStatus: listApprovalStatus, collectOnly, publicationPublished: !!options.publishedFirst, followupPending: !!options.followupPending }, { ...rowA2, approvalStatus: listApprovalStatus, collectOnly, decision: options.pendingSecond ? 'PENDING' : rowA2.decision }]
        const rows = role === 'assigned'
          ? formKey === 'B' ? [] : aRows
          : formKey === 'A' ? aRows : formKey === 'B' ? [{ ...rowB, collectOnly }] : [...aRows, { ...rowB, collectOnly }]
        data = { rows, total: rows.length }
      }
    }
    else if (api === '/demand-api/requests/summary') {
      const scope = url.searchParams.get('scope')
      const canManage = role === 'all' || role === 'manager' || role === 'assigned'
      const collectOnly = !!options.collectOnly
      const all = [{ formKey: 'A', formName: '信息化需求征集', total: 2, unread: 1, pending: 1, lastUpdate: '2026-11-13 09:00:00', canManage, collectOnly }, { formKey: 'B', formName: '设备改善需求征集', total: 1, unread: 0, pending: 1, lastUpdate: '2026-11-12 09:00:00', canManage, collectOnly }]
      const pending = { ...all[0], unread: options.collectOnly ? 1 : 0, pending: 2, collectOnly }
      const handled = { ...all[0], total: 2, unread: 0, pending: 1, canManage, collectOnly }
      data = scope === 'approval'
        ? [{ ...all[0], total: 1, unread: 0, pending: 1, collectOnly: false, approvalStatus: 'PENDING', approvalMode: options.approvalMode || 'DIRECT', approvalStep: options.approvalStep || 1, approvalDeptName: options.approvalDeptName || '技术部', approvalApprovers: options.approvalApprovers || ['人员20'] }]
        : scope === 'handled' ? [handled] : scope === 'table' && role === 'handlerOnly' ? [] : scope === 'pending' ? [pending] : role === 'assigned' ? [all[0]] : all
    }
    else if (api === '/demand-api/requests/demand-1') data = role === 'viewer' ? { ...detail, canViewTable: false, canHandle: false, canAssign: false, canPublish: false, canManage: false, publication: null } : detail
    else if (/^\/demand-api\/requests\/demand-entry-/.test(api)) data = { ...detail, id: api.split('/').pop(), requestNo: 'REQ-20261205-ENTRY', submittedBy: '30', submittedByName: '测试经办人' }
    else if (api === '/demand-api/admin/forms/A/members') data = memberGrants
    else if (api === '/demand-api/admin/departments') data = departments
    else if (api === '/demand-api/admin/departments/members') data = departmentRoster
    else if (/^\/demand-api\/admin\/forms\/[^/]+\/department-members$/.test(api)) data = api.includes('/A/') ? departmentGrants : []
    else if (api === '/demand-api/admin/users') data = [{ id: '30', name: '测试经办人' }, { id: '31', name: '新增成员' }]
    else if (api === '/demand-api/admin/roles') data = []
    else if (api === '/demand-api/admin/permissions' && route.request().method() === 'GET')
      data = {
        capabilities: [
          { key: 'form.manage', name: '单据管理', description: '新建、设计发布与 AI；数据按收集单授权' },
          { key: 'org', name: '用户管理', description: '部门、成员与部门主管' }
        ],
        globalOnly: [{ key: 'admin.grant', name: '平台权限授权', description: '仅全局管理员' }],
        users: permissionUsers
      }
    else if (/^\/demand-api\/admin\/permissions\/[^/]+$/.test(api) && route.request().method() === 'POST') {
      const userId = decodeURIComponent(api.split('/')[4])
      const body = route.request().postDataJSON() || {}
      const existing = permissionUsers.find((user) => String(user.userId) === userId)
      if (existing) existing.capabilities = [...(body.capabilities || [])]
      else permissionUsers.push({ userId, name: '测试经办人', capabilities: [...(body.capabilities || [])] })
      permissionUsers = permissionUsers.filter((user) => (user.capabilities || []).length)
      calls.push({ type: 'savePermissions', userId, body })
      data = null
    }
    else if (api === '/demand-api/lookup') data = { ...detail, canViewTable: false, canHandle: false, canAssign: false, canPublish: false }
    else if (api === '/demand-api/publications') data = publicationRows.filter(row => !row.archived || row.canManage)
    else if (/^\/demand-api\/publications\/[^/]+$/.test(api)) {
      const id = decodeURIComponent(api.split('/').pop())
      const item = publicationRows.find(row => row.id === id)
      data = item ? { ...item, content: item.mode === 'BRIEF' ? '已安排实施，完成后将更新进展。' : undefined } : null
    }
    else if (/^\/demand-api\/publications\/[^/]+\/(archive|delete)$/.test(api)) {
      const publicationId = decodeURIComponent(api.split('/')[3])
      const row = publicationRows.find(item => item.id === publicationId)
      const body = route.request().postDataJSON() || {}
      if (!row) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 404, msg: '公示不存在' }) })
      if (row.version !== body.version) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 409, msg: '公示已变化，请刷新后重试' }) })
      if (api.endsWith('/archive')) {
        row.archived = !!body.archived
        row.version += 1
        if (detail.publication && detail.publication.id === publicationId) {
          detail.publication.archived = !!body.archived
          detail.publication.version += 1
        }
      } else {
        publicationRows = publicationRows.filter(item => item.id !== publicationId)
        if (detail.publication && detail.publication.id === publicationId) detail.publication.published = false
      }
      calls.push({ type: api.endsWith('/archive') ? 'archivePublication' : 'deletePublication', id: publicationId, body })
      data = null
    }
    else if (api === '/demand-api/read') { calls.push({ type: 'markRead', body: route.request().postDataJSON() }); data = null }
    else if (api === '/demand-api/requests/demand-1/messages') { const b = route.request().postDataJSON(); detail.messages.push({ id: 'reply-2', kind: b.kind, content: b.content, authorName: '测试经办人', createTime: '2026-11-13 11:00:00' }); if (b.kind === 'REPLY') detail.followupPending = false; data = null }
    else if (api === '/demand-api/requests/demand-1/outcome') { Object.assign(detail, route.request().postDataJSON()); data = null }
    else if (api === '/demand-api/requests/demand-1/assign') data = null
    else if (/^\/demand-api\/requests\/[^/]+\/publication$/.test(api)) {
      const body = route.request().postDataJSON() || {}
      calls.push({ type: 'publish', id: api.split('/')[3], body })
      if (body.published) {
        detail.publication = { id: (detail.publication && detail.publication.id) || 'pub-1', mode: body.mode || 'FULL', title: body.title || detail.title, summary: body.summary || '', content: body.content || '', published: true, archived: false, version: ((detail.publication && detail.publication.version) || 0) + 1 }
      } else if (detail.publication) detail.publication.published = false
      data = null
    }
    else if (api === '/public/systemInfoConfig') data = {}
    else if (api === '/user/form/setting-status') data = {}
    else if (api === '/user/form/details/A') data = {
      userForm: { formKey: 'A', name: '信息化需求征集', type: 1, status: 2 },
      formItems: [{
        id: 1, formKey: 'A', formItemId: 'title', type: 'TEXT', label: '需求标题',
        required: false, showLabel: true, sort: 1, span: 24, displayType: false, hideType: false,
        specialType: false, defaultValue: null, regList: [], placeholder: '请输入需求标题',
        scheme: { typeId: 'TEXT', vModel: 'title', placeholder: '请输入需求标题', config: { label: '需求标题', span: 24, showLabel: true } }
      }],
      userFormTheme: null, formLogic: null
    }
    else if (/\/public\/settings\//.test(api)) data = {}
    else if (api.startsWith('/user/form/data/view/')) data = null
    else if (/\/user\/form\/details\//.test(api)) data = { form: { formKey: 'A', name: '测试收集单', type: 'ORDINARY' }, formItems: [], formItemList: [], theme: null }
    else data = {}
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data, msg: null }) })
  })
}
async function login(page) { await page.addInitScript(() => { localStorage.setItem('token', 'synthetic-session'); localStorage.setItem('userInfo', JSON.stringify({ name: '测试员工', admin: true })) }) }
async function noOverflow(page) { expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy() }
async function noTreeRowOverflow(page) {
  const gaps = await page.evaluate(() => [...document.querySelectorAll('.org-tree-row')].map((row) => row.scrollWidth - row.clientWidth))
  expect(gaps.every((gap) => gap <= 1)).toBeTruthy()
}
async function noInnerOverflow(page) {
  const bad = await page.evaluate(() => {
    const nodes = [document.querySelector('.demand-main'), document.querySelector('.demand-page')].filter(Boolean)
    return nodes.some((el) => el.scrollWidth > el.clientWidth + 1)
  })
  expect(bad).toBe(false)
}

test('desktop homepage, permission union, collapse memory and badges', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 }); await login(page); await mockApi(page); const errors = []; page.on('pageerror', e => errors.push(e.message))
  await page.goto('/demand/home'); await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible(); await expect(page.getByRole('heading', { name: '信息化需求征集' })).toBeVisible()
  await expect(page.getByText('待我处理', { exact: false }).first()).toBeVisible(); await expect(page.getByText('后台管理', { exact: true })).toBeVisible(); await expect(page.locator('.nav-count').filter({ hasText: '5' })).toHaveCount(1)
  await expect(page.locator('#nprogress')).toHaveCount(0); await page.screenshot({ path: 'test-results/desktop-home.png', fullPage: true, animations: 'disabled' }); await page.getByRole('button', { name: '收缩或展开导航' }).click(); await expect(page.locator('.demand-shell')).toHaveClass(/collapsed/); await expect(page.locator('.collapsed-notice')).toHaveCount(4)
  await page.screenshot({ path: 'test-results/sidebar-collapsed-1440.png', fullPage: true, animations: 'disabled' })
  await page.reload(); await expect(page.locator('.demand-shell')).toHaveClass(/collapsed/); await noOverflow(page); expect(errors).toEqual([])
})
test('ordinary user only sees own capabilities', async ({ page }) => {
  await login(page); await mockApi(page, 'ordinary'); await page.goto('/demand/home'); await expect(page.getByRole('heading', { name: '信息化需求征集' })).toBeVisible(); await expect(page.getByText('后台管理', { exact: true })).toHaveCount(0); await expect(page.getByText('待我处理', { exact: false })).toHaveCount(0)
})
test('mobile drawer closes after navigation and retains notification counts', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await login(page); await mockApi(page); await page.goto('/demand/home'); await expect(page.locator('.demand-sidebar')).not.toHaveClass(/mobile-open/)
  await page.getByRole('button', { name: '打开导航菜单' }).click(); await expect(page.locator('.demand-sidebar')).toHaveClass(/mobile-open/); await expect(page.locator('.nav-count').filter({ hasText: '5' })).toHaveCount(1); await expect(page.locator('.demand-sidebar')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)'); await page.screenshot({ path: 'test-results/mobile-menu.png', fullPage: true, animations: 'disabled' })
  await page.getByText('我的需求', { exact: false }).first().click(); await expect(page.locator('.demand-sidebar')).not.toHaveClass(/mobile-open/); await expect(page.getByRole('heading', { name: '我的需求', exact: true })).toBeVisible(); await noOverflow(page); await page.screenshot({ path: 'test-results/mobile-mine.png', fullPage: true, animations: 'disabled' })
})
test('opening request marks read, handler publishes result and reply', async ({ page }) => {
  await login(page); await mockApi(page); await page.goto('/demand/pending'); await expect(page.getByRole('heading', { name: '待我处理', exact: true })).toBeVisible(); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await expect(page.getByRole('heading', { name: '信息化需求征集', exact: true })).toBeVisible(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  await expect(page.locator('.demand-detail-drawer')).toBeVisible(); await expect(page.getByRole('heading', { name: '采纳与实施' })).toBeVisible(); await page.getByPlaceholder('发布后填报者即可查看').fill('新的正式回复'); await page.getByRole('button', { name: '发布回复', exact: true }).click(); await expect(page.getByText('新的正式回复', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '发布处理结果', exact: true }).click(); await expect(page.getByText('处理结果已发布', { exact: true })).toBeVisible(); await noOverflow(page)
})
test('detail shows department snapshot first and hides legacy keys', async ({ page }) => {
  await login(page); await mockApi(page)
  detail.department = ['瑞玛电气 / 技术中心']
  detail.originalData = { demandDept: ['旧值'], demandDeptlabel: ['旧值'], title: '测试', radio1795065047272: 1, radio1795065047272label: 'P0 紧急且重要，需尽快启动' }
  detail.formFields = [
    { value: 'title', label: '需求名称（一句话概括）' },
    { value: 'radio1795065047272label', label: '需求优先级' },
    { value: 'demandDeptlabel', label: '填报人部门', type: 'SELECT', scheme: { config: { demandDept: true } } }
  ]
  await page.goto('/demand/pending'); await expect(page.getByRole('heading', { name: '待我处理', exact: true })).toBeVisible(); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer'); const fields = drawer.locator('.original-field')
  await expect(fields.first()).toContainText('填报人部门'); await expect(fields.first()).toContainText('瑞玛电气 / 技术中心')
  await expect(fields.filter({ hasText: '需求优先级' })).toContainText('P0 紧急且重要，需尽快启动')
  await expect(fields.filter({ hasText: '填报人部门' })).toHaveCount(1)
  await expect(drawer).not.toContainText('demandDept')
})
test('detail shows attachment thumbnails, downloads on click and marks broken uploads', async ({ page }) => {
  await login(page); await mockApi(page)
  detail.originalData = {
    title: '附件测试',
    image_upload1: [{ name: '漫画图.png', url: 'http://192.168.1.240:18000/u/synthetic/pic.png' }],
    upload1: [{ name: '说明.pdf', url: 'http://192.168.1.240:18000/u/synthetic/file.pdf' }, { name: 'IMG_2151.jpeg' }]
  }
  detail.formFields = [
    { value: 'title', label: '需求标题' },
    { value: 'image_upload1', label: '图片上传', type: 'IMAGE_UPLOAD' },
    { value: 'upload1', label: '文件上传', type: 'UPLOAD' }
  ]
  await page.goto('/demand/pending'); await expect(page.getByRole('heading', { name: '待我处理', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.locator('.attachment-thumb')).toBeVisible()
  const imageRequests = () => calls.filter((c) => c.type === 'downloadAttachment' && c.url.includes('/pic.png')).length
  expect(imageRequests()).toBe(1)
  const before = calls.filter((c) => c.type === 'downloadAttachment').length
  await drawer.getByRole('button', { name: '说明.pdf', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'downloadAttachment' && c.url.includes('/file.pdf')).length).toBe(1)
  await drawer.getByRole('button', { name: '漫画图.png', exact: true }).click()
  await page.waitForTimeout(200)
  expect(calls.filter((c) => c.type === 'downloadAttachment').length).toBe(before + 1)
  await drawer.getByRole('button', { name: '预览' }).click()
  await expect(page.locator('.el-dialog').filter({ hasText: '附件预览' })).toBeVisible()
  await expect(drawer.getByText('未上传成功')).toBeVisible()
  await expect(drawer.getByRole('button', { name: 'IMG_2151.jpeg', exact: true })).toHaveCount(0)
})
test('outcome requires an explicit decision and shows required markers', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.locator('.el-form-item').filter({ hasText: '采纳结果' }).first()).toHaveClass(/is-required/)
  await expect(drawer.locator('.el-form-item').filter({ hasText: '采纳结果说明' })).toHaveClass(/is-required/)
  await drawer.locator('.el-form-item').filter({ hasText: '采纳结果' }).first().locator('.el-select').click()
  const options = page.locator('.el-select-dropdown:visible .el-select-dropdown__item')
  await expect(options.filter({ hasText: /^待评估$/ })).toHaveCount(0)
  await expect(options.filter({ hasText: /^采纳$/ })).toHaveCount(1)
  await options.filter({ hasText: /^暂缓$/ }).click()
  await drawer.locator('.el-form-item').filter({ hasText: '采纳结果说明' }).locator('textarea').fill('暂缓说明')
  await drawer.getByRole('button', { name: '发布处理结果' }).click()
  await expect(page.getByText('处理结果已发布', { exact: true })).toBeVisible()
  expect(calls.find((c) => c.type === 'outcome').body.decision).toBe('DEFERRED')
})

test('outcome cannot be published while pending', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager', { pendingDecision: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  await page.getByRole('button', { name: '发布处理结果' }).click()
  await expect(page.getByText('请选择采纳结果', { exact: true })).toBeVisible()
  expect(calls.some((c) => c.type === 'outcome')).toBeFalsy()
})
test('publication list opens the full ticket and marks it read', async ({ page }) => {
  await login(page); await mockApi(page); let reads = 0; page.on('request', req => { if (req.url().includes('/demand-api/read')) reads++ }); await page.goto('/demand/publications'); await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toBeVisible(); expect(reads).toBe(0); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await expect(page.locator('.demand-list-desktop .request-title').filter({ hasText: '设备维护记录查询优化' })).toBeVisible(); expect(reads).toBe(0); await page.getByRole('button', { name: '查看工单', exact: true }).click(); const drawer = page.locator('.demand-detail-drawer'); await expect(drawer.getByRole('heading', { name: '优化设备维护记录查询' })).toBeVisible(); await expect(drawer.getByText('采纳说明', { exact: true })).toBeVisible(); expect(calls.some(c => c.type === 'markRead' && c.body && c.body.type === 'PUBLICATION' && c.body.id === 'pub-1')).toBeTruthy()
})
test('brief publication opens the snapshot instead of the ticket', async ({ page }) => {
  await login(page); await mockApi(page); await page.goto('/demand/publications'); await page.getByRole('button', { name: '进入设备改善需求征集' }).click(); await page.locator('.demand-list-desktop tr').filter({ hasText: '车间照明分区控制' }).getByRole('button', { name: '查看公示' }).click(); const drawer = page.locator('.demand-detail-drawer'); await expect(drawer.getByText('已安排实施，完成后将更新进展。')).toBeVisible(); await expect(drawer.getByRole('heading', { name: '采纳与实施' })).toHaveCount(0); expect(calls.some(c => c.type === 'markRead' && c.body && c.body.id === 'pub-2')).toBeTruthy()
})
test('manager archives restores and deletes publications from the ticket', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page); await mockApi(page, 'manager', { publication: { id: 'pub-1', mode: 'FULL', published: true, archived: false, version: 1 } })
  await page.goto('/demand/publications'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const table = page.locator('.demand-list-desktop')
  const title = (text) => table.locator('.request-title').filter({ hasText: text })
  await expect(title('设备维护记录查询优化')).toBeVisible()
  await expect(title('已归档的历史公示')).toHaveCount(0)
  await table.locator('tr').filter({ hasText: '设备维护记录查询优化' }).getByRole('button', { name: '查看工单' }).click()
  const drawer = page.locator('.demand-detail-drawer[aria-label^="需求详情"]')
  await drawer.getByRole('button', { name: '归档公示' }).click()
  await page.locator('.el-message-box').getByRole('button', { name: '确定' }).click()
  await expect(page.getByText('公示已归档', { exact: true })).toBeVisible()
  await expect(title('设备维护记录查询优化')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await page.locator('.publication-manage .el-switch').click()
  await expect(title('已归档的历史公示')).toBeVisible()
  await expect(title('设备维护记录查询优化')).toBeVisible()
  await table.locator('tr').filter({ hasText: '设备维护记录查询优化' }).getByRole('button', { name: '查看工单' }).click()
  await expect(drawer.getByText('该公示已归档，员工端不再展示；可恢复后重新公开。')).toBeVisible()
  await drawer.getByRole('button', { name: '恢复公示' }).click()
  await page.locator('.el-message-box').getByRole('button', { name: '确定' }).click()
  await expect(page.getByText('公示已恢复', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await table.locator('tr').filter({ hasText: '设备维护记录查询优化' }).getByRole('button', { name: '查看工单' }).click()
  await drawer.getByRole('button', { name: '删除公示' }).click()
  await page.locator('.el-message-box').getByRole('button', { name: '删除' }).click()
  await expect(page.getByText('公示已删除', { exact: true })).toBeVisible()
  await expect(title('设备维护记录查询优化')).toHaveCount(0)
  expect(calls.filter(call => call.type === 'archivePublication' || call.type === 'deletePublication').length).toBe(3)
})
test('ordinary user has no publication archive or delete actions', async ({ page }) => {
  await login(page); await mockApi(page, 'ordinary', { canViewTable: false }); await page.goto('/demand/publications')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.demand-list-desktop tr').filter({ hasText: '设备维护记录查询优化' }).getByRole('button', { name: '查看工单' }).click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.getByRole('button', { name: '归档公示' })).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: '删除公示' })).toHaveCount(0)
  await expect(drawer.getByRole('heading', { name: '内部公示' })).toHaveCount(0)
  await expect(page.locator('.publication-manage')).toHaveCount(0)
})
test('ledger hides all requirements tab without a view grant', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page); await mockApi(page, 'ordinary'); await page.goto('/demand/publications')
  await expect(page.getByRole('heading', { name: '需求台账' })).toBeVisible()
  await expect(page.locator('.el-tabs__item.is-active')).toHaveText('已公示')
  await expect(page.locator('.el-tabs__item').filter({ hasText: '全部需求' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toBeVisible()
})
test('ledger lists all requirements read-only with a view grant', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page); await mockApi(page, 'viewer'); await page.goto('/demand/publications')
  await page.locator('.el-tabs__item').filter({ hasText: '全部需求' }).click()
  await expect(page.locator('.demand-list-desktop .request-title').filter({ hasText: '优化设备维护记录查询' }).first()).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '部门' })).toBeVisible()
  await page.locator('.demand-list-desktop .el-table__row').filter({ hasText: '优化设备维护记录查询' }).first().click()
  const drawer = page.locator('.demand-detail-drawer:visible')
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('button', { name: '发布回复' })).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: '保存分派' })).toHaveCount(0)
  await noOverflow(page)
})
test('member drawer saves view scope and leader-only flag', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page); await mockApi(page); await page.goto('/demand/admin')
  await page.getByRole('button', { name: '成员权限' }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  const memberRow = drawer.locator('.member-grant-table .el-table__row').filter({ hasText: '测试经办人' }).first()
  await memberRow.locator('.member-view-select').click()
  await page.locator('.el-select-dropdown__item:visible').filter({ hasText: '本部门' }).first().click()
  await memberRow.getByRole('button', { name: '保存' }).click()
  const memberCall = calls.filter(call => call.type === 'member').pop()
  expect(memberCall.body.viewScope).toBe('DEPT')
  const deptRow = drawer.locator('.member-grant-table .el-table__row').filter({ hasText: '技术部' }).first()
  await expect(deptRow.getByText('仅主管', { exact: true })).toBeVisible()
  await deptRow.getByRole('button', { name: '保存' }).click()
  const deptCall = calls.filter(call => call.type === 'departmentMember').pop()
  expect(deptCall.body.viewScope).toBe('NONE')
  expect(deptCall.body.viewLeaderOnly).toBe(true)
  await noOverflow(page)
})
test('wide tables cap the demand title column', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page); await mockApi(page)
  const measure = () => page.locator('.demand-list-desktop').first().evaluate((el) => {
    const head = [...el.querySelectorAll('th')].find((th) => th.innerText.trim() === '需求')
    const body = el.querySelector('.el-table__body-wrapper')
    return { title: head ? head.getBoundingClientRect().width : 0, scroll: body.scrollWidth, client: body.clientWidth }
  })
  const checkWidth = () => expect.poll(async () => { const size = await measure(); return size.title > 0 && size.title <= 380 && size.scroll <= size.client + 1 }).toBe(true)
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.getByRole('columnheader', { name: '采纳结果' })).toBeVisible()
  await checkWidth()
  await page.goto('/demand/publications'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await checkWidth()
  await page.goto('/demand/admin'); await page.getByText('需求总表与公示审核', { exact: true }).click(); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.getByRole('columnheader', { name: '采纳结果' })).toBeVisible()
  await checkWidth()
})
test('pending toolbar does not overlap and tables show submit/reply times', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  let listUrl = ''; page.on('request', req => { if (req.url().includes('/demand-api/requests?') && !req.url().includes('/summary')) listUrl = req.url() })
  await page.goto('/demand/pending'); await expect(page.getByRole('heading', { name: '待我处理', exact: true })).toBeVisible(); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.getByRole('columnheader', { name: '提报时间' })).toBeVisible(); await expect(page.getByRole('columnheader', { name: '回复时间' })).toBeVisible()
  const pillStyle = await page.locator('.demand-page > .el-radio-group').first().evaluate(el => {
    const active = getComputedStyle(el.querySelector('.el-radio-button.is-active .el-radio-button__inner'))
    const idle = getComputedStyle(el.querySelector('.el-radio-button:not(.is-active) .el-radio-button__inner'))
    return { gap: getComputedStyle(el).columnGap, activeBg: active.backgroundColor, idleBg: idle.backgroundColor, activeBorder: active.borderTopWidth }
  })
  expect(pillStyle.gap).toBe('2px'); expect(pillStyle.activeBg).toBe('rgb(255, 255, 255)'); expect(pillStyle.idleBg).toBe('rgba(0, 0, 0, 0)'); expect(pillStyle.activeBorder).toBe('0px')
  const deskWidth = await page.locator('.demand-list-desktop .el-table__body-wrapper').evaluate(el => ({ scroll: el.scrollWidth, client: el.clientWidth })); expect(deskWidth.scroll).toBeLessThanOrEqual(deskWidth.client + 1)
  const overlaps = await page.locator('.demand-toolbar > *').evaluateAll(els => { const boxes = els.map(e => e.getBoundingClientRect()); let count = 0; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j]; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) count++ } return count })
  expect(overlaps).toBe(0); await noOverflow(page); await page.screenshot({ path: 'test-results/pending-toolbar-1024.png', fullPage: true, animations: 'disabled' })
  await page.evaluate(() => { document.querySelector('.demand-page').__vue__.submitRange = ['2026-11-01', '2026-11-30'] }); await page.getByRole('button', { name: '查询' }).click()
  await expect.poll(() => listUrl).toContain('submitStart=2026-11-01'); await expect.poll(() => listUrl).toContain('submitEnd=2026-11-30')
  await page.goto('/demand/publications'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); const table = page.locator('.demand-list-desktop')
  await expect(table.getByText('测试经办人', { exact: true })).toBeVisible(); await expect(table.getByText('测试员工', { exact: true })).toBeVisible(); await expect(page.getByRole('columnheader', { name: '提报时间' })).toBeVisible(); await expect(page.getByRole('columnheader', { name: '更新时间' })).toBeVisible()
  const pubWidth = await page.locator('.demand-list-desktop .el-table__body-wrapper').evaluate(el => ({ scroll: el.scrollWidth, client: el.clientWidth })); expect(pubWidth.scroll).toBeLessThanOrEqual(pubWidth.client + 1)
  await page.evaluate(() => { document.querySelector('.demand-page').__vue__.submitRange = ['2026-11-01', '2026-11-10'] }); await expect(table.locator('.request-title').filter({ hasText: '设备维护记录查询优化' })).toHaveCount(0)
  await page.evaluate(() => { document.querySelector('.demand-page').__vue__.submitRange = ['2026-11-01', '2026-11-30'] }); await expect(table.locator('.request-title').filter({ hasText: '设备维护记录查询优化' })).toBeVisible(); await noOverflow(page); await page.screenshot({ path: 'test-results/publications-table-1024.png', fullPage: true, animations: 'disabled' })
})
test('demand lists group by collection and drill down', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 }); await login(page); await mockApi(page)
  await page.goto('/demand/mine'); await expect(page.getByRole('heading', { name: '我的需求', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toBeVisible(); await expect(page.getByRole('button', { name: '进入设备改善需求征集' })).toBeVisible(); await expect(page.locator('.form-overview')).toContainText('需求 2')
  await page.getByRole('button', { name: '进入设备改善需求征集' }).click(); await expect(page.getByRole('heading', { name: '设备改善需求征集', exact: true })).toBeVisible(); await expect(page.locator('.demand-list-desktop').getByText('车间照明改善')).toBeVisible(); await expect(page.getByText('优化设备维护记录查询')).toHaveCount(0)
  await page.getByRole('button', { name: '全部收集单' }).click(); await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toBeVisible(); await page.setViewportSize({ width: 1024, height: 768 }); await expect(page.getByRole('button', { name: '进入设备改善需求征集' })).toBeVisible(); await noOverflow(page); await page.screenshot({ path: 'test-results/desktop-groups.png', fullPage: true, animations: 'disabled' })
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/demand/publications'); await expect(page.getByRole('button', { name: '进入设备改善需求征集' })).toBeVisible(); await page.getByPlaceholder('搜索收集单').fill('设备改善'); await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toHaveCount(0)
  await page.getByRole('button', { name: '进入设备改善需求征集' }).click(); await expect(page.getByRole('heading', { name: '车间照明分区控制' })).toBeVisible(); await noOverflow(page); await page.screenshot({ path: 'test-results/mobile-publication-group.png', fullPage: true, animations: 'disabled' })
})
test('anonymous lookup requires code and never exposes handler controls', async ({ page }) => {
  await mockApi(page); await page.goto('/demand/lookup'); await page.getByPlaceholder('请输入需求编号').fill('REQ-20261113-TEST001'); await page.getByPlaceholder('请输入提交后领取的查询码').fill('synthetic-query-code'); await page.getByRole('button', { name: '查询回复与进度' }).click(); await expect(page.locator('.demand-detail-drawer')).toBeVisible(); await expect(page.getByRole('heading', { name: '采纳与实施' })).toHaveCount(0); await expect(page.getByText('已完成初步评估，目前正在实施。')).toBeVisible(); expect(page.url()).not.toContain('synthetic-query-code')
})
test('write defaults to login and anonymous mode is optional', async ({ page }) => {
  await mockApi(page); const errors = []; page.on('pageerror', e => errors.push(e.message)); await page.goto('/s/A'); await expect(page.getByRole('button', { name: '登录并开始填写' })).toBeVisible(); await expect(page.getByText('匿名填写', { exact: true })).toBeVisible(); await expect(page.locator('.form-container')).toHaveCount(0); expect(errors).toEqual([])
  await page.getByText('匿名填写', { exact: true }).click(); await expect(page.getByRole('button', { name: '登录并开始填写' })).toHaveCount(0); await expect(page.getByText('本次匿名提交，不关联登录账户。提交后请保存查询码。')).toBeVisible()
})
test('write blocks attachments without url before submit', async ({ page }) => {
  await login(page); await mockApi(page)
  const creates = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && /\/user\/form\/data\/(public\/)?create$/.test(new URL(request.url()).pathname)) creates.push(request.url())
  })
  await page.goto('/s/A'); await expect(page.locator('.form-container')).toBeVisible()
  const state = await page.evaluate(async () => {
    const vm = document.querySelector('.write-container').__vue__
    await vm.submitForm({ formModel: { title: '附件测试', image_upload1: [{ name: 'IMG_2151.jpeg' }] }, formId: 1 })
    return { managed: vm.demandMeta.managed, status: vm.writeStatus }
  })
  await expect(page.locator('.el-message--error')).toContainText('附件未上传成功')
  expect(state.managed).toBe(true); expect(state.status).toBe(1); expect(creates).toEqual([])
  await page.evaluate(async () => {
    const vm = document.querySelector('.write-container').__vue__
    await vm.submitForm({ formModel: { title: '附件测试', image_upload1: [{ name: 'ok.jpg', url: 'http://storage.test/u/A/ok.jpg' }] }, formId: 1 })
  })
  await expect.poll(() => creates.length).toBe(1)
})
test('wechat-only form shows guidance instead of reload loop outside wechat', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page)
  let navigations = 0
  page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) navigations += 1 })
  await page.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.hostname !== '127.0.0.1' || !['xhr', 'fetch'].includes(request.resourceType())) return route.continue()
    const api = url.pathname.replace(/^\/tduck-api/, '')
    let data = {}
    if (api === '/demand-api/forms/A') data = { managed: true, allowAnonymous: false, requiredOfMe: false, roundDeadline: null }
    else if (api === '/user/form/public/settings/A') data = { onlyWxWrite: true, recordWxUser: true, passwordWriteStatus: false, submitShowType: 0 }
    else if (api === '/user/form/setting-status') data = true
    else if (api === '/wx/jsapi/authorization/url') data = null
    else if (api === '/user/form/details/A') data = { form: { formKey: 'A', name: '测试表单', type: 1 }, formItems: [], userFormTheme: null }
    else if (api.startsWith('/user/form/data/view/')) data = null
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data, msg: null }) })
  })
  await page.goto('/s/A')
  await expect(page.getByText('请在微信客户端打开链接', { exact: true })).toBeVisible()
  await page.waitForTimeout(800)
  expect(navigations).toBe(1)
})
test('global admin saves home collection order', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page); await mockApi(page)
  await page.goto('/demand/home')
  await expect(page.getByText('拖动卡片右侧手柄，调整所有用户看到的收集单顺序')).toBeVisible()
  await expect(page.locator('.demand-card-drag')).toHaveCount(2)
  await page.evaluate(() => {
    const vm = document.querySelector('.demand-page').__vue__
    const moved = vm.forms.splice(1, 1)[0]
    vm.forms.splice(0, 0, moved)
    vm.onSortEnd({ oldIndex: 1, newIndex: 0 })
  })
  await page.getByRole('button', { name: '保存排序' }).click()
  await expect(page.getByText('收集单顺序已保存', { exact: true })).toBeVisible()
  expect(calls.filter((c) => c.type === 'sortForms').map((c) => c.formKeys)).toEqual([['B', 'A']])
  await expect(page.locator('.collection-grid .demand-card-title').first()).toHaveText('设备改善需求征集')
})
test('ordinary users cannot sort home collections', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page); await mockApi(page, 'ordinary')
  await page.goto('/demand/home')
  await expect(page.locator('.demand-card-drag')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '保存排序' })).toHaveCount(0)
  await expect(page.getByText('拖动卡片右侧手柄，调整所有用户看到的收集单顺序')).toHaveCount(0)
})
test('sorting disables while filtering and stays off the collection page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page); await mockApi(page)
  await page.goto('/demand/home')
  await expect(page.locator('.demand-card-drag')).toHaveCount(2)
  await page.getByPlaceholder('搜索需求收集单').fill('设备')
  await expect(page.getByText('清空搜索与状态筛选后可调整收集单顺序')).toBeVisible()
  await expect(page.locator('.demand-card-drag')).toHaveCount(0)
  await page.goto('/demand/forms')
  await expect(page.locator('.demand-card-drag')).toHaveCount(0)
  await expect(page.getByText('拖动卡片右侧手柄，调整所有用户看到的收集单顺序')).toHaveCount(0)
})
test('login page only presents login and administrator configuration opens on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await login(page); await mockApi(page); await page.goto('/login/entry'); await expect(page.getByRole('button', { name: '登录', exact: true })).toBeVisible(); await expect(page.getByText(/Casdoor/i)).toHaveCount(0); await noOverflow(page)
  await page.goto('/demand/admin'); await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible(); await page.getByRole('button', { name: '收集配置' }).first().click(); await expect(page.getByText('允许匿名填写', { exact: true })).toBeVisible(); await noOverflow(page)
  await page.reload(); await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible(); await page.getByRole('button', { name: '成员权限' }).first().click(); await expect(page.getByText('全选可填报', { exact: true }).first()).toBeVisible(); await noOverflow(page)
})
test('admin member drawer supports column select-all and one-click save', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  let saves = 0; page.on('request', req => { if (req.method() === 'POST' && req.url().includes('/demand-api/admin/forms/A/members/30')) saves++ })
  await page.goto('/demand/admin'); await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible(); await expect(page.getByRole('button', { name: '原表单后台' })).toBeVisible(); await page.getByRole('button', { name: '成员权限' }).first().click()
  const drawer = page.locator('.demand-detail-drawer'); const table = drawer.locator('.member-grant-table')
  const memberRow = table.locator('.el-table__row').filter({ hasText: '测试经办人' }).first(); await expect(memberRow).toBeVisible()
  const fillAll = drawer.locator('.member-bulk-bar .el-checkbox').first(); const handleAll = drawer.locator('.member-bulk-bar .el-checkbox').nth(1)
  await expect(fillAll.locator('.el-checkbox__input')).toHaveClass(/is-indeterminate/); await expect(handleAll.locator('.el-checkbox__input')).toHaveClass(/is-indeterminate/)
  await fillAll.click(); await expect(fillAll).toHaveClass(/is-checked/); await expect(memberRow.locator('.el-checkbox').first()).toHaveClass(/is-checked/)
  await fillAll.click(); await expect(fillAll).not.toHaveClass(/is-checked/); await expect(memberRow.locator('.el-checkbox').first()).not.toHaveClass(/is-checked/)
  await fillAll.click(); await expect(fillAll).toHaveClass(/is-checked/)
  await drawer.getByRole('button', { name: '一键保存' }).first().click(); await expect(page.getByText('成员与部门权限已保存', { exact: true })).toBeVisible(); expect(saves).toBe(1); expect(calls.filter(c => c.type === 'departmentMember').length).toBeGreaterThan(0)
  await noOverflow(page); await page.screenshot({ path: 'test-results/admin-member-bulk.png', fullPage: true, animations: 'disabled' })
})
test('admin department grants display and reopen', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin'); await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible(); await page.getByRole('button', { name: '成员权限' }).first().click()
  const drawer = page.locator('.el-drawer').filter({ hasText: '成员与权限' }); const table = drawer.locator('.member-grant-table')
  const existing = table.locator('.el-table__row').filter({ hasText: '技术部' }).first()
  await expect(existing).toBeVisible(); await expect(existing.locator('.el-checkbox').nth(2)).toHaveClass(/is-checked/)
  await page.evaluate(() => { const vm = document.querySelector('.demand-page').__vue__; vm.addComboOption({ type: 'department', key: 'D2', label: '研发组' }) })
  const added = table.locator('.el-table__row').filter({ hasText: '研发组' }).first()
  await added.locator('.el-checkbox').first().click()
  await drawer.getByRole('button', { name: '一键保存' }).click()
  await expect(page.getByText('成员与部门权限已保存', { exact: true })).toBeVisible()
  const saved = calls.find((c) => c.type === 'departmentMember' && c.deptKey === 'D2')
  expect(saved && saved.body.canFill).toBeTruthy()
  await noOverflow(page); await page.screenshot({ path: 'test-results/admin-department-grants.png', fullPage: true, animations: 'disabled' })
  await page.locator('button[aria-label="close 成员与权限"]').click()
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: '成员权限' }).first().click()
  const reopenedDrawer = page.locator('.el-drawer').filter({ hasText: '成员与权限' })
  const reopenedRow = reopenedDrawer.locator('.member-grant-table .el-table__row').filter({ hasText: '研发组' }).first()
  await reopenedRow.waitFor({ timeout: 10000 })
  await expect(reopenedRow.locator('.el-checkbox').first()).toHaveClass(/is-checked/)
})
test('member permission picker shows department hierarchy and adds by circle', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin'); await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible(); await page.getByRole('button', { name: '成员权限' }).first().click()
  const drawer = page.locator('.demand-detail-drawer'); const table = drawer.locator('.member-grant-table'); const combo = drawer.locator('.member-combo .el-input__inner')
  await combo.click()
  const popper = page.locator('.member-tree-popper:visible'); await expect(popper).toBeVisible()
  const techNode = popper.locator('.el-tree-node').filter({ has: page.locator('.member-tree-name', { hasText: '技术部' }) }).first()
  await expect(techNode).toBeVisible(); await expect(techNode.locator('.member-tree-name').filter({ hasText: '研发组' })).toBeVisible(); await expect(techNode.locator('.member-tree-name').filter({ hasText: '测试经办人' })).toBeVisible()
  await expect(popper.locator('.member-tree-name').filter({ hasText: '未分配部门' })).toBeVisible(); await expect(popper.locator('.member-tree-name').filter({ hasText: '未分配成员' })).toBeVisible()
  const deptRow = popper.locator('.member-tree-row').filter({ hasText: '研发组' }).first(); await deptRow.locator('.member-tree-circle').click()
  await expect(table.locator('.el-table__row').filter({ hasText: '研发组' })).toHaveCount(1); await expect(popper).toBeVisible(); await expect(deptRow).toContainText('已添加')
  const memberRow = popper.locator('.member-tree-row').filter({ hasText: '新增成员' }).first(); await memberRow.locator('.member-tree-circle').click()
  await expect(table.locator('.el-table__row').filter({ hasText: '新增成员' })).toHaveCount(1); await expect(memberRow).toContainText('已添加')
  await combo.fill('研发'); await expect(popper.locator('.member-tree-name').filter({ hasText: '研发组' })).toBeVisible(); await expect(popper.locator('.member-tree-name').filter({ hasText: '未分配成员' })).toBeHidden()
  await combo.fill(''); await expect(popper.locator('.member-tree-name').filter({ hasText: '未分配成员' })).toBeVisible()
  await noOverflow(page); await page.screenshot({ path: 'test-results/admin-member-tree.png', fullPage: true, animations: 'disabled' })
})
test('admin voids a collection form', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin'); await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible()
  const card = page.locator('.admin-form-list .demand-card').first()
  await card.getByRole('button', { name: '更多操作' }).click()
  await page.locator('.demand-card-more-menu:visible').getByRole('menuitem', { name: '作废', exact: true }).click()
  await expect(page.getByText('作废收集单', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '确认作废', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'void')).toEqual([{ type: 'void', key: 'A', body: { voided: true } }])
  await expect(page.getByText('收集单已作废', { exact: true })).toBeVisible(); await noOverflow(page)
})
test('voided collection shows tag and can be restored', async ({ page }) => {
  await login(page); await mockApi(page, 'all', { voidedKey: 'A' })
  await page.goto('/demand/admin'); const card = page.locator('.admin-form-list .demand-card').first()
  await expect(card.getByText('已作废', { exact: true })).toBeVisible()
  await card.getByRole('button', { name: '更多操作' }).click()
  await page.locator('.demand-card-more-menu:visible').getByRole('menuitem', { name: '恢复', exact: true }).click()
  await expect(page.getByText('恢复收集单', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '确认恢复', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'void')).toEqual([{ type: 'void', key: 'A', body: { voided: false } }])
  await expect(page.getByText('收集单已恢复', { exact: true })).toBeVisible()
})
test('global admin deletes a collection form and restores it from recycle', async ({ page }) => {
  await login(page); await mockApi(page)
  await page.goto('/demand/admin'); await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible()
  const card = page.locator('.admin-form-list .demand-card').first()
  await card.getByRole('button', { name: '更多操作' }).click()
  await page.locator('.demand-card-more-menu:visible').getByRole('menuitem', { name: '删除', exact: true }).click()
  await expect(page.getByText('删除收集单', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '确认删除', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'deleteForm')).toEqual([{ type: 'deleteForm', key: 'A' }])
  await expect(page.getByText('已移入回收站，需求与答卷已保留', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '全局回收站', exact: true }).click()
  const dialog = page.locator('.el-dialog').filter({ hasText: '全局回收站' })
  const row = dialog.locator('.el-table__row').filter({ hasText: '已删除收集单' })
  await expect(row).toContainText('2')
  await row.getByRole('button', { name: '恢复', exact: true }).click()
  await page.getByRole('button', { name: '确认恢复', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'restore')).toEqual([{ type: 'restore', key: 'D' }])
  await expect(page.getByText('收集单已恢复', { exact: true })).toBeVisible()
})
test('global recycle purges only empty collections', async ({ page }) => {
  await login(page); await mockApi(page)
  await page.goto('/demand/admin'); await page.getByRole('button', { name: '全局回收站', exact: true }).click()
  const dialog = page.locator('.el-dialog').filter({ hasText: '全局回收站' })
  const withDemands = dialog.locator('.el-table__row').filter({ hasText: '已删除收集单' })
  await expect(withDemands.getByRole('button', { name: '彻底删除', exact: true })).toHaveClass(/is-disabled/)
  const empty = dialog.locator('.el-table__row').filter({ hasText: '空收集单' })
  await empty.getByRole('button', { name: '彻底删除', exact: true }).click()
  const box = page.locator('.el-message-box')
  await box.locator('input').fill('空收集单')
  await page.getByRole('button', { name: '确认删除', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'purge')).toEqual([{ type: 'purge', key: 'E' }])
  await expect(page.getByText('收集单已彻底删除', { exact: true })).toBeVisible()
})

test('small phone at 320px keeps navigation and detail within viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 }); await login(page); await mockApi(page); await page.goto('/demand/home'); await expect(page.getByRole('heading', { name: '信息化需求征集' })).toBeVisible(); await noOverflow(page)
  await page.getByRole('button', { name: '打开导航菜单' }).click(); await expect(page.locator('.demand-sidebar')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)'); expect((await page.locator('.demand-sidebar').boundingBox()).width).toBe(240)
  await page.getByText('我的需求', { exact: false }).first().click(); await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toBeVisible(); await noOverflow(page); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.locator('.demand-list-mobile').getByRole('button', { name: '查看', exact: true }).first().click(); await expect(page.locator('.demand-detail-drawer')).toBeVisible(); await noOverflow(page)
  await page.goto('/demand/publications'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await expect(page.locator('.demand-list-mobile .demand-card').first()).toContainText('测试经办人'); await expect(page.locator('.demand-list-mobile .demand-card').first()).toContainText('提报'); await noOverflow(page); await page.screenshot({ path: 'test-results/mobile-publication-card-320.png', fullPage: true, animations: 'disabled' })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await expect(page.getByPlaceholder('提报开始')).toBeVisible(); await noOverflow(page); await page.screenshot({ path: 'test-results/mobile-pending-320.png', fullPage: true, animations: 'disabled' })
  await page.goto('/demand/admin'); await page.getByRole('button', { name: '成员权限' }).first().click(); await page.getByPlaceholder('搜索部门或成员，点击圆圈添加').click()
  await expect(page.locator('.member-tree-popper:visible')).toBeVisible()
  const comboBox = await page.locator('.member-combo').boundingBox(); const popperBox = await page.locator('.member-tree-popper:visible').boundingBox()
  expect(comboBox.x).toBeGreaterThanOrEqual(0); expect(comboBox.x + comboBox.width).toBeLessThanOrEqual(320)
  expect(popperBox.x).toBeGreaterThanOrEqual(0); expect(popperBox.x + popperBox.width).toBeLessThanOrEqual(321)
  const panelOverflow = await page.locator('.member-tree-panel').evaluate((el) => el.scrollWidth - el.clientWidth); expect(panelOverflow).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'test-results/member-tree-320.png', fullPage: true, animations: 'disabled' })
})

test('pending meta line stays single-line and rows keep compact height', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.getByRole('columnheader', { name: '采纳结果' })).toBeVisible()
  const meta = page.locator('.demand-list-desktop .request-meta').nth(1)
  await expect(meta).toHaveAttribute('title', 'REQ-20261113-TEST003 · 信息化需求征集与设备改善需求联合征集（超长名称用于验证省略）')
  const style = await meta.evaluate(el => { const s = getComputedStyle(el); return { whiteSpace: s.whiteSpace, textOverflow: s.textOverflow, scroll: el.scrollWidth, client: el.clientWidth } })
  expect(style.whiteSpace).toBe('nowrap'); expect(style.textOverflow).toBe('ellipsis'); expect(style.scroll).toBeGreaterThan(style.client)
  const heights = await page.locator('.demand-list-desktop .el-table__body tr').evaluateAll(rows => rows.map(row => row.getBoundingClientRect().height))
  expect(Math.abs(heights[0] - heights[1])).toBeLessThanOrEqual(1); await noOverflow(page)
})

test('desktop export downloads filtered xlsx for pending, publications and admin table', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page)
  const urls = []; page.on('request', req => { if (req.url().includes('/demand-api/export/')) urls.push(decodeURIComponent(req.url())) })
  const download = async name => { const event = page.waitForEvent('download'); await page.getByRole('button', { name }).click(); return event }
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByPlaceholder('搜索标题、编号或收集单').fill('设备')
  await page.evaluate(() => { document.querySelector('.demand-page').__vue__.submitRange = ['2026-11-01', '2026-11-30'] })
  let file = await download('导出 Excel'); expect(file.suggestedFilename()).toMatch(/^需求总表-\d{8}-\d{4}\.xlsx$/)
  expect(urls[urls.length - 1]).toContain('scope=table'); expect(urls[urls.length - 1]).toContain('status=open'); expect(urls[urls.length - 1]).toContain('formKey=A'); expect(urls[urls.length - 1]).toContain('keyword=设备'); expect(urls[urls.length - 1]).toContain('submitStart=2026-11-01'); expect(urls[urls.length - 1]).not.toContain('page=')
  await page.goto('/demand/publications'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByPlaceholder('搜索需求标题或编号').fill('设备')
  await page.evaluate(() => { document.querySelector('.demand-page').__vue__.submitRange = ['2026-11-01', '2026-11-30'] })
  file = await download('导出 Excel'); expect(file.suggestedFilename()).toMatch(/^需求台账-\d{8}-\d{4}\.xlsx$/)
  expect(urls[urls.length - 1]).toContain('/export/publications'); expect(urls[urls.length - 1]).toContain('formKey=A'); expect(urls[urls.length - 1]).toContain('keyword=设备')
  await page.goto('/demand/admin'); await page.getByText('需求总表与公示审核', { exact: true }).click()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  file = await download('导出本收集单'); expect(file.suggestedFilename()).toMatch(/^需求总表-\d{8}-\d{4}\.xlsx$/)
  expect(urls[urls.length - 1]).toContain('scope=managed'); expect(urls[urls.length - 1]).toContain('formKey=A')
})

test('admin demand table groups by collection, drills down and returns', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin'); await page.getByText('需求总表与公示审核', { exact: true }).click()
  await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toBeVisible(); await expect(page.getByRole('button', { name: '进入设备改善需求征集' })).toBeVisible(); await expect(page.locator('.form-overview')).toContainText('需求 2')
  await page.screenshot({ path: 'test-results/form-overview-1024.png', fullPage: true, animations: 'disabled' })
  await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await expect(page.locator('.form-heading')).toHaveText('信息化需求征集')
  await expect(page.getByRole('button', { name: '录入' })).toBeVisible(); await expect(page.getByRole('button', { name: '批量导入' })).toBeVisible()
  await expect(page.locator('.demand-list-desktop .request-title')).toHaveCount(2); await expect(page.getByRole('columnheader', { name: '提报时间' })).toBeVisible(); await noOverflow(page)
  await page.getByRole('button', { name: '全部收集单' }).click(); await expect(page.getByRole('button', { name: '进入设备改善需求征集' })).toBeVisible(); await noOverflow(page)
  await page.screenshot({ path: 'test-results/admin-table-1024.png', fullPage: true, animations: 'disabled' })
})

test('manager enters a demand from pending and opens its detail', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '录入' }).click()
  const dialog = page.locator('.demand-entry-dialog')
  await expect(dialog).toBeVisible(); await expect(dialog).toContainText('信息化需求征集')
  const box = await dialog.boundingBox()
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(1025); expect(box.y + box.height).toBeLessThanOrEqual(769)
  const form = dialog.locator('.demand-entry-form')
  await form.locator('input.el-input__inner').first().fill('新录入需求')
  await form.locator('textarea.el-textarea__inner').first().fill('需要新增报表')
  await dialog.locator('.entry-meta .el-select').click()
  await page.locator('.el-select-dropdown__item').filter({ hasText: '测试经办人' }).first().click()
  await dialog.getByRole('button', { name: '保存并查看' }).click()
  await expect.poll(() => calls.filter((item) => item.type === 'createEntry').length).toBe(1)
  const entry = calls.find((item) => item.type === 'createEntry').body
  expect(entry.values.f1).toBe('新录入需求'); expect(entry.values.f2).toBe('需要新增报表'); expect(String(entry.submitterId)).toBe('30')
  await expect(page.locator('.demand-detail-drawer')).toBeVisible(); await expect(page.locator('.demand-detail-drawer')).toContainText('管理员录入')
  await expect(page.locator('.demand-detail-drawer .detail-entry-by')).toHaveText(/录入人：测试经办人/)
})

test('manager uploads an attachment while entering a demand', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '录入' }).click()
  const dialog = page.locator('.demand-entry-dialog')
  await expect(dialog).toBeVisible()
  const form = dialog.locator('.demand-entry-form')
  await form.locator('input.el-input__inner').first().fill('带附件需求')
  await form.locator('textarea.el-textarea__inner').first().fill('需要附件说明')
  await form.locator('input[type="file"]').setInputFiles({ name: '方案.pdf', mimeType: 'application/pdf', buffer: Buffer.from('synthetic-pdf') })
  await expect.poll(() => calls.filter((item) => item.type === 'entryUpload').length).toBe(1)
  await expect(dialog).toContainText('方案.pdf')
  await dialog.getByRole('button', { name: '保存并查看' }).click()
  await expect.poll(() => calls.filter((item) => item.type === 'createEntry').length).toBe(1)
  const entry = calls.find((item) => item.type === 'createEntry').body
  expect(entry.values.f4[0].name).toBe('方案.pdf')
  expect(entry.values.f4[0].url).toBe('/u/synthetic/entry.pdf')
})

test('manager selects several options for a checkbox question', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '录入' }).click()
  const dialog = page.locator('.demand-entry-dialog')
  await expect(dialog).toBeVisible()
  const form = dialog.locator('.demand-entry-form')
  await form.locator('input.el-input__inner').first().fill('多选需求')
  await form.locator('textarea.el-textarea__inner').first().fill('需要选择多个类别')
  const group = form.locator('.entry-checkbox-group')
  await expect(group).toBeVisible()
  await group.locator('.el-checkbox').filter({ hasText: '设备' }).click()
  await group.locator('.el-checkbox').filter({ hasText: '安全' }).click()
  await expect(group.locator('.el-checkbox.is-checked')).toHaveCount(2)
  await dialog.getByRole('button', { name: '保存并查看' }).click()
  await expect.poll(() => calls.filter((item) => item.type === 'createEntry').length).toBe(1)
  const entry = calls.find((item) => item.type === 'createEntry').body
  expect(entry.values.f5).toEqual(['1', '2'])
})

test('manager previews pasted rows and imports only valid rows', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '批量导入' }).click()
  const dialog = page.locator('.demand-import-dialog')
  await expect(dialog).toBeVisible()
  const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: '下载录入模板' }).click()])
  expect(file.suggestedFilename()).toMatch(/^需求录入模板-/)
  const box = await dialog.boundingBox()
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(1025); expect(box.y + box.height).toBeLessThanOrEqual(769)
  await dialog.locator('.source-paste textarea').fill('填报人\t需求标题\t需求说明\t需求类别\n张三\t批量需求一\t说明一\t设备\n李四\t批量需求二\t说明二\t安全\n王五\t\t说明三\t未知\n不存在\t批量需求四\t说明四\t设备')
  await dialog.getByRole('button', { name: '解析粘贴内容' }).click()
  await expect(dialog).toContainText('共 4 行'); await expect(dialog).toContainText('1 行待补充')
  await expect(dialog).toContainText('1 行需修正')
  await expect(dialog.locator('.entry-preview-table .el-table__row')).toHaveCount(4)
  await expect(dialog.locator('.entry-preview-table .el-table__row').nth(3)).toContainText('待修正')
  const missingRow = dialog.locator('.entry-preview-table .el-table__row').nth(2)
  await expect(missingRow).toContainText('待补充')
  await expect(missingRow.locator('.el-checkbox__input.is-disabled')).toHaveCount(1)
  const actionStyle = await dialog.locator('.entry-preview-table').getByRole('button', { name: '编辑' }).first().evaluate((el) => {
    const style = getComputedStyle(el)
    return { lineHeight: style.lineHeight, paddingTop: style.paddingTop, paddingBottom: style.paddingBottom }
  })
  expect(actionStyle).toEqual({ lineHeight: '23px', paddingTop: '0px', paddingBottom: '0px' })
  await dialog.getByRole('button', { name: /确认导入/ }).click()
  await expect(dialog).toContainText('已导入 2 条')
  const creates = calls.filter((item) => item.type === 'createEntry')
  expect(creates.length).toBe(2); expect(creates[0].body.values.f1).toBe('批量需求一'); expect(creates[1].body.values.f3).toBe('安全')
  expect(creates[0].body.submitterId).toBe('30')
  await expect(dialog.getByRole('button', { name: '关闭' })).toBeVisible()
})

test('batch row missing required field must be completed before import', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '批量导入' }).click()
  const dialog = page.locator('.demand-import-dialog')
  await expect(dialog).toBeVisible()
  await dialog.locator('.source-paste textarea').fill('填报人\t需求标题\t需求说明\t需求类别\n张三\t\t说明\t设备')
  await dialog.getByRole('button', { name: '解析粘贴内容' }).click()
  await expect(dialog.locator('.entry-preview-table .el-table__row')).toHaveCount(1)
  await expect(dialog.locator('.entry-preview-table .el-table__row').first()).toContainText('待补充')
  await expect(dialog.getByRole('button', { name: /确认导入/ })).toBeDisabled()
  await dialog.locator('.entry-preview-table').getByRole('button', { name: '编辑' }).first().click()
  const edit = page.locator('[aria-label="编辑导入行"]')
  await expect(edit).toBeVisible()
  await edit.locator('.demand-entry-form input.el-input__inner').first().fill('补充后的标题')
  await edit.getByRole('button', { name: '保存并重新校验' }).click()
  await expect(edit).toBeHidden()
  await expect(dialog.locator('.entry-preview-table .el-table__row').first()).toContainText('待导入')
  await dialog.getByRole('button', { name: /确认导入/ }).click()
  await expect(dialog).toContainText('已导入 1 条')
  const create = calls.filter((item) => item.type === 'createEntry').pop()
  expect(create.body.values.f1).toBe('补充后的标题')
})

test('batch row edit keeps the multi-select answers', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '批量导入' }).click()
  const dialog = page.locator('.demand-import-dialog')
  await expect(dialog).toBeVisible()
  await dialog.locator('.source-paste textarea').fill('填报人\t需求标题\t需求说明\t需求类别\t多选类别\n张三\t批量多选\t说明\t设备\t设备,安全')
  await dialog.getByRole('button', { name: '解析粘贴内容' }).click()
  await expect(dialog.locator('.entry-preview-table .el-table__row')).toHaveCount(1)
  await dialog.locator('.entry-preview-table').getByRole('button', { name: '编辑' }).first().click()
  const edit = page.locator('[aria-label="编辑导入行"]')
  await expect(edit).toBeVisible()
  const group = edit.locator('.entry-checkbox-group')
  await expect(group.locator('.el-checkbox.is-checked')).toHaveCount(2)
  await edit.getByRole('button', { name: '保存并重新校验' }).click()
  await expect(edit).toBeHidden()
  await dialog.getByRole('button', { name: /确认导入/ }).click()
  await expect(dialog).toContainText('已导入 1 条')
  const create = calls.filter((item) => item.type === 'createEntry').pop()
  expect(create.body.values.f5).toEqual(['1', '2'])
})

test('batch row edit keeps multiple image-select answers', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '批量导入' }).click()
  const dialog = page.locator('.demand-import-dialog')
  await expect(dialog).toBeVisible()
  await dialog.locator('.source-paste textarea').fill('填报人\t需求标题\t需求说明\t需求类别\t图片选择\n张三\t图片多选\t说明\t设备\t现场一,现场二')
  await dialog.getByRole('button', { name: '解析粘贴内容' }).click()
  await expect(dialog.locator('.entry-preview-table .el-table__row')).toHaveCount(1)
  await dialog.locator('.entry-preview-table').getByRole('button', { name: '编辑' }).first().click()
  const edit = page.locator('[aria-label="编辑导入行"]')
  await expect(edit).toBeVisible()
  const item = edit.locator('.el-form-item').filter({ hasText: '图片选择' })
  await expect(item.locator('.el-select__tags .el-tag')).toHaveCount(2)
  await edit.getByRole('button', { name: '保存并重新校验' }).click()
  await expect(edit).toBeHidden()
  await expect(dialog.locator('.entry-preview-table .el-table__row').first()).toContainText('待导入')
  await dialog.getByRole('button', { name: /确认导入/ }).click()
  await expect(dialog).toContainText('已导入 1 条')
  const create = calls.filter((item) => item.type === 'createEntry').pop()
  expect(create.body.values.f6).toEqual(['p1', 'p2'])
})

test('duplicate multi-select row stays unselected until edited or original removed', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '批量导入' }).click()
  const dialog = page.locator('.demand-import-dialog')
  await expect(dialog).toBeVisible()
  const body = '张三\t重复多选\t说明\t设备\t设备,安全'
  await dialog.locator('.source-paste textarea').fill('填报人\t需求标题\t需求说明\t需求类别\t多选类别\n' + body + '\n' + body)
  await dialog.getByRole('button', { name: '解析粘贴内容' }).click()
  const rows = dialog.locator('.entry-preview-table .el-table__row')
  await expect(rows).toHaveCount(2)
  await expect(dialog.locator('.preview-summary')).toContainText('1 行重复')
  await expect(rows.nth(1)).toContainText('未选中')
  await rows.nth(1).getByRole('button', { name: '编辑' }).click()
  const edit = page.locator('[aria-label="编辑导入行"]')
  await expect(edit).toBeVisible()
  await edit.getByRole('button', { name: '保存并重新校验' }).click()
  await expect(edit).toBeHidden()
  await expect(rows.nth(1)).toContainText('未选中')
  await expect(dialog.locator('.preview-summary')).toContainText('1 行重复')
  await rows.nth(0).getByRole('button', { name: '删除' }).click()
  await expect(rows).toHaveCount(1)
  await expect(rows.nth(0)).toContainText('待导入')
  await expect(dialog.locator('.preview-summary')).not.toContainText('行重复')
  await dialog.getByRole('button', { name: /确认导入/ }).click()
  await expect(dialog).toContainText('已导入 1 条')
})

test('batch mapping does not restore deleted rows', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '批量导入' }).click()
  const dialog = page.locator('.demand-import-dialog')
  await expect(dialog).toBeVisible()
  await dialog.locator('.source-paste textarea').fill('填报人\t需求标题\t需求说明\t需求类别\n张三\t保留行\t说明一\t设备\n李四\t删除行\t说明二\t安全')
  await dialog.getByRole('button', { name: '解析粘贴内容' }).click()
  const rows = dialog.locator('.entry-preview-table .el-table__row')
  await expect(rows).toHaveCount(2)
  await expect(dialog.locator('.preview-summary')).toContainText('2 行，已选 2 行')
  const previews = calls.filter((item) => item.type === 'previewEntries').length
  await rows.nth(1).getByRole('button', { name: '删除' }).click()
  await expect(rows).toHaveCount(1)
  await dialog.locator('.import-map .el-collapse-item__header').click()
  await expect(dialog.getByRole('button', { name: '应用映射并重新预览' })).toBeEnabled()
  await dialog.getByRole('button', { name: '应用映射并重新预览' }).click()
  await expect.poll(() => calls.filter((item) => item.type === 'previewEntries').length).toBeGreaterThan(previews)
  await expect(rows).toHaveCount(1)
  await expect(rows.nth(0)).toContainText('保留行')
})

test('handler without collection manage cannot enter or batch import', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'handlerOnly')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.form-heading')).toHaveText('信息化需求征集')
  await expect(page.getByRole('button', { name: '录入' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '批量导入' })).toHaveCount(0)
})

test('assigned admin uses document management and no role grant', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'assigned')
  await page.goto('/demand/home'); await expect(page.getByText('单据管理', { exact: true })).toBeVisible(); await expect(page.getByText('后台管理', { exact: true })).toHaveCount(0)
  await page.goto('/demand/manage'); await expect(page.getByRole('heading', { name: '单据管理' })).toBeVisible()
  await expect(page.getByRole('button', { name: '新建收集单' })).toBeVisible()
  await expect(page.getByRole('button', { name: '平台权限授权' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '后台管理员授权' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '原表单后台' })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: '组织架构' })).toHaveCount(0)
  await expect(page.locator('.admin-form-list .demand-card')).toHaveCount(1)
  await expect(page.locator('.admin-form-list')).toContainText('信息化需求征集')
  await expect(page.locator('.admin-form-list')).not.toContainText('设备改善需求征集')
  let exportUrl = ''
  page.on('request', req => { if (req.url().includes('/demand-api/export/requests')) exportUrl = decodeURIComponent(req.url()) })
  await page.getByText('需求总表与公示审核', { exact: true }).click()
  await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toBeVisible()
  await expect(page.getByRole('button', { name: '进入设备改善需求征集' })).toHaveCount(0)
  await page.getByRole('button', { name: '导出全部' }).click()
  await expect.poll(() => exportUrl).toContain('scope=managed')
  await expect.poll(() => exportUrl).not.toContain('scope=table')
  await page.goto('/demand/admin'); await expect(page).toHaveURL(/\/demand\/home$/)
  await page.goto('/project/my'); await expect(page).toHaveURL(/\/demand\/home$/)
  await page.goto('/manage/user'); await expect(page).toHaveURL(/\/demand\/home$/)
  await page.goto('/project/form/data?key=A'); await expect(page).toHaveURL(/\/demand\/home$/)
})

test('assigned admin designer hides data and statistics', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'assigned')
  await page.goto('/project/form?key=A')
  const menu = page.locator('.custom-el-menu')
  await expect(menu).toContainText('编辑')
  await expect(menu.locator('.el-menu-item').filter({ hasText: '数据' })).toHaveCount(0)
  await expect(menu.locator('.el-menu-item').filter({ hasText: '统计' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '保存至模板中心' })).toHaveCount(0)
})

test('manager document management hides create design and org', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/home'); await expect(page.getByText('单据管理', { exact: true })).toBeVisible(); await expect(page.getByText('后台管理', { exact: true })).toHaveCount(0)
  await page.goto('/demand/manage'); await expect(page.getByRole('heading', { name: '单据管理' })).toBeVisible()
  await expect(page.getByRole('button', { name: '新建收集单' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '设计与发布' })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: '组织架构' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '收集配置' }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: '成员权限' }).first()).toBeVisible()
})

test('permission matrix toggles independent capabilities', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page)
  await mockApi(page, 'all', { permissionUsers: [{ userId: '60', name: '授权人员', capabilities: ['form.manage'] }] })
  await page.goto('/demand/admin'); await page.getByRole('button', { name: '平台权限授权' }).click()
  const drawer = page.locator('.demand-detail-drawer').filter({ hasText: '平台权限授权' })
  await expect(drawer.getByText('单据管理', { exact: true }).first()).toBeVisible()
  await expect(drawer.getByText('用户管理', { exact: true }).first()).toBeVisible()
  const row = drawer.locator('.permission-matrix-row').filter({ hasText: '授权人员' })
  const checks = row.locator('.el-checkbox')
  await expect(checks.nth(0)).toHaveClass(/is-checked/)
  await checks.nth(1).click()
  await row.getByRole('button', { name: '保存' }).click()
  await expect.poll(() => calls.filter(c => c.type === 'savePermissions').length).toBe(1)
  expect(calls.filter(c => c.type === 'savePermissions')[0].body.capabilities).toEqual(['form.manage', 'org'])
  await expect(row.locator('.el-checkbox').nth(1)).toHaveClass(/is-checked/)
  await noOverflow(page)
})

test('user manager uses the user management page and old route redirects', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'orgOnly')
  await page.goto('/demand/home'); await expect(page.getByText('用户管理', { exact: true })).toBeVisible(); await expect(page.getByText('后台管理', { exact: true })).toHaveCount(0)
  await page.goto('/demand/users'); await expect(page.getByRole('heading', { name: '用户管理' })).toBeVisible()
  await page.goto('/manage/user'); await expect(page).toHaveURL(/\/demand\/users$/); await expect(page.getByRole('heading', { name: '用户管理' })).toBeVisible()
})

test('manager sees pending menu and can skip publication in detail', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/home'); await expect(page.getByText('待我处理', { exact: false }).first()).toBeVisible(); await expect(page.getByText('后台管理', { exact: true })).toHaveCount(0)
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: '采纳与实施' })).toBeVisible(); await expect(page.getByRole('heading', { name: '内部公示' })).toBeVisible()
  await page.getByRole('button', { name: '不公示', exact: true }).click(); await page.getByRole('button', { name: '确定', exact: true }).click()
  await expect(page.getByText('已记录为不公示', { exact: true })).toBeVisible()
  expect(calls.filter(c => c.type === 'skip').map(c => c.body.revision)).toEqual([1])
  await expect(page.getByText('该需求已标记为不公示；仍可在此重新发布公示。')).toBeVisible()
})

test('manager publishes the full ticket without an outcome', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager', { pendingDecision: true, noReply: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: '内部公示' })).toBeVisible()
  await expect(page.locator('.el-radio-button').filter({ hasText: '完整工单' }).locator('input')).toBeChecked()
  await page.getByRole('button', { name: '发布公示', exact: true }).click()
  await page.getByRole('button', { name: '确定', exact: true }).click()
  await expect(page.getByText('公示已发布', { exact: true })).toBeVisible()
  expect(calls.filter(c => c.type === 'publish').map(c => c.body.mode)).toEqual(['FULL'])
})
test('brief publication is generated by AI from the whole ticket', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  await page.locator('.el-radio-button').filter({ hasText: '简要公示' }).click()
  const drawer = page.locator('.demand-detail-drawer')
  const field = (label) => drawer.locator('.el-form-item').filter({ hasText: label }).locator('textarea')
  await expect(drawer.locator('.el-form-item').filter({ hasText: '公示标题' }).locator('input')).toHaveValue('AI 简要标题')
  await expect(field('需求摘要')).toHaveValue('AI 摘要')
  await expect(field('正式说明与进展')).toHaveValue('AI 生成的简要正文')
  expect(calls.filter(c => c.type === 'publicationBrief').length).toBe(1)
  await page.getByRole('button', { name: '发布公示', exact: true }).click()
  await page.getByRole('button', { name: '确定', exact: true }).click()
  await expect(page.getByText('公示已发布', { exact: true })).toBeVisible()
  expect(calls.filter(c => c.type === 'publish').map(c => c.body.mode)).toEqual(['BRIEF'])
  expect(calls.filter(c => c.type === 'publish')[0].body.content).toBe('AI 生成的简要正文')
})

test('manager batch assign aggregates partial conflict without toast spam', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager', { failAssignId: 'demand-3' })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.demand-list-desktop th .el-checkbox').first().click(); await expect(page.locator('.demand-batch-bar')).toContainText('已选 2 条')
  await page.getByRole('button', { name: '批量分派', exact: true }).click()
  const dialog = page.locator('.el-dialog').filter({ hasText: '批量分派' }); await expect(dialog).toBeVisible(); await dialog.locator('.el-select').click()
  await page.locator('.el-select-dropdown:visible .el-select-dropdown__item').filter({ hasText: '测试经办人' }).first().click()
  await dialog.getByRole('button', { name: '确认分派' }).click()
  await expect(page.locator('.el-dialog').filter({ hasText: '批量处理结果' })).toContainText('成功 1 条，失败 1 条'); await expect(page.getByText('需求已更新，请刷新后重试')).toBeVisible()
  expect(calls.filter(c => c.type === 'assign').map(c => c.body.revision).sort()).toEqual([1, 5]); expect(calls.filter(c => c.type === 'assign').every(c => c.body.handlerId === '30')).toBeTruthy()
  await expect(page.locator('.el-message--error')).toHaveCount(0)
})

test('manager batch publish skips published rows and batch skip uses per-row revision', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager', { publishedFirst: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.demand-list-desktop th .el-checkbox').first().click(); await page.getByRole('button', { name: '批量公示', exact: true }).click(); await page.getByRole('button', { name: '确定', exact: true }).click()
  await expect(page.getByText('批量公示完成：成功 1 条，跳过 1 条')).toBeVisible(); expect(calls.filter(c => c.type === 'autoPublish').map(c => c.body.revision)).toEqual([5])
  await page.locator('.demand-list-desktop th .el-checkbox').first().click(); await page.getByRole('button', { name: '批量跳过公示', exact: true }).click(); await page.getByRole('button', { name: '确定', exact: true }).click()
  await expect(page.getByText('批量跳过公示完成：成功 1 条，跳过 1 条')).toBeVisible(); expect(calls.filter(c => c.type === 'skip').map(c => c.body.revision)).toEqual([5])
})

test('batch publish includes rows without an outcome', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager', { pendingSecond: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.demand-list-desktop th .el-checkbox').first().click(); await page.getByRole('button', { name: '批量公示', exact: true }).click()
  const box = page.locator('.el-message-box'); await expect(box).toContainText('将公开所选 2 条需求的完整工单')
  await box.getByRole('button', { name: '确定', exact: true }).click()
  await expect(page.getByText('批量公示完成：成功 2 条')).toBeVisible()
  expect(calls.filter((c) => c.type === 'autoPublish').length).toBe(2)
})

test('manager batch outcome applies one result with per-row revision', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.demand-list-desktop th .el-checkbox').first().click(); await page.getByRole('button', { name: '批量更新结果', exact: true }).click()
  const dialog = page.locator('.el-dialog').filter({ hasText: '批量更新结果' }); await dialog.locator('textarea').first().fill('批量采纳说明'); await dialog.getByRole('button', { name: '确认更新' }).click()
  await expect(page.getByText('批量更新结果完成：成功 2 条')).toBeVisible()
  const outcomes = calls.filter(c => c.type === 'outcome'); expect(outcomes.map(c => c.body.revision)).toEqual([1, 5]); expect(outcomes.every(c => c.body.decision === 'ACCEPTED' && c.body.reason === '批量采纳说明')).toBeTruthy()
})

test('member drawer manage checkbox blocks removing the last manager', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'all', { noDeptManager: true })
  let saves = 0; page.on('request', req => { if (req.method() === 'POST' && req.url().includes('/admin/forms/A/members/')) saves++ })
  await page.goto('/demand/admin'); await page.getByRole('button', { name: '成员权限' }).first().click()
  const drawer = page.locator('.demand-detail-drawer'); await expect(drawer.getByText('全选可管理', { exact: true }).first()).toBeVisible(); await expect(drawer.getByRole('columnheader', { name: '管理' })).toBeVisible()
  const memberRow = drawer.locator('.member-grant-table .el-table__row').filter({ hasText: '测试经办人' }).first()
  const manage = memberRow.locator('.el-checkbox').nth(2); await expect(manage).toHaveClass(/is-checked/); await manage.click()
  await drawer.getByRole('button', { name: '一键保存' }).first().click(); await expect(page.getByText('每个收集单至少保留一名有效单据管理员', { exact: true })).toBeVisible(); expect(saves).toBe(0)
})
test('admin member removal asks confirmation and removes the row', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin'); await page.getByRole('button', { name: '成员权限' }).first().click()
  const drawer = page.locator('.demand-detail-drawer'); const table = drawer.locator('.member-grant-table')
  const memberRow = table.locator('.el-table__row').filter({ hasText: '测试经办人' }).first()
  await memberRow.getByRole('button', { name: '移除' }).click()
  await expect(page.getByText('移除成员授权', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '确认移除' }).click()
  await expect(page.getByText('成员授权已移除', { exact: true })).toBeVisible()
  expect(calls.find(c => c.type === 'removeMember' && c.memberId === '30')).toBeTruthy()
  await expect(table.getByText('测试经办人', { exact: true })).toHaveCount(0)
})
test('admin member removal keeps the last manager', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'all', { noDeptManager: true, failRemoveMember: true })
  await page.goto('/demand/admin'); await page.getByRole('button', { name: '成员权限' }).first().click()
  const drawer = page.locator('.demand-detail-drawer'); const table = drawer.locator('.member-grant-table')
  const memberRow = table.locator('.el-table__row').filter({ hasText: '测试经办人' }).first()
  await memberRow.getByRole('button', { name: '移除' }).click(); await page.getByRole('button', { name: '确认移除' }).click()
  await expect(page.getByText('每个收集单至少保留一名有效单据管理员', { exact: true })).toBeVisible()
  await expect(memberRow).toBeVisible()
})

test('manager deletes a demand from the admin table', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin'); await page.getByText('需求总表与公示审核', { exact: true }).click(); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const row = page.locator('.demand-list-desktop tr').filter({ hasText: '优化设备维护记录查询' })
  await row.getByRole('button', { name: '删除' }).click()
  const box = page.locator('.el-message-box'); await expect(box).toContainText('原答卷仍保留在原表单数据中')
  await box.getByRole('button', { name: '确认删除' }).click()
  await expect(page.getByText('需求已删除', { exact: true })).toBeVisible()
  expect(calls.filter((c) => c.type === 'deleteDemand').map((c) => ({ id: c.id, revision: c.body.revision }))).toEqual([{ id: 'demand-1', revision: 1 }])
})

test('manager deletes a demand from the mobile admin card', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin'); await page.getByText('需求总表与公示审核', { exact: true }).click(); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const card = page.locator('.demand-list-mobile .demand-card').filter({ hasText: '优化设备维护记录查询' })
  await card.getByRole('button', { name: '删除' }).click()
  await page.locator('.el-message-box').getByRole('button', { name: '确认删除' }).click()
  await expect(page.getByText('需求已删除', { exact: true })).toBeVisible()
  expect(calls.some((c) => c.type === 'deleteDemand' && c.id === 'demand-1')).toBeTruthy()
})

test('small screens keep export available and hide batch controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await expect(page.getByRole('button', { name: '导出 Excel' })).toBeVisible(); await expect(page.locator('.demand-batch-bar')).toHaveCount(0); await noOverflow(page)
  await page.setViewportSize({ width: 320, height: 740 }); await noOverflow(page); await page.screenshot({ path: 'test-results/mobile-pending-export-320.png', fullPage: true, animations: 'disabled' })
})

test('export failure shows one message and does not download', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager', { exportError: true })
  let downloads = 0; page.on('download', () => downloads++)
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '导出 Excel' }).click()
  await expect(page.getByText('导出数据超过上限', { exact: true })).toBeVisible(); await page.waitForTimeout(300); expect(downloads).toBe(0)
})

test('admin collection cards use unified cover, status and more menu', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'all', { voidedKey: 'B' })
  await page.goto('/demand/admin'); await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible()
  const grid = page.locator('.admin-form-list')
  await expect(grid.locator('.demand-card')).toHaveCount(2)
  const card = grid.locator('.demand-card').first()
  await expect(card.locator('.demand-card-cover')).toHaveCSS('height', '110px')
  await expect(card.locator('.demand-card-type')).toHaveText('需求收集')
  await expect(card.locator('.demand-card-action.is-primary')).toHaveText('设计与发布')
  await expect(card.locator('.demand-card-action.is-secondary')).toHaveCount(3)
  await expect(card.locator('.demand-card-action.is-secondary')).toHaveText(['收集配置', '成员权限', '显示列设置'])
  await expect(card.locator('.demand-card-status.is-live')).toContainText('已开放')
  await expect(page.locator('.demand-pill.is-active')).toHaveText('全部')
  await page.getByRole('button', { name: '已作废' }).click()
  await expect(grid.locator('.demand-card')).toHaveCount(1)
  await expect(grid.locator('.demand-card-status.is-voided')).toContainText('已停止')
  await expect(grid.locator('.demand-card').first()).toContainText('已作废')
  await page.getByRole('button', { name: '全部' }).click()
  await grid.locator('.demand-card').first().getByRole('button', { name: '更多操作' }).click()
  const menu = page.locator('.demand-card-more-menu:visible')
  await expect(menu.getByRole('menuitem', { name: '作废', exact: true })).toBeVisible()
  const menuGeometry = await page.evaluate(() => {
    const menuEl = [...document.querySelectorAll('.demand-card-more-menu')].find((el) => el.getBoundingClientRect().width > 0)
    const menuRect = menuEl.getBoundingClientRect()
    return { menu: menuRect.toJSON(), items: [...menuEl.querySelectorAll('.el-dropdown-menu__item')].map((item) => ({ text: item.textContent.trim(), rect: item.getBoundingClientRect().toJSON(), borderTop: getComputedStyle(item).borderTopWidth })) }
  })
  menuGeometry.items.forEach((item) => {
    expect(item.rect.left).toBeGreaterThanOrEqual(menuGeometry.menu.left); expect(item.rect.right).toBeLessThanOrEqual(menuGeometry.menu.right + 1); expect(item.rect.bottom).toBeLessThanOrEqual(menuGeometry.menu.bottom + 1)
  })
  expect(menuGeometry.items.map((item) => item.text)).toEqual(['作废', '删除'])
  expect(Math.abs(menuGeometry.items[0].rect.left - menuGeometry.items[1].rect.left)).toBeLessThan(1)
  expect(menuGeometry.items[1].borderTop).toBe('1px')
  const box = await menu.boundingBox(); const width = page.viewportSize().width
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width)
  await page.screenshot({ path: 'test-results/admin-card-menu-open-1024.png', fullPage: true, animations: 'disabled' })
  await page.keyboard.press('Escape')
  await page.locator('.demand-main').evaluate((el) => { el.scrollTop = 0 })
  await page.evaluate(() => document.activeElement && document.activeElement.blur())
  await page.screenshot({ path: 'test-results/admin-cards-1024.png', fullPage: true, animations: 'disabled' })
  await noOverflow(page); await noInnerOverflow(page)
})

test('collection cards use unified cover and status pills', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await login(page); await mockApi(page)
  await page.goto('/demand/forms'); await expect(page.getByRole('heading', { name: '需求收集' })).toBeVisible()
  const cards = page.locator('.collection-grid .demand-card')
  await expect(cards).toHaveCount(2)
  await expect(cards.first().locator('.demand-card-cover')).toHaveCSS('height', '96px')
  await expect(cards.first().locator('.demand-card-type')).toHaveText('需求收集')
  await expect(cards.first().locator('.demand-card-status.is-live')).toContainText('收集中')
  await expect(page.locator('.demand-pill-group .demand-pill')).toHaveCount(3)
  await page.getByRole('button', { name: '已截止' }).click()
  await expect(cards).toHaveCount(0)
  await page.getByRole('button', { name: '全部' }).click()
  await page.screenshot({ path: 'test-results/collection-cards-390.png', fullPage: true, animations: 'disabled' })
  await noOverflow(page); await noInnerOverflow(page)
})

test('collection card title opens the form', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/forms')
  await page.locator('.collection-grid .demand-card-title').filter({ hasText: '信息化需求征集' }).click()
  await expect(page).toHaveURL(/\/s\/A$/)
  await expect(page.getByText('填报方式')).toBeVisible()
})

test('user management page maintains departments and user cards', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/users'); await expect(page.getByRole('heading', { name: '用户管理' })).toBeVisible()
  const panel = page.locator('.org-structure')
  await expect(panel.locator('.org-tree')).toContainText('技术部')
  await expect(panel.locator('.org-tree')).toContainText('研发组')
  await panel.getByRole('button', { name: '新增部门' }).click()
  await page.getByPlaceholder('请输入部门名称').fill('质量部')
  await page.locator('.el-dialog:visible').getByRole('button', { name: '保存' }).click()
  await expect(panel.locator('.org-tree')).toContainText('质量部')
  expect(calls.some((call) => call.type === 'createDepartment' && call.body.name === '质量部')).toBeTruthy()
  await panel.getByRole('button', { name: '按用户' }).click()
  const card = panel.locator('.org-user-card').filter({ hasText: '测试经办人' })
  await expect(card).toContainText('研发组')
  await card.getByRole('button', { name: '编辑部门' }).click()
  const dialog = page.locator('.el-dialog:visible')
  await dialog.locator('.el-tree-node__content').filter({ hasText: '技术部' }).locator('.el-checkbox').click()
  await dialog.getByRole('button', { name: '保存' }).click()
  await expect.poll(() => calls.find((call) => call.type === 'setUserDepartments')).toBeTruthy()
  await noOverflow(page)
})

test('user management page sets and shows department leader', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/users'); await expect(page.getByRole('heading', { name: '用户管理' })).toBeVisible()
  const panel = page.locator('.org-structure')
  const deptRow = panel.locator('.org-tree-row').filter({ hasText: '技术部' }).first()
  await deptRow.locator('.org-tree-name').click()
  await expect(deptRow.getByRole('button', { name: '编辑' })).toBeVisible()
  await deptRow.getByRole('button', { name: '编辑' }).click()
  const dialog = page.locator('.el-dialog:visible')
  await dialog.locator('.el-select').first().click()
  await page.locator('.el-select-dropdown:visible .el-select-dropdown__item').filter({ hasText: '测试经办人' }).first().click()
  await dialog.getByRole('button', { name: '保存' }).click()
  await expect.poll(() => calls.find((call) => call.type === 'updateDepartment')).toBeTruthy()
  expect(calls.find((call) => call.type === 'updateDepartment').body.leaderId).toBe('30')
  await expect(panel.locator('.org-tree')).toContainText('主管 测试经办人')
  await expect(panel.locator('.org-member-panel .org-panel-head')).toContainText('主管：测试经办人')
  await noOverflow(page)
  await noTreeRowOverflow(page)
})

test('department leaders support multiple selection and display', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/users'); await expect(page.getByRole('heading', { name: '用户管理' })).toBeVisible()
  const panel = page.locator('.org-structure')
  const deptRow = panel.locator('.org-tree-row').filter({ hasText: '技术部' }).first()
  await deptRow.locator('.org-tree-name').click()
  await expect(deptRow.getByRole('button', { name: '编辑' })).toBeVisible()
  await deptRow.getByRole('button', { name: '编辑' }).click()
  const dialog = page.locator('.el-dialog:visible')
  const leaderSelect = dialog.locator('.el-form-item').filter({ hasText: '部门主管' }).locator('.el-select')
  await leaderSelect.click()
  const dropdown = page.locator('.el-select-dropdown:visible')
  await dropdown.locator('.el-select-dropdown__item').filter({ hasText: '测试经办人' }).first().click()
  await dropdown.locator('.el-select-dropdown__item').filter({ hasText: '新增成员' }).first().click()
  await dialog.getByRole('button', { name: '保存' }).click()
  await expect.poll(() => calls.find((call) => call.type === 'updateDepartment')).toBeTruthy()
  const call = calls.find((item) => item.type === 'updateDepartment')
  expect(call.body.leaderIds).toEqual(expect.arrayContaining(['30', '31']))
  expect(call.body.leaderId).toBe('30')
  await expect(panel.locator('.org-tree')).toContainText('主管 测试经办人 等2人')
  await expect(panel.locator('.org-member-panel .org-panel-head')).toContainText('主管：测试经办人 等2人')
  await noOverflow(page)
  await noTreeRowOverflow(page)
})

test('department row actions expand on the selected row without hover', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/users')
  const panel = page.locator('.org-structure')
  const nestedRow = panel.locator('.org-tree-row').filter({ hasText: '研发组' }).first()
  await expect(nestedRow.getByRole('button', { name: '编辑' })).toBeHidden()
  await nestedRow.locator('.org-tree-name').click()
  await expect(nestedRow.getByRole('button', { name: '添加下级' })).toBeVisible()
  await expect(nestedRow.getByRole('button', { name: '编辑' })).toBeVisible()
  await expect(nestedRow.getByRole('button', { name: '删除' })).toBeVisible()
  await expect(panel.locator('.org-tree-row').filter({ hasText: '技术部' }).first().getByRole('button', { name: '编辑' })).toBeHidden()
  await noTreeRowOverflow(page)
  const actionsInside = await page.evaluate(() => {
    const side = document.querySelector('.org-dept-panel').getBoundingClientRect()
    const actions = document.querySelector('.org-tree-row.is-active .org-tree-actions').getBoundingClientRect()
    return actions.right <= side.right - 11
  })
  expect(actionsInside).toBeTruthy()
  await noOverflow(page)
  await page.screenshot({ path: 'test-results/users-actions-1024.png', fullPage: true, animations: 'disabled' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  const mobilePanel = page.locator('.org-structure')
  const mobileRow = mobilePanel.locator('.org-tree-row').filter({ hasText: '研发组' }).first()
  await mobileRow.locator('.org-tree-name').click()
  await expect(mobileRow.getByRole('button', { name: '编辑' })).toBeVisible()
  await noTreeRowOverflow(page)
  await noOverflow(page)
  await page.screenshot({ path: 'test-results/users-actions-390.png', fullPage: true, animations: 'disabled' })
})

test('opening the designer does not inject the department field', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin'); await page.getByRole('button', { name: '设计与发布' }).first().click()
  await expect(page).toHaveURL(/\/project\/form\?key=A/)
  expect(calls.some((call) => call.type === 'ensureDeptField')).toBeFalsy()
})

test('admin more menu stays within 320px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin')
  await page.locator('.admin-form-list .demand-card').first().getByRole('button', { name: '更多操作' }).click()
  const menu = page.locator('.demand-card-more-menu:visible')
  await expect(menu).toBeVisible()
  const box = await menu.boundingBox(); expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(320)
  await page.keyboard.press('Escape')
  await page.locator('.demand-main').evaluate((el) => { el.scrollTop = 0 })
  await page.evaluate(() => document.activeElement && document.activeElement.blur())
  await page.screenshot({ path: 'test-results/admin-card-menu-320.png', fullPage: true, animations: 'disabled' })
  await noOverflow(page); await noInnerOverflow(page)
})

test('demand tables use unified header and row skin', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const table = page.locator('.demand-list-desktop').first()
  await expect(table).toBeVisible()
  const th = table.locator('th').first()
  await expect(th).toHaveCSS('background-color', 'rgb(252, 253, 254)')
  await expect(th).toHaveCSS('color', 'rgb(31, 35, 41)')
  await expect(th).toHaveCSS('font-weight', '700')
  await expect(table.locator('td').first()).toHaveCSS('border-bottom-color', 'rgb(241, 242, 245)')
  await page.screenshot({ path: 'test-results/demand-table-1024.png', fullPage: true, animations: 'disabled' })
})

test('submitter can follow up and sees the follow-up in timeline', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'all', { canViewTable: false, canFollowUp: true })
  await page.goto('/demand/mine'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.getByRole('heading', { name: '追问经办人' })).toBeVisible()
  await expect(drawer.getByRole('button', { name: '发布回复', exact: true })).toHaveCount(0)
  await expect(drawer.getByRole('heading', { name: '采纳与实施' })).toHaveCount(0)
  await drawer.getByPlaceholder('补充说明或追问内容').fill('请问预计什么时候可以完成？')
  await drawer.getByRole('button', { name: '提交追问' }).click()
  await expect(page.getByText('追问已提交', { exact: true })).toBeVisible()
  await expect(drawer.getByText('填报者追问', { exact: true })).toBeVisible()
  await expect(drawer.getByText('请问预计什么时候可以完成？', { exact: true })).toBeVisible()
  await expect(drawer.getByText('已提交追问，等待经办人回复。', { exact: true })).toBeVisible()
  const sent = calls.find((call) => call.type === 'followUp')
  expect(sent && sent.id).toBe('demand-1')
  expect(sent && sent.body.content).toBe('请问预计什么时候可以完成？')
  await noOverflow(page)
})

test('staff sees follow-up tag and notice, reply clears the notice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await login(page); await mockApi(page, 'all', { followupPending: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.demand-list-mobile .demand-card').first().getByText('追问', { exact: true })).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 900 }); await page.reload()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const listRow = page.locator('.demand-list-desktop .request-title').filter({ hasText: '优化设备维护记录查询' })
  await expect(listRow.getByText('追问', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.getByText('填报者已追问，请发布正式回复', { exact: true })).toBeVisible()
  await drawer.getByPlaceholder('发布后填报者即可查看').fill('已收到追问，预计本周完成。')
  await drawer.getByRole('button', { name: '发布回复', exact: true }).click()
  await expect(page.getByText('回复已发布', { exact: true })).toBeVisible()
  await expect(drawer.getByText('填报者已追问，请发布正式回复', { exact: true })).toHaveCount(0)
  await expect(drawer.getByText('已收到追问，预计本周完成。', { exact: true })).toBeVisible()
  await noOverflow(page)
})

test('non-owner cannot follow up or reply', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'all', { canViewTable: false })
  await page.goto('/demand/mine'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.getByText('已完成初步评估，目前正在实施。')).toBeVisible()
  await expect(drawer.getByRole('heading', { name: '追问经办人' })).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: '提交追问' })).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: '发布回复', exact: true })).toHaveCount(0)
})

test('detail feed explains empty state and exposes note composer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'all', { noReply: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.getByText('暂无回复、备注或操作记录。', { exact: true })).toBeVisible()
  await drawer.getByText('内部备注（仅内部可见）', { exact: true }).click()
  await expect(drawer.getByRole('heading', { name: '添加内部备注' })).toBeVisible()
  await expect(drawer.getByPlaceholder('仅管理人员可见')).toBeVisible()
  await drawer.getByPlaceholder('仅管理人员可见').fill('合成内部备注')
  await drawer.getByRole('button', { name: '保存内部备注', exact: true }).click()
  await expect(page.getByText('内部备注已保存', { exact: true })).toBeVisible()
  await expect(drawer.getByText('合成内部备注', { exact: true })).toBeVisible()
  await expect(drawer.getByText('内部备注', { exact: true })).toBeVisible()
  await expect(drawer.getByText('仅内部', { exact: true })).toBeVisible()
  await drawer.getByText('正式回复（选填，填报者可见）', { exact: true }).click()
  await expect(drawer.getByRole('button', { name: '发布回复', exact: true })).toBeVisible()
})

test('publication defaults to the full ticket without a snapshot form', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page)
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.locator('.el-radio-button').filter({ hasText: '完整工单' }).locator('input')).toBeChecked()
  await expect(drawer.locator('.el-form-item').filter({ hasText: '公示标题' })).toHaveCount(0)
  await expect(drawer.getByText('发布后，所有可查看该收集单的登录人员都能在「需求公示」中打开这张工单；内部备注、草稿与操作记录不会公开。未处理完也可以发布。', { exact: true })).toBeVisible()
})

test('detail action rows align right without overflow at 1024 and 320', async ({ page }) => {
  const measure = (drawer) => drawer.locator('.detail-actions').evaluateAll((els) => els.map((el) => {
    const box = el.getBoundingClientRect()
    const buttons = [...el.querySelectorAll('button')]
    const last = buttons[buttons.length - 1].getBoundingClientRect()
    const style = getComputedStyle(el)
    return { justify: style.justifyContent, gap: style.columnGap, delta: box.right - last.right, margins: buttons.slice(1).map((button) => getComputedStyle(button).marginLeft) }
  }))
  const check = (actions) => {
    expect(actions.length).toBe(4)
    actions.forEach((action) => {
      expect(['flex-end', 'flow-end']).toContain(action.justify)
      expect(action.gap).toBe('12px')
      expect(Math.abs(action.delta)).toBeLessThanOrEqual(1)
      action.margins.forEach((margin) => expect(margin).toBe('0px'))
    })
  }
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'all', { followupPending: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.locator('.demand-list-desktop .el-table__row').first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.getByRole('heading', { name: '采纳与实施' })).toBeVisible()
  check(await measure(drawer)); await noOverflow(page)
  await page.setViewportSize({ width: 320, height: 740 }); await page.reload()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.demand-list-mobile .demand-card').first().getByText('追问', { exact: true })).toBeVisible()
  await page.locator('.demand-list-mobile').getByRole('button', { name: '查看', exact: true }).first().click()
  await expect(drawer.getByRole('heading', { name: '采纳与实施' })).toBeVisible()
  check(await measure(drawer)); await noOverflow(page)
  await drawer.screenshot({ path: 'test-results/detail-actions-320.png', animations: 'disabled' })
})

// 品牌回归同时覆盖旧缓存与配置异步返回，防止标题恢复成旧名称。
test('collect-only detail hides all handling and shows notice', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager', { collectOnly: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.getByText('该收集单仅收集信息，无需回复、采纳或公示。', { exact: true })).toBeVisible()
  await expect(drawer.getByText('只收集', { exact: true })).toBeVisible()
  await expect(drawer.getByText('采纳，已安排实施。', { exact: true })).toHaveCount(0)
  await expect(drawer.getByRole('heading', { name: '追问经办人' })).toHaveCount(0)
  await expect(drawer.getByRole('heading', { name: '采纳与实施' })).toHaveCount(0)
  await expect(drawer.getByRole('heading', { name: '经办分派' })).toHaveCount(0)
  await expect(drawer.getByRole('heading', { name: '内部公示' })).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: '发布回复' })).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: '发布处理结果' })).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: '发布公示', exact: true })).toHaveCount(0)
})

test('collect-only read reloads the pending list', async ({ page }) => {
  await login(page); await mockApi(page, 'manager', { collectOnly: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const before = calls.filter((c) => c.type === 'listRequests' && c.formKey === 'A').length
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  await expect.poll(() => calls.filter((c) => c.type === 'listRequests' && c.formKey === 'A').length).toBeGreaterThan(before)
})

test('collect-only pending hides batch controls and outcome filters', async ({ page }) => {
  await login(page); await mockApi(page, 'manager', { collectOnly: true })
  await page.goto('/demand/pending')
  const overview = page.locator('.form-card').filter({ hasText: '信息化需求征集' })
  await expect(overview.getByText('未读 1', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.getByPlaceholder('采纳结果')).toHaveCount(0)
  await expect(page.getByPlaceholder('实施进度')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '批量分派' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '批量公示' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '批量更新结果' })).toHaveCount(0)
  await expect(page.locator('.demand-list-desktop .request-title').filter({ hasText: '只收集' }).first()).toBeVisible()
  await expect(page.locator('.demand-list-desktop .request-title').filter({ hasText: '未读' }).first()).toBeVisible()
})

test('admin collect-only row shows unread and clears after read', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'all', { collectOnly: true })
  await page.goto('/demand/admin'); await page.getByText('需求总表与公示审核', { exact: true }).click(); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const row = page.locator('.demand-list-desktop tr').filter({ hasText: '优化设备维护记录查询' })
  await expect(row.getByText('未读', { exact: true })).toBeVisible()
  await expect(row.getByText('只收集', { exact: true }).first()).toBeVisible()
  await row.getByRole('button', { name: '查看', exact: true }).click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.getByText('该收集单仅收集信息，无需回复、采纳或公示。', { exact: true })).toBeVisible()
  await drawer.getByRole('button', { name: 'close 需求详情 · REQ-20261113-TEST001' }).click()
  await expect(row.getByText('未读', { exact: true })).toHaveCount(0)
})

test('collect-only mobile pending shows unread tag', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await login(page); await mockApi(page, 'manager', { collectOnly: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const card = page.locator('.demand-list-mobile .demand-card').filter({ hasText: '优化设备维护记录查询' })
  await expect(card.getByText('未读', { exact: true })).toBeVisible()
  await expect(card.getByText('只收集', { exact: true })).toBeVisible()
})

test('admin collection config saves collect-only mode', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin'); await page.getByRole('button', { name: '收集配置' }).first().click()
  const drawer = page.locator('.el-drawer').filter({ hasText: '只收集' })
  const toggle = drawer.locator('.el-form-item').filter({ hasText: '只收集' }).locator('.el-switch')
  await expect(toggle).toBeVisible(); await toggle.click()
  await drawer.getByRole('button', { name: '保存配置' }).click()
  await expect(page.getByText('配置已保存', { exact: true }).first()).toBeVisible()
  const saved = calls.find((c) => c.type === 'configure' && c.key === 'A')
  expect(saved.body.collectOnly).toBe(true)
})

test('restricted collection shows only-collect tag and view action without fill', async ({ page }) => {
  await login(page); await mockApi(page, 'all')
  forms[0].collectOnly = true; forms[0].visibility = 'SELECTED'; forms[0].canFill = false
  await page.goto('/demand/home')
  const card = page.locator('.collection-grid .demand-card').filter({ hasText: '信息化需求征集' })
  await expect(card.getByText('只收集', { exact: true })).toBeVisible()
  await expect(card.getByText('指定人员', { exact: true })).toBeVisible()
  await expect(card.getByRole('button', { name: '查看需求' })).toBeVisible()
  await expect(card.getByRole('button', { name: '填写', exact: true })).toHaveCount(0)
  await card.getByRole('button', { name: '查看需求' }).click()
  await expect(page).toHaveURL(/\/demand\/pending$/)
  await expect(page.getByRole('heading', { name: '待我处理', exact: true })).toBeVisible()
})

test('company branding replaces cached defaults and supports custom names', async ({ page }) => {
  await mockApi(page)
  await page.addInitScript(() => localStorage.setItem('systemConfig', JSON.stringify({systemName:'Tduck填鸭表单'})))
  await page.route(/\/public\/systemInfoConfig(?:\?|$)/, route => route.fulfill({contentType:'application/json', body:JSON.stringify({code:200,data:JSON.stringify({systemName:'Tduck填鸭表单'})})}))
  await page.goto('/login/entry')
  await expect(page.getByRole('heading', {name:'瑞玛问卷系统',exact:true})).toBeVisible()
  await expect(page).toHaveTitle(/瑞玛问卷系统/)
  await expect(page.locator('body')).not.toContainText(/Tduck|填鸭/i)
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href','/favicon.ico?v=20261114')
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href','/apple-touch-icon.png?v=20261114')
  const logo = page.getByAltText('瑞玛公司标志'); await expect(logo).toBeVisible()
  expect(await logo.evaluate(img => img.complete && img.naturalWidth > 0)).toBeTruthy()
  await page.route(/\/public\/systemInfoConfig(?:\?|$)/, route => route.fulfill({contentType:'application/json', body:JSON.stringify({code:200,data:JSON.stringify({systemName:'设备改善问卷'})})}))
  await page.reload(); await expect(page).toHaveTitle(/设备改善问卷/)
  await page.goto('/missing/deep/page'); await expect(page.getByText('404',{exact:true}).first()).toBeVisible(); await expect(page.locator('.footer-text')).toHaveText('瑞玛问卷系统')
})

test('header bell shows notice unread and opens message center', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 }); await login(page); await mockApi(page)
  await page.goto('/demand/home')
  const bell = page.locator('.header-notice button')
  await expect(bell).toHaveAttribute('aria-label', /消息中心，未读 2/)
  await bell.click()
  await expect(page).toHaveURL(/\/demand\/messages$/)
  await expect(page.getByRole('heading', { name: '消息中心', exact: true })).toBeVisible()
  await expect(page.getByText('新公示：设备维护记录查询优化', { exact: true })).toBeVisible()
  await expect(page.locator('.demand-toolbar .el-radio-button.is-active')).toContainText('未读')
  await expect(page.locator('.notice-row')).toHaveCount(2)
  await page.locator('.demand-toolbar .el-radio-button').filter({ hasText: '全部' }).click()
  await expect(page.locator('.notice-row')).toHaveCount(3)
  await noOverflow(page)
})

test('message center is a top-level item immediately after home', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/home')
  const topItems = page.locator('.demand-sidebar .el-menu > .el-menu-item')
  await expect(topItems.nth(0)).toContainText('首页')
  await expect(topItems.nth(1)).toContainText('消息中心')
  await expect(
    page.locator('.demand-sidebar .el-submenu .el-menu-item').filter({ hasText: '消息中心' })
  ).toHaveCount(0)
  await noOverflow(page)

  await page.setViewportSize({ width: 390, height: 844 }); await page.reload()
  await page.getByRole('button', { name: '打开导航菜单' }).click()
  const mobileTopItems = page.locator('.demand-sidebar .el-menu > .el-menu-item')
  await expect(mobileTopItems.nth(0)).toContainText('首页')
  await expect(mobileTopItems.nth(1)).toContainText('消息中心')
  await noOverflow(page)
})

test('message center marks single notice read and supports read all', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/messages')
  await page.locator('.notice-row').filter({ hasText: '您的需求有新回复' }).click()
  await expect(page).toHaveURL(/\/demand\/mine\?id=demand-1/)
  await expect(page.locator('.demand-detail-drawer')).toBeVisible()
  expect(calls.some(c => c.type === 'readNotice' && c.id === 'notice-2')).toBeTruthy()
  await page.goto('/demand/messages')
  await page.getByRole('button', { name: '全部已读' }).click()
  await expect(page.locator('.notice-row.is-unread')).toHaveCount(0)
  expect(calls.some(c => c.type === 'readAllNotices')).toBeTruthy()
  await noOverflow(page)
})

test('message center filters by unread and kind', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/messages')
  await page.locator('.demand-toolbar .el-radio-button').filter({ hasText: '未读' }).click()
  await expect(page.locator('.notice-row')).toHaveCount(2)
  await page.locator('.demand-toolbar .el-select').click()
  await page.locator('.el-select-dropdown__item').filter({ hasText: '正式回复' }).click()
  await expect(page.locator('.notice-row')).toHaveCount(1)
  await expect(page.getByText('您的需求有新回复', { exact: true })).toBeVisible()
})

test('message center shows multi-line new demand content', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page)
  await mockApi(page)
  await page.route('**/demand-api/notices*', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname !== '/demand-api/notices') return route.fallback()
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        code: 200,
        msg: null,
        data: {
          rows: [{
            id: 'notice-multi',
            kind: 'NEW_DEMAND',
            formKey: 'A',
            demandId: 'demand-1',
            publicationId: null,
            title: '有新的需求待处理',
            content: '单据：员工满意度与体验反馈调查\n填报人：王浩 · 部门：总部 / 技术部\n时间：2026-11-26 19:40',
            unread: true,
            createTime: '2026-11-26 19:40:00'
          }],
          total: 1,
          page: 1,
          size: 20,
          unread: 1
        }
      })
    })
  })
  await page.goto('/demand/messages')
  const content = page.locator('.notice-content').first()
  await expect(content).toContainText('单据：员工满意度与体验反馈调查')
  await expect(content).toContainText('时间：2026-11-26 19:40')
  const metrics = await content.evaluate((el) => {
    const style = getComputedStyle(el)
    return {
      whiteSpace: style.whiteSpace,
      lines: Math.round(el.getBoundingClientRect().height / parseFloat(style.lineHeight))
    }
  })
  expect(metrics.whiteSpace).toBe('pre-line')
  expect(metrics.lines).toBeGreaterThanOrEqual(3)
  await noOverflow(page)
})

test('admin round config and unified member required save', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 }); await login(page); await mockApi(page, 'all', { required: true, noMemberFill: true })
  await page.goto('/demand/admin'); await page.getByRole('button', { name: '收集配置' }).first().click()
  const drawer = page.locator('.el-drawer').filter({ hasText: '轮次模式' })
  await expect(drawer.getByText('不启用轮次', { exact: true })).toBeVisible()
  await expect(drawer.getByText('本轮截止期限', { exact: true })).toHaveCount(0)
  await expect(drawer.getByText('不提醒', { exact: true })).toBeVisible()
  await drawer.getByRole('button', { name: '保存配置' }).click()
  await expect(page.getByText('配置已保存', { exact: true }).first()).toBeVisible()
  const saved = calls.find(c => c.type === 'configure' && c.key === 'A')
  expect(saved.body.roundMode).toBe('SINGLE')
  expect(saved.body.roundDay).toBe(null)

  await page.getByRole('button', { name: '收集配置' }).first().click()
  const periodic = page.locator('.el-drawer').filter({ hasText: '轮次模式' })
  await periodic.locator('.el-radio').filter({ hasText: '周期' }).first().click()
  await periodic.locator('.el-radio').filter({ hasText: '每月' }).first().click()
  await expect(
    periodic.locator('.el-radio.is-checked').filter({ hasText: '不指定（沿用原周期）' })
  ).toBeVisible()
  await periodic.locator('.el-radio').filter({ hasText: '从周期结束倒数' }).first().click()
  await periodic.getByRole('button', { name: '保存配置' }).click()
  await expect(page.getByText('配置已保存', { exact: true }).first()).toBeVisible()
  const periodicSaved = calls.filter(c => c.type === 'configure' && c.key === 'A').pop()
  expect(periodicSaved.body.roundMode).toBe('PERIODIC')
  expect(periodicSaved.body.roundPeriod).toBe('MONTH')
  expect(periodicSaved.body.roundDay).toBe(-1)

  await page.getByRole('button', { name: '成员权限' }).first().click()
  const members = page.locator('.el-drawer').filter({ hasText: '成员与权限' })
  await expect(members.getByText('全选必填', { exact: true })).toBeVisible()
  const row = members.locator('.member-grant-table .el-table__row').filter({ hasText: '测试经办人' }).first()
  const fill = row.locator('.el-checkbox').nth(0)
  await expect(fill).not.toHaveClass(/is-checked/)
  await row.locator('.el-checkbox').nth(3).click()
  await expect(fill).toHaveClass(/is-checked/)
  await expect(fill.locator('input')).toBeDisabled()
  await members.getByRole('button', { name: '一键保存' }).click()
  await expect(page.getByText('成员与部门权限已保存', { exact: true })).toBeVisible()
  const memberSaved = calls.find(c => c.type === 'member' && String(c.memberId) === '30' && c.body.required)
  expect(memberSaved).toBeTruthy()
  expect(memberSaved.body.canFill).toBe(true)
  await members.locator('.member-required-head .el-checkbox').first().click()
  await expect.poll(() => calls.some(c => c.type === 'saveRequiredMembers' && c.body.requireMembers)).toBe(true)
  await noOverflow(page)
})

test('admin bulk required also selects and locks member fill', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 }); await login(page); await mockApi(page, 'all', { required: true, noMemberFill: true })
  await page.goto('/demand/admin')
  await page.getByRole('button', { name: '成员权限' }).first().click()
  const members = page.locator('.el-drawer').filter({ hasText: '成员与权限' })
  await expect(members.getByText('全选必填', { exact: true })).toBeVisible()
  const row = members.locator('.member-grant-table .el-table__row').filter({ hasText: '测试经办人' }).first()
  const fill = row.locator('.el-checkbox').nth(0)
  await expect(fill).not.toHaveClass(/is-checked/)
  await members.locator('.member-bulk-bar .el-checkbox').filter({ hasText: '全选必填' }).click()
  await expect(fill).toHaveClass(/is-checked/)
  await expect(fill.locator('input')).toBeDisabled()
  await members.getByRole('button', { name: '一键保存' }).click()
  await expect(page.getByText('成员与部门权限已保存', { exact: true })).toBeVisible()
  const memberSaved = calls.find(c => c.type === 'member' && String(c.memberId) === '30' && c.body.required)
  expect(memberSaved).toBeTruthy()
  expect(memberSaved.body.canFill).toBe(true)
  await noOverflow(page)
})

test('admin member drawer fits narrow screens with card flags', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 }); await login(page); await mockApi(page, 'all', { required: true })
  await page.goto('/demand/admin')
  await page.getByRole('button', { name: '成员权限' }).first().click()
  const members = page.locator('.el-drawer').filter({ hasText: '成员与权限' })
  const row = members.locator('.member-grant-table .el-table__row').filter({ hasText: '测试经办人' }).first()
  await expect(row.locator('.member-grant-flags')).toBeVisible()
  await expect(row.locator('.member-grant-flags .el-checkbox')).toHaveCount(4)
  await expect(row.locator('.member-grant-flags .el-checkbox').filter({ hasText: '必填' })).toBeVisible()
  await noOverflow(page)
  await page.setViewportSize({ width: 1024, height: 768 }); await page.reload()
  await page.getByRole('button', { name: '成员权限' }).first().click()
  const desktop = page.locator('.el-drawer').filter({ hasText: '成员与权限' })
  await expect(desktop.locator('.member-grant-table')).toBeVisible()
  await expect(desktop.locator('.member-grant-flags')).toHaveCount(0)
  await expect(desktop.getByRole('button', { name: '移除' }).first()).toBeVisible()
  await noOverflow(page)
})

test('home card shows required state and round deadline', async ({ page }) => {
  await login(page); await mockApi(page, 'all', { required: true })
  await page.goto('/demand/home')
  const card = page.locator('.collection-grid .demand-card').filter({ hasText: '信息化需求征集' })
  await expect(card.getByText('本人必填', { exact: true })).toBeVisible()
  await expect(card.getByText('未提交', { exact: true })).toBeVisible()
  await expect(card.getByText(/截止：2026-12-31/)).toBeVisible()
  await expect(card.getByText('匿名提交不计入必填完成', { exact: true })).toBeVisible()
})

test('home card shows submitted state for required member', async ({ page }) => {
  await login(page); await mockApi(page, 'all', { required: true, requiredSubmitted: true })
  await page.goto('/demand/home')
  const card = page.locator('.collection-grid .demand-card').filter({ hasText: '信息化需求征集' })
  await expect(card.getByText('已提交', { exact: true })).toBeVisible()
  await expect(card.getByText('未提交', { exact: true })).toHaveCount(0)
})

test('publication deep link opens the ticket or brief and marks read', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/publications?id=pub-1')
  await expect(page.locator('.demand-detail-drawer').getByRole('heading', { name: '优化设备维护记录查询' })).toBeVisible()
  expect(calls.some(c => c.type === 'markRead' && c.body && c.body.id === 'pub-1')).toBeTruthy()
  await page.goto('/demand/publications?id=pub-2')
  await expect(page.locator('.demand-detail-drawer').getByText('已安排实施，完成后将更新进展。')).toBeVisible()
  expect(calls.some(c => c.type === 'markRead' && c.body && c.body.id === 'pub-2')).toBeTruthy()
  await noOverflow(page)
})

test('message center fits desktop and mobile without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/messages'); await expect(page.getByRole('heading', { name: '消息中心', exact: true })).toBeVisible()
  await noOverflow(page); await noInnerOverflow(page)
  await page.setViewportSize({ width: 390, height: 844 }); await page.reload()
  await noOverflow(page); await noInnerOverflow(page)
  await page.screenshot({ path: 'test-results/messages-mobile.png', fullPage: true, animations: 'disabled' })
})

test('standalone dingtalk config page saves app config, settings and mappings', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'all')
  await page.goto('/demand/dingtalk')
  await expect(page.getByRole('heading', { name: '钉钉配置', exact: true })).toBeVisible()
  await expect(page.getByText('应用配置', { exact: true })).toBeVisible()
  await expect(page.getByText('应用状态', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '保存应用配置' }).click()
  await expect(page.getByText('钉钉应用配置已保存', { exact: true })).toBeVisible()
  const savedConfig = calls.find((call) => call.type === 'saveDingtalkConfig')
  expect(savedConfig.body.appKey).toBe('ding-test-key')
  expect(savedConfig.body.agentId).toBe(123456)
  expect(savedConfig.body.linkBase).toBe('http://example.test')
  await expect(page.getByText('待审批', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: '保存设置' }).click()
  await expect(page.getByText('钉钉推送设置已保存', { exact: true })).toBeVisible()
  const saved = calls.find((call) => call.type === 'saveDingtalk')
  expect(saved.body.enabled).toBe(true)
  expect(saved.body['event.APPROVAL.todo']).toBe(true)
  expect(saved.body['event.REQUIRED.work']).toBe(true)
  await page.getByRole('button', { name: '设为创建人' }).click()
  await page.getByRole('button', { name: '确定', exact: true }).click()
  await expect(page.getByText('待办创建人已更新', { exact: true })).toBeVisible()
  expect(calls.some((call) => call.type === 'dingtalkUserAction' && call.action === 'creator')).toBeTruthy()
  await page.locator('.el-tabs__item').filter({ hasText: '推送日志' }).click()
  await expect(page.getByText('【瑞玛问卷】待审批', { exact: true }).first()).toBeVisible()
  await noOverflow(page)

  await page.setViewportSize({ width: 390, height: 844 }); await page.reload()
  await expect(page.getByRole('heading', { name: '钉钉配置', exact: true })).toBeVisible()
  await expect(page.getByText('应用配置', { exact: true })).toBeVisible()
  await noOverflow(page)
})

test('leader sees pending approvals and approves with comment', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page)
  await mockApi(page, 'all', { approver: true, approvalStatus: 'PENDING', canApprove: true, canViewTable: false, approvalLeaderName: '人员20' })
  await page.goto('/demand/approvals')
  await expect(page.getByRole('heading', { name: '待我审批', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.demand-list-desktop .request-title').filter({ hasText: '优化设备维护记录查询' })).toBeVisible()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.getByText('待部门主管审批：人员20', { exact: true })).toBeVisible()
  await drawer.getByPlaceholder('审批意见（驳回时必填）').fill('同意，请安排实施')
  await drawer.getByRole('button', { name: '通过', exact: true }).click()
  await expect(page.getByText('已通过审批', { exact: true })).toBeVisible()
  const call = calls.find(c => c.type === 'decideApproval')
  expect(call.body.decision).toBe('APPROVE')
  expect(call.body.comment).toBe('同意，请安排实施')
  await expect(drawer.getByText('部门主管已通过审批', { exact: true })).toBeVisible()
  await noOverflow(page)
})

test('leader rejection requires a comment', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page)
  await mockApi(page, 'all', { approver: true, approvalStatus: 'PENDING', canApprove: true, canViewTable: false, approvalLeaderName: '人员20' })
  await page.goto('/demand/approvals')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await drawer.getByRole('button', { name: '驳回', exact: true }).click()
  await expect(page.getByText('驳回时请填写审批意见', { exact: true })).toBeVisible()
  await drawer.getByPlaceholder('审批意见（驳回时必填）').fill('信息不足，请补充')
  await drawer.getByRole('button', { name: '驳回', exact: true }).click()
  await expect(page.locator('.el-message__content').filter({ hasText: '已驳回' })).toBeVisible()
  const call = calls.find(c => c.type === 'decideApproval')
  expect(call.body.decision).toBe('REJECT')
  await expect(drawer.getByText('部门主管驳回：信息不足，请补充', { exact: true })).toBeVisible()
})

test('approval rejected demand shows rejected result and acted leader', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page)
  const approvalSteps = [
    { stepNo: 1, deptName: '售后管理部', status: 'REJECTED', comment: '通用的设计', actedByName: '孙祯荣', actedAt: '2026-12-04 22:00:00', approvers: [{ userId: '20', name: '宋娇娇' }, { userId: '30', name: '孙祯荣' }] }
  ]
  await mockApi(page, 'all', { approvalStatus: 'REJECTED', approvalSteps, listApprovalStatus: 'REJECTED', pendingDecision: true, canViewTable: true })
  await page.goto('/demand/mine')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.demand-list-desktop').getByText('已驳回', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.locator('.demand-tags').getByText('已驳回', { exact: true })).toBeVisible()
  await expect(drawer.getByText(/主管：宋娇娇、孙祯荣/)).toBeVisible()
  await expect(drawer.getByText('或签', { exact: true })).toBeVisible()
  await expect(drawer.getByText(/处理人：孙祯荣/)).toBeVisible()
})

test('attachment without stored url shows upload failure', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page)
  await mockApi(page, 'all', {
    formFields: [
      { value: 'title', label: '需求标题' },
      { value: 'attachment1795', label: '附图', type: 'IMAGE_UPLOAD' }
    ],
    originalData: { title: row.title, attachment1795: [{ name: 'IMG_2151.jpeg' }] }
  })
  await page.goto('/demand/mine')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.getByText('附图', { exact: true })).toBeVisible()
  await expect(drawer.getByText('未上传成功', { exact: true })).toBeVisible()
  await expect(drawer.getByText('IMG_2151.jpeg')).toBeVisible()
})

test('hierarchy approval advances level by level', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page)
  const approvalSteps = [
    { stepNo: 1, deptName: '技术中心 / 机械', status: 'PENDING', comment: '', actedByName: null, actedAt: null, approvers: [{ userId: '20', name: '吴开勇' }] },
    { stepNo: 2, deptName: '技术中心', status: 'WAITING', comment: '', actedByName: null, actedAt: null, approvers: [{ userId: '21', name: '王东民' }] }
  ]
  await mockApi(page, 'all', { approver: true, approvalStatus: 'PENDING', approvalMode: 'HIERARCHY', approvalStep: 1, canApprove: true, canViewTable: false, approvalLeaderName: '吴开勇', approvalDeptName: '技术中心 / 机械', approvalSteps })
  await page.goto('/demand/approvals')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await expect(drawer.getByText('待审批：第1/2级 · 技术中心 / 机械（吴开勇）', { exact: true })).toBeVisible()
  await expect(drawer.getByText('第1级 · 技术中心 / 机械', { exact: true })).toBeVisible()
  await expect(drawer.getByText('未开始', { exact: true })).toBeVisible()
  await drawer.getByPlaceholder('审批意见（驳回时必填）').fill('组内同意')
  await drawer.getByRole('button', { name: '通过', exact: true }).click()
  await expect(page.getByText('已通过审批', { exact: true })).toBeVisible()
  await expect(drawer.getByText('待审批：第2/2级 · 技术中心（王东民）', { exact: true })).toBeVisible()
  await expect(drawer.getByText('第2/2级审批 · 技术中心', { exact: true })).toBeVisible()
  await drawer.getByPlaceholder('审批意见（驳回时必填）').fill('部门同意')
  await drawer.getByRole('button', { name: '通过', exact: true }).click()
  await expect(drawer.getByText('审批已通过（共2级）', { exact: true })).toBeVisible()
  expect(calls.filter(c => c.type === 'decideApproval').length).toBe(2)
  await noOverflow(page)
})

test('hierarchy rejection at a later level ends the demand', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page)
  const approvalSteps = [
    { stepNo: 1, deptName: '技术中心 / 机械', status: 'PENDING', comment: '', actedByName: null, actedAt: null, approvers: [{ userId: '20', name: '吴开勇' }] },
    { stepNo: 2, deptName: '技术中心', status: 'WAITING', comment: '', actedByName: null, actedAt: null, approvers: [{ userId: '21', name: '王东民' }] },
    { stepNo: 3, deptName: '瑞玛电气', status: 'WAITING', comment: '', actedByName: null, actedAt: null, approvers: [{ userId: '22', name: '马少卿' }] }
  ]
  await mockApi(page, 'all', { approver: true, approvalStatus: 'PENDING', approvalMode: 'HIERARCHY', approvalStep: 1, canApprove: true, canViewTable: false, approvalLeaderName: '吴开勇', approvalDeptName: '技术中心 / 机械', approvalSteps })
  await page.goto('/demand/approvals')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.demand-detail-drawer')
  await drawer.getByPlaceholder('审批意见（驳回时必填）').fill('组内同意')
  await drawer.getByRole('button', { name: '通过', exact: true }).click()
  await expect(drawer.getByText('待审批：第2/3级 · 技术中心（王东民）', { exact: true })).toBeVisible()
  await drawer.getByPlaceholder('审批意见（驳回时必填）').fill('信息不足，请补充')
  await drawer.getByRole('button', { name: '驳回', exact: true }).click()
  await expect(drawer.getByText('第2级（技术中心）驳回：信息不足，请补充', { exact: true })).toBeVisible()
  await expect(drawer.getByText('已跳过', { exact: true })).toBeVisible()
  await expect(drawer.getByRole('button', { name: '通过', exact: true })).toHaveCount(0)
})

test('admin enables leader approval and disables anonymous', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'all')
  await page.goto('/demand/admin'); await page.getByRole('button', { name: '收集配置' }).first().click()
  const drawer = page.locator('.el-drawer').filter({ hasText: '审批方式' })
  await drawer.locator('.el-radio').filter({ hasText: '直属主管审批' }).click()
  const anonymousSwitch = drawer.locator('.el-form-item').filter({ hasText: '允许匿名填写' }).locator('.el-switch')
  await expect(anonymousSwitch).toHaveClass(/is-disabled/)
  await drawer.getByRole('button', { name: '保存配置' }).click()
  await expect(page.getByText('配置已保存', { exact: true }).first()).toBeVisible()
  const saved = calls.find(c => c.type === 'configure' && c.key === 'A')
  expect(saved.body.approvalMode).toBe('DIRECT')
  expect(saved.body.requiresLeaderApproval).toBe(true)
  expect(saved.body.allowAnonymous).toBe(false)
})

test('message center approval notices navigate correctly', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'all', { approver: true })
  noticeRows.push(
    { id: 'notice-approval', kind: 'APPROVAL', formKey: 'A', demandId: 'demand-1', publicationId: null, title: '有新的需求待您审批', content: '优化设备维护记录查询', unread: true, createTime: '2026-11-13 12:00:00' },
    { id: 'notice-approval-result', kind: 'APPROVAL_RESULT', formKey: 'A', demandId: 'demand-1', publicationId: null, title: '部门主管已通过审批', content: '同意', unread: true, createTime: '2026-11-13 13:00:00' }
  )
  await page.goto('/demand/messages')
  await expect(page.getByText('有新的需求待您审批', { exact: true })).toBeVisible()
  await expect(page.getByText('部门主管已通过审批', { exact: true }).first()).toBeVisible()
  await page.locator('.notice-row').filter({ hasText: '有新的需求待您审批' }).click()
  await expect(page).toHaveURL(/\/demand\/approvals\?id=demand-1/)
  await expect(page.getByRole('heading', { name: '待我审批', exact: true })).toBeVisible()
  await page.goto('/demand/messages')
  await page.locator('.notice-row').filter({ hasText: '部门主管已通过审批' }).click()
  await expect(page).toHaveURL(/\/demand\/mine\?id=demand-1/)
})

test('request tabs show status views without pending tab', async ({ page }) => {
  let listUrl = ''
  page.on('request', req => { if (req.url().includes('/demand-api/requests?') && !req.url().includes('/summary')) listUrl = req.url() })
  await login(page); await mockApi(page); await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const tabs = page.locator('.demand-status-tabs')
  await expect(tabs).toBeVisible()
  await expect(page.locator('.form-heading + .demand-status-tabs')).toHaveCount(1)
  await expect(tabs.locator('label.el-radio-button')).toHaveText(['未完结', '已完结', '全部'])
  await expect(tabs.locator('label.el-radio-button.is-active')).toContainText('未完结')
  await expect.poll(() => listUrl).toContain('scope=table')
  await expect.poll(() => listUrl).toContain('status=open')
  await tabs.locator('label.el-radio-button').filter({ hasText: '已完结' }).click()
  await expect.poll(() => listUrl).toContain('status=closed')
  await tabs.locator('label.el-radio-button').filter({ hasText: '全部' }).click()
  await expect.poll(() => listUrl).toContain('status=all')
  await expect(page.locator('.demand-page > .el-radio-group').filter({ hasText: '获授权总表' })).toHaveCount(0)
})

test('handler status tabs use handled scope', async ({ page }) => {
  let listUrl = ''
  page.on('request', req => { if (req.url().includes('/demand-api/requests?') && !req.url().includes('/summary')) listUrl = req.url() })
  await login(page); await mockApi(page, 'handlerOnly'); await page.goto('/demand/pending')
  await expect(page.locator('.form-overview .demand-card')).toHaveCount(1)
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const tabs = page.locator('.demand-status-tabs')
  await expect(tabs.locator('label.el-radio-button')).toHaveText(['未完结', '已完结', '全部'])
  await expect(tabs.locator('label.el-radio-button.is-active')).toContainText('未完结')
  await expect.poll(() => listUrl).toContain('scope=handled')
  await expect.poll(() => listUrl).toContain('status=open')
  await tabs.locator('label.el-radio-button').filter({ hasText: '已完结' }).click()
  await expect.poll(() => listUrl).toContain('scope=handled')
  await expect.poll(() => listUrl).toContain('status=closed')
  await tabs.locator('label.el-radio-button').filter({ hasText: '全部' }).click()
  await expect.poll(() => listUrl).toContain('status=all')
  await expect(page.locator('.demand-status-tabs')).toHaveCount(1)
})

test('manager status tabs use table scope', async ({ page }) => {
  let listUrl = ''
  page.on('request', req => { if (req.url().includes('/demand-api/requests?') && !req.url().includes('/summary')) listUrl = req.url() })
  await login(page); await mockApi(page, 'manager'); await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const tabs = page.locator('.demand-status-tabs')
  await expect(tabs.locator('label.el-radio-button')).toHaveText(['未完结', '已完结', '全部'])
  await expect.poll(() => listUrl).toContain('scope=table')
  await expect.poll(() => listUrl).toContain('status=open')
  await tabs.locator('label.el-radio-button').filter({ hasText: '全部' }).click()
  await expect.poll(() => listUrl).toContain('status=all')
})

test('status tabs use per-form column config', async ({ page }) => {
  await login(page)
  await mockApi(page, 'all', {
    formColumnConfig: [
      { key: 'title', label: '需求', type: 'SYSTEM' },
      { key: 'department', label: '填报人部门', type: 'SYSTEM' },
      { key: 'score', label: '评分', type: 'FIELD' }
    ]
  })
  await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.demand-status-tabs label.el-radio-button.is-active')).toContainText('未完结')
  await expect(page.getByRole('columnheader', { name: '评分' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '填报人部门' })).toBeVisible()
})

test('admin cards expose column settings entry', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page); await mockApi(page); await page.goto('/demand/admin')
  await page.screenshot({ path: 'test-results/admin-cards-1024.png', fullPage: true })
  await expect(page.locator('.demand-card-actions .el-icon-setting')).toHaveCount(0)
  await page.locator('.demand-card').filter({ hasText: '信息化需求征集' }).first().getByRole('button', { name: '显示列设置' }).click()
  const panel = page.locator('.el-dialog').filter({ hasText: '可选字段' }).last()
  await expect(panel).toBeVisible()
  await panel.locator('.el-dialog__headerbtn').click()
  await page.getByText('需求总表与公示审核', { exact: true }).click()
  await page.locator('.form-overview .demand-card').filter({ hasText: '信息化需求征集' }).first().getByRole('button', { name: '显示列设置' }).click()
  await expect(page.locator('.el-dialog').filter({ hasText: '可选字段' }).last()).toBeVisible()
})

test('column config drawer saves ordered columns', async ({ page }) => {
  await login(page); await mockApi(page); await page.goto('/demand/admin')
  await page.getByText('需求总表与公示审核', { exact: true }).click()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '显示列设置' }).click()
  const drawer = page.locator('.demand-detail-drawer').filter({ hasText: '可选字段' }).last()
  await expect(drawer).toBeVisible()
  await expect(drawer.getByText('评分', { exact: true })).toBeVisible()
  const poolItem = drawer.locator('.column-config-pool .column-config-item').filter({ hasText: '评分' })
  await poolItem.getByRole('button', { name: '加入 →' }).click()
  await expect(drawer.locator('.column-config-selected .column-config-item').filter({ hasText: '评分' })).toHaveCount(1)
  await drawer.getByRole('button', { name: '保存' }).click()
  await expect.poll(() => calls.some(c => c.type === 'saveColumnConfig')).toBe(true)
  const saved = calls.find(c => c.type === 'saveColumnConfig')
  expect(saved.body.columns).toContain('score')
})

test('table columns follow per-form config after re-entering', async ({ page }) => {
  await login(page); await mockApi(page); await page.goto('/demand/admin')
  await page.getByText('需求总表与公示审核', { exact: true }).click()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.getByRole('columnheader', { name: '采纳结果' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '经办人' })).toHaveCount(0)
  await page.getByRole('button', { name: '全部收集单' }).click()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.getByRole('columnheader', { name: '采纳结果' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '经办人' })).toHaveCount(0)
})

test('employee list reads column config from form info without admin request', async ({ page }) => {
  const adminColumnCalls = []
  page.on('request', req => { if (req.url().includes('/column-config')) adminColumnCalls.push(req.url()) })
  await login(page)
  await mockApi(page, 'all', {
    formColumnConfig: [
      { key: 'title', label: '需求', type: 'SYSTEM' },
      { key: 'department', label: '填报人部门', type: 'SYSTEM' },
      { key: 'score', label: '评分', type: 'FIELD' }
    ]
  })
  await page.goto('/demand/mine')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.getByRole('columnheader', { name: '填报人部门' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '评分' })).toBeVisible()
  expect(adminColumnCalls).toHaveLength(0)
})

test('admin table renders configured department column', async ({ page }) => {
  await login(page)
  await mockApi(page, 'all', {
    adminColumnConfig: [
      { key: 'title', label: '需求', type: 'SYSTEM' },
      { key: 'department', label: '填报人部门', type: 'SYSTEM' }
    ]
  })
  await page.goto('/demand/admin')
  await page.getByText('需求总表与公示审核', { exact: true }).click()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.getByRole('columnheader', { name: '填报人部门' })).toBeVisible()
})

