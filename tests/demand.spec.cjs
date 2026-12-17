const { test, expect } = require('@playwright/test')
const path = require('path')
test.describe.configure({ mode: 'parallel' })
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
    formSort: false,
    org: false,
    userManage: false,
    permissionApi: true,
    viewAny: false,
    ledger: false,
    granted: []
  }
  const roles = {
    all: { admin: true, documentAccess: true, formManage: true, org: true, formSort: true, userManage: true, global: true, handler: true, manage: true },
    sortAdmin: { admin: true, documentAccess: true, formManage: true, org: false, formSort: true, userManage: false, global: false, handler: false, manage: false },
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
  if (capabilities.formSort) capabilities.granted.push('form.sort')
  capabilities.ledger =
    !!capabilities.global ||
    !!capabilities.manage ||
    !!capabilities.handler ||
    !!capabilities.viewAny ||
    !!capabilities.formManage ||
    !!capabilities.org
  return capabilities
}
const formSeed = [
  { formKey: 'A', name: '信息化需求征集', summary: '征集业务系统优化、报表改进与工作流程建议。', status: 2, published: true, visibility: 'LOGIN', allowAnonymous: true, revision: 0, demandCount: 2, collectOnly: false, canFill: true, canHandle: true, canManage: true, managerNames: ['测试创建人', '测试管理员'] },
  { formKey: 'B', name: '设备改善需求征集', summary: '提交设备维护、现场改善和安全优化需求。', status: 2, published: true, visibility: 'LOGIN', allowAnonymous: false, revision: 0, demandCount: 0, collectOnly: false, canFill: true, canHandle: true, canManage: true, managerNames: ['设备管理员甲', '设备管理员乙', '设备管理员丙'] }
]
let forms = []
let deletedFormBackup = {}
const deletedFormsSeed = [
  { formKey: 'D', name: '已删除收集单', demandCount: 2, dataCount: 2, deletedAt: '2026-11-16 10:00:00', deletedByName: '维护管理员' },
  { formKey: 'E', name: '空收集单', demandCount: 0, dataCount: 0, deletedAt: '2026-11-16 10:10:00', deletedByName: '维护管理员' }
]
let deletedForms = []
const deletedDemandsSeed = [
  { id: 'deleted-demand-1', title: '已删除的旧需求', requestNo: 'REQ-20261116-DEL001', formKey: 'A', formName: '信息化需求征集', submitterName: '测试员工', handlerName: '测试经办人', departmentText: '技术部', decision: 'ACCEPTED', progress: 'IN_PROGRESS', approvalStatus: 'NONE', collectOnly: false, createTime: '2026-11-10 09:00:00', updateTime: '2026-11-12 10:00:00', deletedAt: '2026-11-16 10:05:00', deletedByName: '测试管理员' },
  { id: 'deleted-demand-2', title: '已删除的报表需求', requestNo: 'REQ-20261116-DEL002', formKey: 'A', formName: '信息化需求征集', submitterName: '测试员工', handlerName: '测试经办人', departmentText: '研发组', decision: 'PENDING', progress: 'NONE', approvalStatus: 'NONE', collectOnly: false, createTime: '2026-11-11 09:00:00', updateTime: '2026-11-11 10:00:00', deletedAt: '2026-11-16 10:15:00', deletedByName: '测试管理员' },
  { id: 'deleted-demand-3', title: '已删除的设备点检需求', requestNo: 'REQ-20261116-DEL003', formKey: 'B', formName: '设备改善需求征集', submitterName: '测试员工', handlerName: '设备经办人', departmentText: '技术部', decision: 'REJECTED', progress: 'NONE', approvalStatus: 'NONE', collectOnly: false, createTime: '2026-11-12 08:00:00', updateTime: '2026-11-12 09:00:00', deletedAt: '2026-11-16 10:20:00', deletedByName: '维护管理员' }
]
let deletedDemands = []
let hiddenDemandIds = new Set()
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
    ASSIGN: { work: true, todo: false },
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
  const handlerId = opts.handlerId === undefined ? row.handlerId : opts.handlerId
  const defaultNextStep = collectOnly
    ? { key: 'COLLECT_ONLY', label: '仅收集信息，无需后续处理', detail: null, tone: 'muted', terminal: true }
    : { key: 'IMPLEMENT', label: staff ? '待经办人推进实施' : '等待实施进展更新', detail: staff ? '经办人：测试经办人 · 实施中' : null, tone: 'info', terminal: false }
  return { ...row, handlerId, handlerName: handlerId ? row.handlerName : null, collectOnly, decision: opts.pendingDecision ? 'PENDING' : row.decision, dueAt: opts.dueAt || null, dueStatus: opts.dueStatus || (opts.dueAt ? 'NORMAL' : 'NONE'), dueWarnHours: 24, handleDays: opts.handleDays == null ? 3 : opts.handleDays, extension: opts.extension || { status: 'NONE', dueAt: null, reason: '', applyAt: null, decidedByName: null, decidedAt: null, comment: '' }, canUrge: !!opts.canUrge, canApplyExtension: !!opts.canApplyExtension, canDecideExtension: !!opts.canDecideExtension, urgeCount: 0, department: opts.department || ['瑞玛电气 / 技术中心'], canViewTable: staff, canHandle: !collectOnly && staff && opts.canHandle !== false, canAssign: !collectOnly && staff && opts.canAssign !== false, canPublish: !collectOnly && staff && opts.canPublish !== false, canManage: staff && opts.canManage !== false, canFollowUp: !collectOnly && !!opts.canFollowUp, followupPending: !collectOnly && !!opts.followupPending, publicationSkipped: false, approvalStatus, approvalMode, approvalStep, approvalSteps: opts.approvalSteps || defaultSteps, approvalLeaderName: opts.approvalLeaderName || null, approvalComment: opts.approvalComment || '', canApprove: !!opts.canApprove, nextStep: opts.nextStep === undefined ? defaultNextStep : opts.nextStep, originalData: opts.originalData || { title: row.title, description: '希望能按设备编号查询维护历史，减少重复查找。' }, formFields: opts.formFields || [{ value: 'title', label: '需求标题' }, { value: 'description', label: '需求说明' }], reason: '采纳，已安排实施。', completion: '', messages: opts.noReply ? [] : [{ id: 'reply-1', kind: 'REPLY', authorName: '测试经办人', content: '已完成初步评估，目前正在实施。', createTime: '2026-11-13 10:00:00' }], publication: opts.publication || null }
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
  const requiredMembersSeed = opts.required
    ? opts.requiredMembers
      ? opts.requiredMembers.map((member) => ({
          departments: '技术部 / 研发组',
          sources: ['USER'],
          submitted: false,
          remindedToday: false,
          ...member,
          userId: String(member.userId)
        }))
      : [{ userId: '30', name: '测试经办人', departments: '技术部 / 研发组', sources: ['USER'], submitted: !!opts.requiredSubmitted, remindedToday: false }]
    : []
  const requiredSubmittedCount = requiredMembersSeed.filter((member) => member.submitted).length
  deletedForms = deletedFormsSeed.map((item) => ({ ...item }))
  deletedDemands = deletedDemandsSeed.map((item) => ({ ...item }))
  if (opts.manyDeletedDemands) {
    for (let i = 1; i <= 21; i++) {
      deletedDemands.push({
        id: `deleted-page-${i}`,
        title: `分页已删除需求 ${i}`,
        requestNo: `REQ-PAGE-${String(i).padStart(2, '0')}`,
        formKey: 'A',
        formName: '信息化需求征集',
        submitterName: '测试员工',
        handlerName: '测试经办人',
        departmentText: '技术部',
        decision: i % 2 ? 'ACCEPTED' : 'PENDING',
        progress: i % 2 ? 'PLANNED' : 'NONE',
        approvalStatus: 'NONE',
        collectOnly: false,
        createTime: '2026-10-01 09:00:00',
        updateTime: '2026-10-02 09:00:00',
        deletedAt: `2026-11-01 10:${String(i).padStart(2, '0')}:00`,
        deletedByName: '测试管理员'
      })
    }
  }
  hiddenDemandIds = new Set()
  deletedFormBackup = {}
  requiredSettings = {
    roundMode: opts.required ? 'SINGLE' : 'NONE',
    roundPeriod: 'MONTH',
    roundNo: opts.required ? 1 : 0,
    roundStartTime: '2026-11-01 00:00:00',
    roundEndTime: opts.required ? '2026-12-31 18:00:00' : null,
    reminderMode: 'DEFAULT',
    requireMembers: false,
    subjects: opts.required ? [{ type: 'USER', id: '30', name: '测试经办人' }] : [],
    members: requiredMembersSeed,
    stats: {
      total: requiredMembersSeed.length,
      submitted: requiredSubmittedCount,
      pending: requiredMembersSeed.length - requiredSubmittedCount,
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
    if (/\/demand-api\/requests\/[^/]+\/urge$/.test(api)) {
      const id = api.split('/')[3]
      calls.push({ type: 'urge', id, body: route.request().postDataJSON() })
      detail.urgeCount = (detail.urgeCount || 0) + 1
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/\/demand-api\/requests\/[^/]+\/extension\/decision$/.test(api)) {
      const id = api.split('/')[3]
      const body = route.request().postDataJSON()
      calls.push({ type: 'extensionDecision', id, body })
      detail.extension = { ...detail.extension, status: body.approve ? 'APPROVED' : 'REJECTED', comment: body.comment || '', decidedAt: '2026-12-11 10:00:00', decidedByName: '测试经办人' }
      if (body.approve) { detail.dueAt = detail.extension.dueAt; detail.dueStatus = 'NORMAL' }
      detail.canDecideExtension = false
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/\/demand-api\/requests\/[^/]+\/extension$/.test(api)) {
      const id = api.split('/')[3]
      const body = route.request().postDataJSON()
      calls.push({ type: 'extension', id, body })
      detail.extension = { ...detail.extension, status: 'PENDING', dueAt: body.dueAt, reason: body.reason, applyAt: '2026-12-11 09:00:00' }
      detail.canApplyExtension = false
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
      const key = api.split('/')[4]
      calls.push({ type: 'deleteForm', key })
      const form = forms.find((item) => item.formKey === key)
      if (form) deletedFormBackup[key] = form
      forms = forms.filter((item) => item.formKey !== key)
      const demandCount = Number((form && form.demandCount) || 0)
      if (!deletedForms.some((row) => row.formKey === key)) {
        deletedForms.unshift({ formKey: key, name: (form && form.name) || key, demandCount, dataCount: demandCount, deletedAt: '2026-12-16 10:00:00', deletedByName: '测试员工' })
      }
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { demandCount, dataCount: demandCount }, msg: null }) })
    }
    if (/\/demand-api\/admin\/forms\/[^/]+\/restore$/.test(api)) {
      const key = api.split('/')[4]
      calls.push({ type: 'restore', key })
      deletedForms = deletedForms.filter((row) => row.formKey !== key)
      if (deletedFormBackup[key]) {
        forms = [deletedFormBackup[key], ...forms]
        delete deletedFormBackup[key]
      }
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/\/demand-api\/admin\/forms\/[^/]+\/purge$/.test(api)) {
      const key = api.split('/')[4]
      calls.push({ type: 'purge', key })
      deletedForms = deletedForms.filter((row) => row.formKey !== key)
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
        const form = forms.find((item) => item.formKey === key)
        if (form && body && typeof body.canManage === 'boolean') {
          const names = (form.managerNames || []).filter((name) => name !== next.name)
          if (body.canManage) names.push(next.name)
          form.managerNames = names
        }
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
      }
      if (route.request().method() === 'DELETE') {
        if (options.failRemoveMember)
          return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 409, msg: '每个收集单至少保留一名有效单据管理员' }) })
        calls.push({ type: 'removeMember', key, memberId })
        const removed = memberGrants.find((m) => String(m.userId) === memberId)
        memberGrants = memberGrants.filter((m) => String(m.userId) !== memberId)
        const form = forms.find((item) => item.formKey === key)
        if (form && removed) form.managerNames = (form.managerNames || []).filter((name) => name !== removed.name)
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
      const id = decodeURIComponent(api.split('/')[3])
      calls.push({ type: 'deleteDemand', id, body: route.request().postDataJSON() })
      hiddenDemandIds.add(id)
      const source = [row, rowA2, rowB].find((item) => item.id === id) || { ...detail, id }
      if (!deletedDemands.some((item) => item.id === id)) {
        deletedDemands.unshift({
          id,
          title: source.title,
          requestNo: source.requestNo,
          formKey: source.formKey,
          formName: source.formName || (forms.find((form) => form.formKey === source.formKey) || {}).name || '信息化需求征集',
          submitterName: source.submitterName || '测试员工',
          handlerName: source.handlerName || '',
          departmentText: source.departmentText || '技术部',
          decision: source.decision || 'PENDING',
          progress: source.progress || 'NONE',
          approvalStatus: source.approvalStatus || 'NONE',
          collectOnly: !!source.collectOnly,
          createTime: source.createTime || '2026-11-13 09:00:00',
          updateTime: source.updateTime || '2026-11-13 10:00:00',
          deletedAt: '2026-12-16 10:00:00',
          deletedByName: '测试管理员'
        })
      }
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/^\/demand-api\/requests\/[^/]+\/restore$/.test(api) && route.request().method() === 'POST') {
      const id = decodeURIComponent(api.split('/')[3])
      calls.push({ type: 'restoreDemand', id })
      deletedDemands = deletedDemands.filter((item) => item.id !== id)
      hiddenDemandIds.delete(id)
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: null, msg: null }) })
    }
    if (/^\/demand-api\/requests\/[^/]+\/purge$/.test(api) && route.request().method() === 'POST') {
      const id = decodeURIComponent(api.split('/')[3])
      calls.push({ type: 'purgeDemand', id })
      deletedDemands = deletedDemands.filter((item) => item.id !== id)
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
    if (/^\/demand-api\/admin\/forms\/[^/]+\/required-members\/remind$/.test(api) && route.request().method() === 'POST') {
      const key = decodeURIComponent(api.split('/')[4])
      const body = route.request().postDataJSON() || {}
      calls.push({ type: 'remindRequired', key, body })
      const pending = requiredSettings.members.filter((member) => !member.submitted)
      const requested = Array.isArray(body.userIds) && body.userIds.length
        ? [...new Set(body.userIds.map(String))]
        : pending.map((member) => String(member.userId))
      let sent = 0
      let skipped = 0
      requested.forEach((id) => {
        const member = requiredSettings.members.find((item) => String(item.userId) === id)
        if (!member || member.submitted || member.remindedToday) {
          skipped++
          return
        }
        member.remindedToday = true
        sent++
      })
      const result = { sent, skipped, pending: pending.length }
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: result, msg: null }) })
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
    else if (/^\/demand-api\/admin\/forms\/[^/]+\/required-members$/.test(api)) {
      calls.push({ type: 'loadRequiredMembers', key: decodeURIComponent(api.split('/')[4]) })
      data = requiredSettings
    }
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
    else if (api === '/demand-api/admin/forms/deleted') {
      calls.push({ type: 'listDeletedForms' })
      const global = role === 'all'
      const canManageDeleted = global || role === 'manager' || role === 'assigned'
      data = global
        ? deletedForms.map((row) => ({ ...row, canRestore: true, canPurge: true }))
        : canManageDeleted
          ? deletedForms.filter((row) => !deletedFormsSeed.some((seed) => seed.formKey === row.formKey)).map((row) => ({ ...row, canRestore: true, canPurge: false }))
          : []
    }
    else if (/^\/demand-api\/forms\/[^/]+\/handlers$/.test(api)) data = [{ userId: '30', name: '测试经办人' }]
    else if (/^\/demand-api\/admin\/forms\/[^/]+\/column-config$/.test(api)) {
      if (route.request().method() === 'POST') {
        calls.push({ type: 'saveColumnConfig', body: route.request().postDataJSON() })
        data = null
      } else if (options.adminColumnConfigFailures > 0) {
        options.adminColumnConfigFailures -= 1
        calls.push({ type: 'columnConfigLoadFailed' })
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 500, data: null, msg: '显示列配置加载失败' }) })
      } else {
        data = {
          columnConfig: options.adminColumnConfig || [
            { key: 'title', label: '需求', defaultLabel: '需求', type: 'SYSTEM' },
            { key: 'submitterName', label: '填报者', defaultLabel: '填报者', type: 'SYSTEM' },
            { key: 'decision', label: '采纳结果', defaultLabel: '采纳结果', type: 'SYSTEM' },
            { key: 'progress', label: '实施进度', defaultLabel: '实施进度', type: 'SYSTEM' },
            { key: 'createTime', label: '提报时间', defaultLabel: '提报时间', type: 'SYSTEM' },
            { key: 'replyTime', label: '回复时间', defaultLabel: '回复时间', type: 'SYSTEM' }
          ],
          fieldOptions: options.adminFieldOptions || [{ value: 'score', label: '评分', type: 'INPUT' }]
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
    else if (/^\/demand-api\/forms\//.test(api)) {
      const formKey = decodeURIComponent(api.split('/')[3])
      const form = forms.find((item) => item.formKey === formKey)
      data = { managed: true, allowAnonymous: api.endsWith('/A'), managerNames: form ? form.managerNames || [] : [], ...(options.formColumnConfig ? { columnConfig: options.formColumnConfig } : {}) }
    }
    else if (api === '/demand-api/requests') {
      const formKey = url.searchParams.get('formKey')
      const scope = url.searchParams.get('scope')
      const view = url.searchParams.get('view') || ''
      const collectOnly = !!options.collectOnly
      calls.push({ type: 'listRequests', formKey, scope, view, dueStatus: url.searchParams.get('dueStatus') })
      if (scope === 'approval' || (scope === 'involved' && options.approver)) {
        data = view === 'handled'
          ? { rows: [], total: 0 }
          : { rows: [{ ...row, approvalStatus: options.listApprovalStatus || 'PENDING', approvalStep: options.approvalStep || 1, approvalDeptName: options.approvalDeptName || '技术部', approvalApprovers: options.approvalApprovers || ['人员20'], decision: 'PENDING', progress: 'NONE', handlerName: '', collectOnly: false }], total: 1 }
      } else {
        const listApprovalStatus = options.listApprovalStatus
        const dueFields = options.dueStatus ? { dueAt: options.dueAt || '2026-12-20 18:00:00', dueStatus: options.dueStatus, extensionPending: !!options.extensionPending } : {}
        const aRows = [{ ...row, overview: options.overview || row.overview, ...dueFields, approvalStatus: listApprovalStatus, collectOnly, publicationPublished: !!options.publishedFirst, followupPending: !!options.followupPending }, { ...rowA2, ...dueFields, approvalStatus: listApprovalStatus, collectOnly, decision: options.pendingSecond ? 'PENDING' : rowA2.decision }]
        let rows = role === 'assigned'
          ? formKey === 'B' ? [] : aRows
          : formKey === 'A' ? aRows : formKey === 'B' ? [{ ...rowB, collectOnly }] : [...aRows, { ...rowB, collectOnly }]
        if (options.mixedApprovalRow && (!formKey || formKey === 'A'))
          rows.unshift({ ...row, id: 'demand-approval', title: '待我审批的需求', approvalStatus: 'PENDING', approvalStep: 1, approvalDeptName: '技术部', approvalApprovers: ['人员20'], decision: 'PENDING', progress: 'NONE', handlerName: '' })
        if (role === 'viewer') rows.forEach((item) => { item.canManage = false })
        if (scope === 'involved') {
          // 已处理页签返回一条独立的办结记录；全部页签返回两者并集。
          const handledRow = { ...rowB, id: 'demand-handled', title: '已处理过的需求', decision: 'ACCEPTED', progress: 'COMPLETED', collectOnly: false, approvalStatus: 'NONE', handlerName: '测试经办人' }
          if (options.unreadHandledOnly) {
            const unreadHandled = { ...handledRow, unread: true }
            rows = view === 'pending' ? [] : [unreadHandled]
          } else if (view === 'handled') rows = [handledRow]
          else if (!view) rows = [...rows, handledRow]
        }
        data =
          scope === 'ledger' && role === 'handlerOnly'
            ? { rows: [{ ...row, ...dueFields, approvalStatus: listApprovalStatus, collectOnly }], total: 1 }
            : { rows, total: rows.length }
        if (data && Array.isArray(data.rows)) {
          data.rows = data.rows.filter((item) => !hiddenDemandIds.has(item.id))
          data.total = data.rows.length
        }
      }
    }
    else if (api === '/demand-api/requests/deleted/summary') {
      calls.push({ type: 'listDeletedDemandSummary' })
      const global = role === 'all'
      const canManage = global || role === 'manager' || role === 'assigned'
      const grouped = new Map()
      deletedDemands.forEach((item) => {
        const form = forms.find((row) => row.formKey === item.formKey)
        if (!form) return
        if (!global && !(canManage && item.formKey === 'A')) return
        const group = grouped.get(item.formKey) || {
          formKey: item.formKey,
          formName: item.formName || form.name || '未命名收集单',
          deletedCount: 0,
          lastDeletedAt: ''
        }
        group.deletedCount += 1
        if (String(item.deletedAt || '') > String(group.lastDeletedAt)) group.lastDeletedAt = item.deletedAt || ''
        grouped.set(item.formKey, group)
      })
      data = Array.from(grouped.values()).sort((a, b) => String(b.lastDeletedAt).localeCompare(String(a.lastDeletedAt)))
    }
    else if (api === '/demand-api/requests/deleted/page') {
      const formKey = url.searchParams.get('formKey') || ''
      const keyword = url.searchParams.get('keyword') || ''
      const decision = url.searchParams.get('decision') || ''
      const progress = url.searchParams.get('progress') || ''
      const deletedStart = url.searchParams.get('deletedStart') || ''
      const deletedEnd = url.searchParams.get('deletedEnd') || ''
      const page = Number(url.searchParams.get('page') || 1)
      const size = Number(url.searchParams.get('size') || 20)
      calls.push({ type: 'listDeletedDemandPage', formKey, keyword, decision, progress, deletedStart, deletedEnd, page, size })
      const global = role === 'all'
      const canManage = global || role === 'manager' || role === 'assigned'
      if (!formKey || !canManage || (!global && formKey !== 'A'))
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 403, msg: '仅该收集单的单据管理员可执行此操作' }) })
      if (!forms.some((form) => form.formKey === formKey))
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 409, msg: '所属收集单已删除，请先恢复收集单' }) })
      let rows = deletedDemands.filter((item) => item.formKey === formKey)
      if (keyword) rows = rows.filter((item) => String(item.title || '').includes(keyword) || String(item.requestNo || '').includes(keyword))
      if (decision === 'APPROVAL_REJECTED') rows = rows.filter((item) => item.approvalStatus === 'REJECTED')
      else if (decision === 'PENDING') rows = rows.filter((item) => item.decision === 'PENDING' && item.approvalStatus !== 'REJECTED')
      else if (decision) rows = rows.filter((item) => item.decision === decision)
      if (progress) rows = rows.filter((item) => item.progress === progress)
      if (deletedStart) rows = rows.filter((item) => String(item.deletedAt || '').slice(0, 10) >= deletedStart)
      if (deletedEnd) rows = rows.filter((item) => String(item.deletedAt || '').slice(0, 10) <= deletedEnd)
      rows = rows.slice().sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)) || String(b.id).localeCompare(String(a.id)))
      const total = rows.length
      const start = (Math.max(1, page) - 1) * Math.max(1, size)
      data = {
        rows: rows.slice(start, start + Math.max(1, size)).map((item) => ({ ...item, canRestore: true, canPurge: global })),
        total
      }
    }
    else if (api === '/demand-api/requests/deleted') {
      calls.push({ type: 'listDeletedDemands' })
      const global = role === 'all'
      const canManage = global || role === 'manager' || role === 'assigned'
      const visible = global ? deletedDemands : canManage ? deletedDemands.filter((item) => item.formKey === 'A') : []
      data = visible.map((item) => ({ ...item, canRestore: true, canPurge: global }))
    }
    else if (api === '/demand-api/requests/summary') {
      const scope = url.searchParams.get('scope')
      const canManage = role === 'all' || role === 'manager' || role === 'assigned'
      const canHandle = role === 'all' || role === 'handlerOnly' || role === 'manager' || role === 'assigned'
      const collectOnly = !!options.collectOnly
      const all = [{ formKey: 'A', formName: '信息化需求征集', total: 2, unread: 1, pending: 1, lastUpdate: '2026-11-13 09:00:00', canManage, canHandle, collectOnly, ...(canManage || canHandle ? { handleDays: 3 } : {}) }, { formKey: 'B', formName: '设备改善需求征集', total: 1, unread: 0, pending: 1, lastUpdate: '2026-11-12 09:00:00', canManage, canHandle, collectOnly, ...(canManage || canHandle ? { handleDays: 3 } : {}) }]
      const pending = { ...all[0], unread: options.collectOnly ? 1 : 0, pending: 2, collectOnly }
      const handled = { ...all[0], total: 2, unread: 0, pending: 1, canManage, collectOnly }
      const approvalSummary = [{ ...all[0], total: 1, unread: 0, pending: 1, collectOnly: false, approvalStatus: 'PENDING', approvalMode: options.approvalMode || 'DIRECT', approvalStep: options.approvalStep || 1, approvalDeptName: options.approvalDeptName || '技术部', approvalApprovers: options.approvalApprovers || ['人员20'] }]
      const involved = options.unreadHandledOnly
        ? [{ ...all[0], total: 1, unread: 1, pending: 0, collectOnly: false }]
        : options.approver
          ? [{ ...all[0], total: 1, unread: 0, pending: 1, canManage: false, canHandle: false, collectOnly: false }]
          : role === 'handlerOnly' ? [handled] : role === 'assigned' ? [all[0]] : all
      data = scope === 'approval'
        ? approvalSummary
        : scope === 'involved' ? involved
          : scope === 'ledger' ? (role === 'handlerOnly' ? [handled] : role === 'assigned' ? [all[0]] : all)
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
          { key: 'org', name: '用户管理', description: '部门、成员与部门主管' },
          { key: 'form.sort', name: '首页排序', description: '在首页拖动调整所有用户看到的收集单顺序' }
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
async function openCollectionSettings(page, formName, tab = '基本设置') {
  if (!/\/demand\/admin(?:\?|$)/.test(page.url())) await page.goto('/demand/admin')
  const cards = page.locator('.admin-form-list .demand-card')
  const card = formName ? cards.filter({ hasText: formName }).first() : cards.first()
  await card.getByRole('button', { name: '权限与设置' }).click()
  await expect(page.locator('.collection-admin-tabs')).toBeVisible()
  if (tab && tab !== '基本设置') await page.getByRole('tab', { name: tab }).click()
  return page.locator('.collection-tab-body:visible')
}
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
function detailDialog(page) { return page.locator('.demand-detail-dialog:visible') }
function detailTimeline(page) { return page.locator('.demand-detail-dialog:visible .detail-feed') }
async function openDetailAction(page, key) {
  const detail = detailDialog(page)
  await expect(detail).toBeVisible()
  await detail.locator(`[data-detail-action="${key}"]`).click()
  const action = page.locator(`.demand-action-dialog.action-${key}:visible`)
  await expect(action).toBeVisible()
  return action
}
async function closeDetail(page) {
  const detail = detailDialog(page)
  await detail.locator('.detail-close').click()
  await expect(detail).toBeHidden()
}
async function expectTimelineLeftAligned(detail) {
  const side = detail.locator('.detail-side')
  const scroll = side.locator('.detail-timeline-scroll')
  const title = side.locator('.detail-side-head h3')
  const card = side.locator('.feed-item').first()
  const node = side.locator('.el-timeline-item__node').first()
  await expect(title).toBeVisible()
  await expect(card).toBeVisible()
  await expect(node).toBeVisible()
  const sideBox = await side.boundingBox()
  const scrollBox = await scroll.boundingBox()
  const titleBox = await title.boundingBox()
  const cardBox = await card.boundingBox()
  const nodeBox = await node.boundingBox()
  expect(Math.abs(cardBox.x - titleBox.x)).toBeLessThanOrEqual(1)
  expect(nodeBox.width).toBeGreaterThanOrEqual(10)
  expect(nodeBox.x).toBeGreaterThanOrEqual(scrollBox.x + 1)
  expect(nodeBox.x + nodeBox.width).toBeLessThanOrEqual(scrollBox.x + scrollBox.width)
  expect(nodeBox.x).toBeGreaterThanOrEqual(sideBox.x)
  expect(nodeBox.x + nodeBox.width).toBeLessThanOrEqual(sideBox.x + sideBox.width)
  expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(sideBox.x + sideBox.width + 1)
}

test('desktop homepage, permission union, collapse memory and badges', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 }); await login(page); await mockApi(page); const errors = []; page.on('pageerror', e => errors.push(e.message))
  await page.goto('/demand/home'); await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible(); await expect(page.getByRole('heading', { name: '信息化需求征集' })).toBeVisible()
  await expect(page.getByText('待我处理', { exact: false }).first()).toBeVisible(); await expect(page.getByText('后台管理', { exact: true })).toBeVisible(); await expect(page.locator('.nav-count').filter({ hasText: '5' })).toHaveCount(1)
  const homeGap = await page.evaluate(() => { const s = document.querySelector('.demand-sidebar').getBoundingClientRect(); const p = document.querySelector('.demand-page').getBoundingClientRect(); return Math.round(p.left - s.right) })
  expect(homeGap).toBe(20)
  await expect(page.locator('#nprogress')).toHaveCount(0); await page.screenshot({ path: 'test-results/desktop-home.png', fullPage: true, animations: 'disabled' })
  const navItems = page.locator('.demand-sidebar .el-menu > .el-menu-item'); const navCount = await navItems.count()
  await expect(page.locator('.nav-group-title')).toBeVisible()
  const midWidth = await page.evaluate(() => new Promise(resolve => {
    document.querySelector('.header-left .el-button').click()
    const el = document.querySelector('.demand-sidebar'); const start = performance.now()
    const tick = () => { const w = el.getBoundingClientRect().width; if (w > 82 && w < 228) return resolve(Math.round(w)); if (performance.now() - start > 1000) return resolve(-1); requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  }))
  expect(midWidth).toBeGreaterThan(82); expect(midWidth).toBeLessThan(228); await expect(page.locator('.demand-shell')).toHaveClass(/collapsed/)
  await expect(page.locator('.demand-sidebar')).toHaveCSS('transition-property', /width/)
  await expect(page.locator('.demand-brand .ruima-brand-name')).toHaveCSS('max-width', '0px')
  await expect(navItems).toHaveCount(navCount); await expect(page.locator('.demand-sidebar .el-submenu')).toHaveCount(0); await expect(page.locator('.nav-group-title')).toBeHidden()
  await expect(page.locator('.nav-badge-compact')).toHaveCount(4); await expect(page.locator('.nav-badge-compact').filter({ hasText: '5' })).toBeVisible(); await expect(page.getByRole('menuitem', { name: '需求收集' })).toBeVisible()
  await expect(page.locator('.demand-sidebar')).toHaveCSS('overflow', 'visible')
  await page.screenshot({ path: 'test-results/sidebar-collapsed-1440.png', fullPage: true, animations: 'disabled' })
  await page.getByRole('menuitem', { name: '需求收集' }).hover()
  const navTooltip = page.getByRole('tooltip').filter({ hasText: '需求收集' })
  await expect(navTooltip).toBeVisible(); await expect(navTooltip).toHaveCSS('opacity', '1')
  await page.screenshot({ path: 'test-results/sidebar-collapsed-tooltip-1440.png', fullPage: true, animations: 'disabled' })
  await page.getByRole('button', { name: '收缩或展开导航' }).click(); await expect(page.locator('.demand-shell')).not.toHaveClass(/collapsed/)
  await expect(navItems).toHaveCount(navCount); await expect(page.locator('.nav-group-title')).toBeVisible(); await expect(page.locator('.nav-badge-compact')).toHaveCount(0); await expect(page.locator('.demand-brand .ruima-brand-name')).toHaveCSS('max-width', '240px')
  await page.getByRole('button', { name: '收缩或展开导航' }).click()
  await page.reload(); await expect(page.locator('.demand-shell')).toHaveClass(/collapsed/); await noOverflow(page); expect(errors).toEqual([])
  await page.setViewportSize({ width: 1024, height: 768 }); await page.reload(); await expect(page.locator('.demand-shell')).toHaveClass(/collapsed/); await expect(page.locator('.nav-badge-compact')).toHaveCount(4)
  await page.screenshot({ path: 'test-results/sidebar-collapsed-1024.png', fullPage: true, animations: 'disabled' })
  const collapsedGap = await page.evaluate(() => { const s = document.querySelector('.demand-sidebar').getBoundingClientRect(); const p = document.querySelector('.demand-page').getBoundingClientRect(); return Math.round(p.left - s.right) })
  expect(collapsedGap).toBe(16)
  await page.getByRole('button', { name: '收缩或展开导航' }).click(); await expect(page.locator('.demand-shell')).not.toHaveClass(/collapsed/); await expect(page.locator('.nav-group-title')).toBeVisible()
  await page.screenshot({ path: 'test-results/sidebar-expanded-1024.png', fullPage: true, animations: 'disabled' })
  const expandedGap = await page.evaluate(() => { const s = document.querySelector('.demand-sidebar').getBoundingClientRect(); const p = document.querySelector('.demand-page').getBoundingClientRect(); return Math.round(p.left - s.right) })
  expect(expandedGap).toBe(16); await noOverflow(page); expect(errors).toEqual([])
})
test('header shows current page title and distinct nav icons', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  let mineListCalls = 0
  page.on('request', req => { if (req.url().includes('/demand-api/requests') && /[?&]scope=mine(&|$)/.test(req.url())) mineListCalls++ })
  const title = page.locator('.header-page-text')
  await page.goto('/demand/home'); await expect(title).toHaveText('首页'); await expect(page.getByText('我的最近需求')).toHaveCount(0); expect(mineListCalls).toBe(0)
  const navIcon = label => page.locator('.demand-sidebar .el-menu-item').filter({ hasText: label }).locator('i')
  await expect(navIcon('钉钉配置')).toHaveClass(/el-icon-s-promotion/)
  await expect(navIcon('我的需求')).toHaveClass(/el-icon-tickets/)
  await expect(navIcon('待我处理')).toHaveClass(/el-icon-bell/)
  await expect(navIcon('需求台账')).toHaveClass(/el-icon-notebook-2/)
  const navIcons = await page.locator('.demand-sidebar .el-menu > .el-menu-item > i').evaluateAll(els => els.map(e => e.className))
  expect(navIcons.length).toBe(await page.locator('.demand-sidebar .el-menu > .el-menu-item').count()); expect(new Set(navIcons).size).toBe(navIcons.length)
  await page.goto('/demand/pending'); await expect(title).toHaveText('待我处理')
  const headerGap = () => page.evaluate(() => { const brand = document.querySelector('.demand-brand').getBoundingClientRect(); const panel = document.querySelector('.header-page').getBoundingClientRect(); return Math.round(panel.left - brand.right) })
  await expect.poll(headerGap).toBeLessThanOrEqual(24)
  await page.getByRole('button', { name: '收缩或展开导航' }).click(); await expect(page.locator('.demand-shell')).toHaveClass(/collapsed/); await expect(title).toHaveText('待我处理')
  await expect.poll(headerGap).toBeLessThanOrEqual(24)
  const iconOffset = await page.evaluate(() => {
    const item = document.querySelector('.demand-sidebar .el-menu-item.is-active').getBoundingClientRect()
    const icon = document.querySelector('.demand-sidebar .el-menu-item.is-active i').getBoundingClientRect()
    return { offset: Math.abs((icon.left + icon.width / 2) - (item.left + item.width / 2)), iconWidth: icon.width }
  })
  expect(iconOffset.offset).toBeLessThanOrEqual(1); expect(iconOffset.iconWidth).toBe(16)
  await page.setViewportSize({ width: 390, height: 844 }); await page.reload(); await expect(title).toBeHidden(); await noOverflow(page)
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
  const detail = detailDialog(page)
  await expect(detail).toBeVisible(); await expect(detail.locator('.detail-status-card')).toContainText('经办分派')
  const reply = await openDetailAction(page, 'reply')
  await reply.getByPlaceholder('发布后填报者即可查看').fill('新的正式回复'); await reply.getByRole('button', { name: '发布回复', exact: true }).click(); await expect(detail.getByText('新的正式回复', { exact: true })).toBeVisible()
  const outcome = await openDetailAction(page, 'outcome')
  await outcome.getByRole('button', { name: '发布处理结果', exact: true }).click(); await expect(page.getByText('处理结果已发布', { exact: true })).toBeVisible(); await noOverflow(page)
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
  const drawer = detailDialog(page); const fields = drawer.locator('.original-field')
  await expect(fields.first()).toContainText('填报人部门'); await expect(fields.first()).toContainText('瑞玛电气 / 技术中心')
  await expect(fields.filter({ hasText: '需求优先级' })).toContainText('P0 紧急且重要，需尽快启动')
  await expect(fields.filter({ hasText: '填报人部门' })).toHaveCount(1)
  await expect(drawer).not.toContainText('demandDept')
})
test('detail previews attachments on click and downloads only from the download action', async ({ page }) => {
  await login(page); await mockApi(page)
  detail.originalData = {
    title: '附件测试',
    image_upload1: [{ name: '漫画图.png', url: 'http://192.168.1.240:18000/u/synthetic/pic.png' }],
    upload1: [
      { name: '说明.pdf', url: 'http://192.168.1.240:18000/u/synthetic/file.pdf' },
      { name: '资料.docx', url: 'http://192.168.1.240:18000/u/synthetic/file.docx' },
      { name: '清单.xlsx', url: 'http://192.168.1.240:18000/u/synthetic/file.xlsx' },
      { name: 'IMG_2151.jpeg' }
    ]
  }
  detail.formFields = [
    { value: 'title', label: '需求标题' },
    { value: 'image_upload1', label: '图片上传', type: 'IMAGE_UPLOAD' },
    { value: 'upload1', label: '文件上传', type: 'UPLOAD' }
  ]
  await page.goto('/demand/pending'); await expect(page.getByRole('heading', { name: '待我处理', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = detailDialog(page)
  const dialog = page.locator('.el-dialog').filter({ hasText: '附件预览' })
  const downloads = (part) => calls.filter((c) => c.type === 'downloadAttachment' && c.url.includes(part)).length
  await expect(drawer.locator('.attachment-thumb')).toBeVisible()
  expect(downloads('/pic.png')).toBe(1)
  // 点击图片文件名即预览，复用缩略图缓存，不再产生请求
  await drawer.getByRole('button', { name: '漫画图.png', exact: true }).click()
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.attachment-preview img')).toBeVisible()
  expect(downloads('/pic.png')).toBe(1)
  await dialog.getByRole('button', { name: '关闭' }).click()
  await expect(dialog).toBeHidden()
  // PDF 在弹窗内嵌预览
  await drawer.getByRole('button', { name: '说明.pdf', exact: true }).click()
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('iframe.attachment-preview-frame')).toBeVisible()
  await expect.poll(() => downloads('/file.pdf')).toBe(1)
  await dialog.getByRole('button', { name: '关闭' }).click()
  await expect(dialog).toBeHidden()
  // 不支持在线预览的类型：弹窗提示且不请求，点「下载附件」才请求
  await drawer.getByRole('button', { name: '资料.docx', exact: true }).click()
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('该文件类型不支持在线预览')
  expect(downloads('/file.docx')).toBe(0)
  await dialog.getByRole('button', { name: '下载附件' }).click()
  await expect.poll(() => downloads('/file.docx')).toBe(1)
  await dialog.getByRole('button', { name: '关闭' }).click()
  await expect(dialog).toBeHidden()
  // 附件行的「下载」独立于预览，未缓存的文件点击后才请求
  expect(downloads('/file.xlsx')).toBe(0)
  await drawer.locator('.attachment-item').filter({ hasText: '清单.xlsx' }).getByRole('button', { name: '下载' }).click()
  await expect.poll(() => downloads('/file.xlsx')).toBe(1)
  await expect(drawer.getByText('未上传成功')).toBeVisible()
  await expect(drawer.getByRole('button', { name: 'IMG_2151.jpeg', exact: true })).toHaveCount(0)
})
test('outcome requires an explicit decision and shows required markers', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const action = await openDetailAction(page, 'outcome')
  await expect(action.locator('.el-form-item').filter({ hasText: '采纳结果' }).first()).toHaveClass(/is-required/)
  await expect(action.locator('.el-form-item').filter({ hasText: '采纳结果说明' })).toHaveClass(/is-required/)
  await action.locator('.el-form-item').filter({ hasText: '采纳结果' }).first().locator('.el-select').click()
  const options = page.locator('.el-select-dropdown:visible .el-select-dropdown__item')
  await expect(options.filter({ hasText: /^待评估$/ })).toHaveCount(0)
  await expect(options.filter({ hasText: /^采纳$/ })).toHaveCount(1)
  await options.filter({ hasText: /^暂缓$/ }).click()
  await action.locator('.el-form-item').filter({ hasText: '采纳结果说明' }).locator('textarea').fill('暂缓说明')
  await action.getByRole('button', { name: '发布处理结果' }).click()
  await expect(page.getByText('处理结果已发布', { exact: true })).toBeVisible()
  expect(calls.find((c) => c.type === 'outcome').body.decision).toBe('DEFERRED')
})

test('outcome cannot be published while pending', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager', { pendingDecision: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const action = await openDetailAction(page, 'outcome')
  await action.getByRole('button', { name: '发布处理结果' }).click()
  await expect(page.getByText('请选择采纳结果', { exact: true })).toBeVisible()
  expect(calls.some((c) => c.type === 'outcome')).toBeFalsy()
})
test('publication list opens the full ticket and marks it read', async ({ page }) => {
  await login(page); await mockApi(page); let reads = 0; page.on('request', req => { if (req.url().includes('/demand-api/read')) reads++ }); await page.goto('/demand/publications'); await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toBeVisible(); expect(reads).toBe(0); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.locator('.el-tabs__item').filter({ hasText: '已公示' }).click(); await expect(page.locator('.demand-list-desktop .request-title').filter({ hasText: '设备维护记录查询优化' })).toBeVisible(); expect(reads).toBe(0); await page.getByRole('button', { name: '查看工单', exact: true }).click(); const drawer = detailDialog(page); await expect(drawer.getByRole('heading', { name: '信息化需求征集' })).toBeVisible(); await expect(drawer.locator('.detail-status-card')).toContainText('采纳说明：采纳，已安排实施。'); expect(calls.some(c => c.type === 'markRead' && c.body && c.body.type === 'PUBLICATION' && c.body.id === 'pub-1')).toBeTruthy()
})
test('brief publication opens the snapshot instead of the ticket', async ({ page }) => {
  await login(page); await mockApi(page); await page.goto('/demand/publications'); await page.getByRole('button', { name: '进入设备改善需求征集' }).click(); await page.locator('.el-tabs__item').filter({ hasText: '已公示' }).click(); await page.locator('.demand-list-desktop tr').filter({ hasText: '车间照明分区控制' }).getByRole('button', { name: '查看公示' }).click(); const drawer = page.locator('.demand-detail-drawer'); await expect(drawer.getByText('已安排实施，完成后将更新进展。')).toBeVisible(); await expect(drawer.getByRole('heading', { name: '采纳与实施' })).toHaveCount(0); expect(calls.some(c => c.type === 'markRead' && c.body && c.body.id === 'pub-2')).toBeTruthy()
})
test('manager archives, restores and deletes publications', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page); await mockApi(page, 'manager', { publication: { id: 'pub-1', mode: 'FULL', published: true, archived: false, version: 1 } })
  await page.goto('/demand/publications'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.el-tabs__item').filter({ hasText: '已公示' }).click()
  const table = page.locator('.demand-list-desktop')
  const title = (text) => table.locator('.request-title').filter({ hasText: text })
  await expect(title('设备维护记录查询优化')).toBeVisible()
  await expect(title('已归档的历史公示')).toHaveCount(0)
  await table.locator('tr').filter({ hasText: '设备维护记录查询优化' }).getByRole('button', { name: '查看工单' }).click()
  const detail = detailDialog(page)
  let publication = await openDetailAction(page, 'publication')
  await publication.getByRole('button', { name: '归档公示' }).click()
  await page.locator('.el-message-box').getByRole('button', { name: '确定' }).click()
  await expect(page.getByText('公示已归档', { exact: true })).toBeVisible()
  await expect(title('设备维护记录查询优化')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(detail).toBeHidden()
  await page.locator('.publication-manage .el-switch').click()
  await expect(title('已归档的历史公示')).toBeVisible()
  await expect(title('设备维护记录查询优化')).toBeVisible()
  await table.locator('tr').filter({ hasText: '设备维护记录查询优化' }).getByRole('button', { name: '查看工单' }).click()
  publication = await openDetailAction(page, 'publication')
  await expect(publication.getByText('该公示已归档，员工端不再展示；可恢复后重新公开。')).toBeVisible()
  await publication.getByRole('button', { name: '恢复公示' }).click()
  await page.locator('.el-message-box').getByRole('button', { name: '确定' }).click()
  await expect(page.getByText('公示已恢复', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(detail).toBeHidden()
  await table.locator('tr').filter({ hasText: '设备维护记录查询优化' }).getByRole('button', { name: '查看工单' }).click()
  publication = await openDetailAction(page, 'publication')
  await expect(publication.getByRole('button', { name: '归档公示' })).toBeVisible()
  await publication.getByRole('button', { name: '删除公示' }).click()
  await page.locator('.el-message-box').getByRole('button', { name: '删除', exact: true }).click()
  await expect(page.getByText('公示已删除', { exact: true })).toBeVisible()
  expect(calls.filter(call => call.type === 'archivePublication' || call.type === 'deletePublication').length).toBe(3)
  expect(calls.some(call => call.type === 'deletePublication' && call.id === 'pub-1')).toBeTruthy()
})
test('global admin deletes a publication from the ticket', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page); await mockApi(page, 'all', { publication: { id: 'pub-1', mode: 'FULL', published: true, archived: false, version: 1 } })
  await page.goto('/demand/publications'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.el-tabs__item').filter({ hasText: '已公示' }).click()
  const table = page.locator('.demand-list-desktop')
  const title = (text) => table.locator('.request-title').filter({ hasText: text })
  await table.locator('tr').filter({ hasText: '设备维护记录查询优化' }).getByRole('button', { name: '查看工单' }).click()
  const publication = await openDetailAction(page, 'publication')
  await publication.getByRole('button', { name: '删除公示' }).click()
  await page.locator('.el-message-box').getByRole('button', { name: '删除' }).click()
  await expect(page.getByText('公示已删除', { exact: true })).toBeVisible()
  await expect(title('设备维护记录查询优化')).toHaveCount(0)
  expect(calls.some(call => call.type === 'deletePublication' && call.id === 'pub-1')).toBeTruthy()
})
test('global admin deletes a collection-wide publication batch', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page)
  await page.goto('/demand/publications'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.el-tabs__item').filter({ hasText: '已公示' }).click()
  await page.getByRole('button', { name: '删除本收集单' }).click()
  await page.locator('.el-message-box').getByRole('button', { name: '删除', exact: true }).click()
  await expect(page.getByText(/已删除 \d+ 条公示/)).toBeVisible()
  expect(calls.some(call => call.type === 'deletePublication')).toBeTruthy()
})
test('manager deletes demand rows and collection publications', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/publications'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.el-tabs__item').filter({ hasText: '已公示' }).click()
  await expect(page.getByRole('button', { name: '归档本收集单' })).toBeVisible()
  await expect(page.getByRole('button', { name: '删除本收集单' })).toBeVisible()
  await page.getByRole('button', { name: '删除本收集单' }).click()
  await page.locator('.el-message-box').getByRole('button', { name: '删除', exact: true }).click()
  await expect(page.getByText(/已删除 \d+ 条公示/)).toBeVisible()
  expect(calls.some((c) => c.type === 'deletePublication')).toBeTruthy()
  await page.locator('.el-tabs__item').filter({ hasText: '全部需求' }).click()
  const row = page.locator('.demand-list-desktop tr').filter({ hasText: '优化设备维护记录查询' })
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: '删除', exact: true }).click()
  const box = page.locator('.el-message-box'); await expect(box).toContainText('移入回收站'); await expect(box).toContainText('原答卷仍保留在原表单数据中')
  await box.getByRole('button', { name: '确认删除' }).click()
  await expect(page.getByText('需求已移入回收站', { exact: true })).toBeVisible()
  expect(calls.some((c) => c.type === 'deleteDemand' && c.id === 'demand-1')).toBeTruthy()
  await expect(row).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 }); await page.reload()
  const card = page.locator('.demand-list-mobile .demand-card').filter({ hasText: '新增报表导出字段' })
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: '删除', exact: true }).click()
  const mobileBox = page.locator('.el-message-box'); await expect(mobileBox).toContainText('移入回收站')
  await mobileBox.getByRole('button', { name: '确认删除' }).click()
  await expect(page.getByText('需求已移入回收站', { exact: true })).toBeVisible()
  expect(calls.filter((c) => c.type === 'deleteDemand').length).toBe(2)
  expect(calls.some((c) => c.type === 'deleteDemand' && c.id === 'demand-3')).toBeTruthy()
  await noOverflow(page)
})
test('ordinary user has no publication archive or delete actions', async ({ page }) => {
  await login(page); await mockApi(page, 'ordinary', { canViewTable: false }); await page.goto('/demand/publications')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.demand-list-desktop tr').filter({ hasText: '设备维护记录查询优化' }).getByRole('button', { name: '查看工单' }).click()
  const drawer = detailDialog(page)
  await expect(drawer.locator('[data-detail-action="publication"]')).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: '归档公示' })).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: '删除公示' })).toHaveCount(0)
  await expect(page.locator('.publication-manage')).toHaveCount(0)
})
test('ledger hides all requirements tab without a view grant', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page); await mockApi(page, 'ordinary'); await page.goto('/demand/publications')
  await expect(page.getByRole('heading', { name: '需求台账' })).toBeVisible()
  await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toBeVisible()
  await expect(page.locator('.el-tabs__item').filter({ hasText: '全部需求' })).toHaveCount(0)
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.el-tabs__item')).toHaveText(['已公示'])
  await expect(page.locator('.el-tabs__item').filter({ hasText: '全部需求' })).toHaveCount(0)
})
test('ledger lists all requirements read-only with a view grant', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page)
  await mockApi(page, 'viewer', {
    formColumnConfig: [
      { key: 'title', label: '需求', type: 'SYSTEM' },
      { key: 'department', label: '部门', type: 'SYSTEM' },
      { key: 'submitterName', label: '填报者', type: 'SYSTEM' },
      { key: 'decision', label: '采纳结果', type: 'SYSTEM' }
    ]
  })
  await page.goto('/demand/publications')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.el-tabs__item')).toHaveText(['已公示', '全部需求'])
  await expect(page.locator('.el-tabs__item.is-active')).toHaveText('全部需求')
  await expect(page.locator('.demand-list-desktop .request-title').filter({ hasText: '优化设备维护记录查询' }).first()).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '部门' })).toBeVisible()
  await expect(page.getByRole('button', { name: '录入' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '删除', exact: true })).toHaveCount(0)
  await page.locator('.demand-list-desktop .el-table__row').filter({ hasText: '优化设备维护记录查询' }).first().click()
  const drawer = page.locator('.demand-detail-dialog:visible')
  await expect(drawer).toBeVisible()
  await expect(drawer.locator('[data-detail-action="reply"]')).toHaveCount(0)
  await expect(drawer.locator('[data-detail-action="assign"]')).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: '发布回复' })).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: '保存分派' })).toHaveCount(0)
  await noOverflow(page)
})
test('handler sees own demand in the ledger', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page); await mockApi(page, 'handlerOnly')
  await page.goto('/demand/publications')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.el-tabs__item.is-active')).toHaveText('全部需求')
  await expect(page.locator('.demand-list-desktop .request-title')).toHaveCount(1)
  await expect(page.getByRole('button', { name: '录入' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '批量导入' })).toHaveCount(0)
  await noOverflow(page)
})
test('ledger switches publication and requirement tabs inside a collection', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page); await mockApi(page)
  await page.goto('/demand/publications?form=A&tab=requirements')
  await expect(page.locator('.form-heading')).toHaveText('信息化需求征集')
  await expect(page.locator('.el-tabs__item.is-active')).toHaveText('全部需求')
  await page.screenshot({ path: 'test-results/ledger-detail-1024.png', fullPage: true, animations: 'disabled' })
  expect(new URL(page.url()).searchParams.get('form')).toBe('A')
  expect(new URL(page.url()).searchParams.get('tab')).toBe('requirements')
  await page.locator('.el-tabs__item').filter({ hasText: '已公示' }).click()
  await expect(page.locator('.el-tabs__item.is-active')).toHaveText('已公示')
  await expect(page.getByPlaceholder('搜索需求标题或编号')).toBeVisible()
  expect(new URL(page.url()).searchParams.get('tab')).toBe('publications')
  await page.getByRole('button', { name: '全部收集单' }).click()
  await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toBeVisible()
  expect(new URL(page.url()).searchParams.has('form')).toBe(false)
  expect(new URL(page.url()).searchParams.has('tab')).toBe(false)
  await noOverflow(page)
})
test('member drawer saves view scope and leader-only flag', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page); await mockApi(page); await page.goto('/demand/admin')
  const drawer = await openCollectionSettings(page, '信息化需求征集', '成员与权限')
  await expect(drawer.getByText('启用主管审批的收集单，部门主管默认只读查看本部门（含下级）需求', { exact: false }).first()).toBeVisible()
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
  await page.goto('/demand/publications?tab=requirements'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.getByRole('columnheader', { name: '采纳结果' })).toBeVisible()
  await checkWidth()
})
test('pending toolbar does not overlap and tables show submit/reply times', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  let listUrl = ''; page.on('request', req => { if (req.url().includes('/demand-api/requests?') && !req.url().includes('/summary')) listUrl = req.url() })
  await page.goto('/demand/pending'); await expect(page.getByRole('heading', { name: '待我处理', exact: true })).toBeVisible(); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.getByRole('columnheader', { name: '提报时间' })).toBeVisible(); await expect(page.getByRole('columnheader', { name: '回复时间' })).toBeVisible()
  const deskWidth = await page.locator('.demand-list-desktop .el-table__body-wrapper').evaluate(el => ({ scroll: el.scrollWidth, client: el.clientWidth })); expect(deskWidth.scroll).toBeLessThanOrEqual(deskWidth.client + 1)
  const overlaps = await page.locator('.demand-toolbar > *').evaluateAll(els => { const boxes = els.map(e => e.getBoundingClientRect()); let count = 0; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j]; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) count++ } return count })
  expect(overlaps).toBe(0); await noOverflow(page); await page.screenshot({ path: 'test-results/pending-toolbar-1024.png', fullPage: true, animations: 'disabled' })
  await page.evaluate(() => { document.querySelector('.demand-page').__vue__.submitRange = ['2026-11-01', '2026-11-30'] }); await page.getByRole('button', { name: '查询' }).click()
  await expect.poll(() => listUrl).toContain('submitStart=2026-11-01'); await expect.poll(() => listUrl).toContain('submitEnd=2026-11-30')
  await page.goto('/demand/publications'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.locator('.el-tabs__item').filter({ hasText: '已公示' }).click(); const table = page.locator('.demand-list-desktop')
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
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/demand/publications'); await expect(page.getByRole('button', { name: '进入设备改善需求征集' })).toBeVisible(); await page.getByPlaceholder('搜索收集单').first().fill('设备改善'); await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toHaveCount(0)
  await page.getByRole('button', { name: '进入设备改善需求征集' }).click(); await page.locator('.el-tabs__item').filter({ hasText: '已公示' }).click(); await expect(page.getByRole('heading', { name: '车间照明分区控制' })).toBeVisible(); await noOverflow(page); await page.screenshot({ path: 'test-results/mobile-publication-group.png', fullPage: true, animations: 'disabled' })
})
test('anonymous lookup requires code and never exposes handler controls', async ({ page }) => {
  await mockApi(page); await page.goto('/demand/lookup'); await page.getByPlaceholder('请输入需求编号').fill('REQ-20261113-TEST001'); await page.getByPlaceholder('请输入提交后领取的查询码').fill('synthetic-query-code'); await page.getByRole('button', { name: '查询回复与进度' }).click(); await expect(page.locator('.demand-detail-dialog')).toBeVisible(); await expect(page.locator('.demand-detail-dialog [data-detail-action]')).toHaveCount(0); await expect(page.getByText('已完成初步评估，目前正在实施。')).toBeVisible(); expect(page.url()).not.toContain('synthetic-query-code')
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
test('backend admin with form sort grant saves home collection order', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page); await mockApi(page, 'sortAdmin')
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
})
test('backend admin without form sort grant cannot sort home collections', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page); await mockApi(page, 'assigned')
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
  await page.goto('/demand/admin'); await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible(); const settings = await openCollectionSettings(page, '信息化需求征集'); await expect(page.getByText('允许匿名填写', { exact: true })).toBeVisible(); await expect(settings.locator('.el-form-item').filter({ hasText: '审批方式' }).locator('.demand-muted')).toContainText('开启主管审批后，各部门主管默认可在需求台账只读查看本部门及下级部门提交的需求'); await noOverflow(page)
  await page.reload(); await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible(); await page.getByRole('tab', { name: '成员与权限' }).click(); await expect(page.getByText('全选可填报', { exact: true }).first()).toBeVisible(); await expect(page.locator('.collection-tab-body:visible').first()).toContainText('启用主管审批的收集单，部门主管默认只读查看本部门（含下级）需求'); await noOverflow(page)
})
test('admin member drawer supports column select-all and one-click save', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  let saves = 0; page.on('request', req => { if (req.method() === 'POST' && req.url().includes('/demand-api/admin/forms/A/members/30')) saves++ })
  await page.goto('/demand/admin'); await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible(); await expect(page.getByRole('button', { name: '原表单后台' })).toBeVisible(); const drawer = await openCollectionSettings(page, '信息化需求征集', '成员与权限')
  const table = drawer.locator('.member-grant-table')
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
  await page.goto('/demand/admin'); await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible(); const drawer = await openCollectionSettings(page, '信息化需求征集', '成员与权限')
  const table = drawer.locator('.member-grant-table')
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
  await page.getByRole('tab', { name: '基本设置' }).click()
  await page.getByRole('tab', { name: '成员与权限' }).click()
  const reopenedDrawer = page.locator('.collection-tab-body:visible')
  const reopenedRow = reopenedDrawer.locator('.member-grant-table .el-table__row').filter({ hasText: '研发组' }).first()
  await reopenedRow.waitFor({ timeout: 10000 })
  await expect(reopenedRow.locator('.el-checkbox').first()).toHaveClass(/is-checked/)
})
test('member permission picker shows department hierarchy and adds by circle', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin'); await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible(); const drawer = await openCollectionSettings(page, '信息化需求征集', '成员与权限')
  const table = drawer.locator('.member-grant-table'); const combo = drawer.locator('.member-combo .el-input__inner')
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
test('global admin deletes a collection form and restores it from sidebar recycle', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page); await mockApi(page)
  await page.goto('/demand/admin'); await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible()
  const card = page.locator('.admin-form-list .demand-card').first()
  await card.getByRole('button', { name: '更多操作' }).click()
  await page.locator('.demand-card-more-menu:visible').getByRole('menuitem', { name: '删除', exact: true }).click()
  await expect(page.getByText('删除收集单', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '确认删除', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'deleteForm')).toEqual([{ type: 'deleteForm', key: 'A' }])
  await expect(page.getByText('已移入回收站，需求与答卷已保留', { exact: true })).toBeVisible()
  await expect(page.getByRole('tab', { name: '回收站' })).toHaveCount(0)
  await page.locator('.demand-sidebar').getByRole('menuitem', { name: '回收站' }).click()
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  const deletedFormCard = page.getByRole('button', { name: '进入信息化需求征集' })
  await expect(deletedFormCard).toContainText('已删除收集单')
  await expect(deletedFormCard).toContainText('需求 2')
  await deletedFormCard.click()
  const detail = page.locator('.recycle-form-detail')
  await expect(detail).toBeVisible()
  await expect(page.getByRole('heading', { name: '信息化需求征集' })).toBeVisible()
  await expect(detail).toContainText('删除人')
  await expect(detail.getByRole('button', { name: '彻底删除', exact: true })).toBeDisabled()
  await noOverflow(page)
  await detail.getByRole('button', { name: '恢复收集单', exact: true }).click()
  await page.getByRole('button', { name: '确认恢复', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'restore')).toEqual([{ type: 'restore', key: 'A' }])
  await expect(page.getByText('收集单已恢复', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  await expect(page.locator('.recycle-form-detail')).toHaveCount(0)
  const restoredCard = page.getByRole('button', { name: '进入信息化需求征集' })
  await expect(restoredCard).toContainText('已删除需求')
  await expect(restoredCard).not.toContainText('已删除收集单')
})
test('global recycle purges only empty collections', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page); await mockApi(page)
  await page.goto('/demand/recycle')
  await page.getByRole('button', { name: '进入已删除收集单' }).click()
  const detail = page.locator('.recycle-form-detail')
  await expect(detail.getByRole('button', { name: '彻底删除', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '返回回收站' }).click()
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  await page.getByRole('button', { name: '进入空收集单' }).click()
  const emptyDetail = page.locator('.recycle-form-detail')
  await emptyDetail.getByRole('button', { name: '彻底删除', exact: true }).click()
  const box = page.locator('.el-message-box')
  await expect(box).toContainText('彻底删除不可恢复')
  await box.locator('input').fill('空收集单')
  await box.getByRole('button', { name: '确认删除', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'purge')).toEqual([{ type: 'purge', key: 'E' }])
  await expect(page.getByText('收集单已彻底删除', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  await expect(page.getByRole('button', { name: '进入空收集单' })).toHaveCount(0)
})
test('recycle overview uses collection cards and ledger detail with filters and pagination', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await login(page); await mockApi(page, 'all', { manyDeletedDemands: true })
  await page.goto('/demand/recycle')
  await expect(page.getByRole('heading', { name: '回收站', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toContainText('已删除需求 23')
  await expect(page.getByRole('button', { name: '进入设备改善需求征集' })).toContainText('已删除需求 1')
  await expect(page.getByRole('button', { name: '进入已删除收集单' })).toContainText('需求 2')
  await expect(page.getByRole('button', { name: '进入空收集单' })).toContainText('答卷 0')
  await page.getByPlaceholder('搜索收集单').fill('设备改善')
  await expect(page.getByRole('button', { name: '进入设备改善需求征集' })).toBeVisible()
  await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toHaveCount(0)
  await page.getByPlaceholder('搜索收集单').fill('不存在')
  await expect(page.getByText('没有匹配的收集单', { exact: true })).toBeVisible()
  await page.getByPlaceholder('搜索收集单').fill('')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.form-heading')).toHaveText('信息化需求征集')
  expect(new URL(page.url()).searchParams.get('form')).toBe('A')
  expect(new URL(page.url()).searchParams.get('kind')).toBe('demands')
  const desktop = page.locator('.demand-list-desktop')
  await expect(desktop.locator('.el-table__row')).toHaveCount(20)
  for (const header of ['需求', '填报者', '经办人', '采纳结果', '实施进度', '提报时间', '删除时间', '操作']) {
    await expect(desktop.getByRole('columnheader', { name: header, exact: true })).toBeVisible()
  }
  await expect(page.locator('.ledger-pagination')).toBeVisible()
  await page.locator('.ledger-pagination .el-pager li').filter({ hasText: /^2$/ }).click()
  await expect(desktop.locator('.el-table__row')).toHaveCount(3)
  await expect.poll(() => calls.filter((c) => c.type === 'listDeletedDemandPage').slice(-1)[0].page).toBe(2)
  await page.getByPlaceholder('搜索需求标题或编号').fill('分页已删除需求 21')
  await page.getByPlaceholder('搜索需求标题或编号').press('Enter')
  await expect(desktop.locator('.el-table__row')).toHaveCount(1)
  await expect(desktop.locator('.el-table__row')).toContainText('分页已删除需求 21')
  const keywordCall = calls.filter((c) => c.type === 'listDeletedDemandPage').slice(-1)[0]
  expect(keywordCall.keyword).toBe('分页已删除需求 21')
  expect(keywordCall.page).toBe(1)
  await page.locator('.demand-desktop-only').filter({ hasText: '重置' }).click()
  await expect(desktop.locator('.el-table__row')).toHaveCount(20)
  await page.locator('.toolbar-select').first().click()
  await page.locator('.el-select-dropdown__item:visible').filter({ hasText: '待评估' }).first().click()
  await expect.poll(() => calls.filter((c) => c.type === 'listDeletedDemandPage').slice(-1)[0].decision).toBe('PENDING')
  await page.locator('.demand-desktop-only').filter({ hasText: '重置' }).click()
  await page.locator('.demand-page').evaluate((el) => { el.__vue__.deletedRange = ['2026-11-16', '2026-11-16'] })
  await page.locator('.demand-desktop-only').filter({ hasText: '查询' }).click()
  await expect.poll(() => {
    const call = calls.filter((c) => c.type === 'listDeletedDemandPage').slice(-1)[0]
    return [call.deletedStart, call.deletedEnd].join('|')
  }).toBe('2026-11-16|2026-11-16')
  await expect(desktop.locator('.el-table__row')).toHaveCount(2)
  await page.locator('.demand-desktop-only').filter({ hasText: '重置' }).click()
  await page.getByRole('button', { name: '返回回收站' }).click()
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.form-heading')).toHaveText('信息化需求征集')
  await page.locator('.demand-sidebar').getByRole('menuitem', { name: '回收站' }).click()
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  await expect(page.locator('.form-heading')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toBeVisible()
  await noOverflow(page); await noInnerOverflow(page)
  await page.screenshot({ path: 'test-results/recycle-overview-1440.png', fullPage: true, animations: 'disabled' })
})
test('legacy admin and manage recycle tabs redirect to standalone page', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page); await mockApi(page, 'all')
  await page.goto('/demand/admin?tab=recycle')
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  await expect(page.getByRole('heading', { name: '回收站', exact: true })).toBeVisible()
  await page.goto('/demand/admin')
  await expect(page.getByRole('heading', { name: '后台管理' })).toBeVisible()
  await expect(page.getByRole('tab', { name: '回收站' })).toHaveCount(0)
  await page.goto('/demand/manage?tab=recycle')
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  await expect(page.getByRole('heading', { name: '回收站', exact: true })).toBeVisible()
})
test('manager legacy recycle links redirect before admin permission guard', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/manage?tab=recycle')
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  await expect(page.getByRole('heading', { name: '回收站', exact: true })).toBeVisible()
  await page.goto('/demand/admin?tab=recycle')
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  await expect(page.getByRole('heading', { name: '回收站', exact: true })).toBeVisible()
})

test('small phone at 320px keeps navigation and detail within viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 }); await login(page); await mockApi(page); await page.goto('/demand/home'); await expect(page.getByRole('heading', { name: '信息化需求征集' })).toBeVisible(); await noOverflow(page)
  const homeCover = page.locator('.demand-card-cover').first(); const homeCoverBox = await homeCover.boundingBox(); expect(homeCoverBox.height).toBeLessThanOrEqual(45); await expect(page.locator('.demand-card-cover-pattern').first()).toBeHidden(); await page.screenshot({ path: 'test-results/mobile-home-320.png', fullPage: true, animations: 'disabled' })
  await page.getByRole('button', { name: '打开导航菜单' }).click(); await expect(page.locator('.demand-sidebar')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)'); expect((await page.locator('.demand-sidebar').boundingBox()).width).toBe(240)
  await page.getByText('我的需求', { exact: false }).first().click(); await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toBeVisible(); await noOverflow(page); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.locator('.demand-list-mobile').getByRole('button', { name: '查看', exact: true }).first().click(); await expect(page.locator('.demand-detail-dialog')).toBeVisible(); await noOverflow(page)
  await page.goto('/demand/publications'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await expect(page.locator('.demand-list-mobile .demand-card').first()).toContainText('测试经办人'); await expect(page.locator('.demand-list-mobile .demand-card').first()).toContainText('提报'); await noOverflow(page); await page.screenshot({ path: 'test-results/mobile-publication-card-320.png', fullPage: true, animations: 'disabled' }); await expect(page.getByPlaceholder('提报开始')).toBeHidden(); await page.getByRole('button', { name: /筛选/ }).click(); await expect(page.getByPlaceholder('提报开始')).toBeVisible(); await page.getByRole('button', { name: '重置', exact: true }).click(); await expect(page.getByPlaceholder('提报开始')).toBeHidden()
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await expect(page.locator('.demand-list-mobile .demand-card').first()).toBeVisible(); await expect(page.getByPlaceholder('提报开始')).toBeHidden(); const firstCardBox = await page.locator('.demand-list-mobile .demand-card').first().boundingBox(); expect(firstCardBox.y).toBeLessThan(600); await noOverflow(page); await page.screenshot({ path: 'test-results/mobile-pending-320.png', fullPage: true, animations: 'disabled' })
  await page.getByRole('button', { name: /筛选/ }).click(); await expect(page.getByPlaceholder('提报开始')).toBeVisible(); await noOverflow(page); await page.screenshot({ path: 'test-results/mobile-pending-filters-320.png', fullPage: true, animations: 'disabled' }); await page.getByRole('button', { name: '应用', exact: true }).click(); await expect(page.getByPlaceholder('提报开始')).toBeHidden()
  await page.goto('/demand/admin'); await openCollectionSettings(page, '信息化需求征集', '成员与权限'); await page.getByPlaceholder('搜索部门或成员，点击圆圈添加').click()
  await expect(page.locator('.member-tree-popper:visible')).toBeVisible()
  const comboBox = await page.locator('.member-combo').boundingBox(); const popperBox = await page.locator('.member-tree-popper:visible').boundingBox()
  expect(comboBox.x).toBeGreaterThanOrEqual(0); expect(comboBox.x + comboBox.width).toBeLessThanOrEqual(320)
  expect(popperBox.x).toBeGreaterThanOrEqual(0); expect(popperBox.x + popperBox.width).toBeLessThanOrEqual(321)
  const panelOverflow = await page.locator('.member-tree-panel').evaluate((el) => el.scrollWidth - el.clientWidth); expect(panelOverflow).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'test-results/member-tree-320.png', fullPage: true, animations: 'disabled' })
})

test('mobile detail at 390 keeps two-column status and readable actions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await login(page); await mockApi(page, 'all', { followupPending: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.demand-list-mobile').getByRole('button', { name: '查看', exact: true }).first().click()
  const detail = detailDialog(page)
  await expect(detail).toBeVisible(); await noOverflow(page)
  const columns = await detail.locator('.detail-status-row').first().evaluate((el) => getComputedStyle(el).gridTemplateColumns)
  expect(columns.split(' ').length).toBe(2)
  const buttonHeights = await detail.locator('.detail-action-bar .el-button').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))
  expect(buttonHeights.every((height) => height >= 40)).toBeTruthy()
  await page.screenshot({ path: 'test-results/mobile-detail-content-390.png', animations: 'disabled' })
})

test('mobile header keeps brand readable and account actions in avatar menu', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 }); await login(page); await mockApi(page); await page.goto('/demand/home')
  const brandName = page.locator('.demand-brand .ruima-brand-name'); await expect(brandName).toBeVisible()
  const brandMetrics = await brandName.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }))
  expect(brandMetrics.scroll).toBeLessThanOrEqual(brandMetrics.client + 1)
  await expect(page.locator('.account-name')).toBeHidden()
  const avatar = page.locator('.header-account-menu .account-avatar'); await expect(avatar).toBeVisible(); await expect(avatar).toHaveAttribute('aria-label', '账号菜单')
  await avatar.click(); await expect(page.getByText('退出登录', { exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results/mobile-header-account-320.png', animations: 'disabled' })
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 844 }); await page.reload()
  const wideMetrics = await page.locator('.demand-brand .ruima-brand-name').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }))
  expect(wideMetrics.scroll).toBeLessThanOrEqual(wideMetrics.client + 1); await noOverflow(page)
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

test('desktop export downloads filtered xlsx for pending, publications and ledger', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page)
  const urls = []; page.on('request', req => { if (req.url().includes('/demand-api/export/')) urls.push(decodeURIComponent(req.url())) })
  const download = async name => { const event = page.waitForEvent('download'); await page.getByRole('button', { name }).click(); return event }
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByPlaceholder('搜索标题、编号或收集单').fill('设备')
  await page.evaluate(() => { document.querySelector('.demand-page').__vue__.submitRange = ['2026-11-01', '2026-11-30'] })
  let file = await download('导出 Excel'); expect(file.suggestedFilename()).toMatch(/^待我处理的-\d{8}-\d{4}\.xlsx$/)
  expect(urls[urls.length - 1]).toContain('scope=involved'); expect(urls[urls.length - 1]).toContain('view=pending'); expect(urls[urls.length - 1]).toContain('formKey=A'); expect(urls[urls.length - 1]).toContain('keyword=设备'); expect(urls[urls.length - 1]).toContain('submitStart=2026-11-01'); expect(urls[urls.length - 1]).not.toContain('page=')
  await page.locator('.demand-status-tabs').getByText('已处理', { exact: true }).click()
  file = await download('导出 Excel'); expect(file.suggestedFilename()).toMatch(/^我处理过的-\d{8}-\d{4}\.xlsx$/)
  expect(urls[urls.length - 1]).toContain('view=handled')
  await page.goto('/demand/publications'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.el-tabs__item').filter({ hasText: '已公示' }).click()
  await page.getByPlaceholder('搜索需求标题或编号').fill('设备')
  await page.evaluate(() => { document.querySelector('.demand-page').__vue__.submitRange = ['2026-11-01', '2026-11-30'] })
  file = await download('导出 Excel'); expect(file.suggestedFilename()).toMatch(/^需求台账-\d{8}-\d{4}\.xlsx$/)
  expect(urls[urls.length - 1]).toContain('/export/publications'); expect(urls[urls.length - 1]).toContain('formKey=A'); expect(urls[urls.length - 1]).toContain('keyword=设备')
  await page.goto('/demand/publications?tab=requirements')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByPlaceholder('搜索需求').fill('设备')
  await page.evaluate(() => { document.querySelector('.demand-page').__vue__.reqRange = ['2026-11-01', '2026-11-30'] })
  file = await download('导出本收集单'); expect(file.suggestedFilename()).toMatch(/^需求台账-\d{8}-\d{4}\.xlsx$/)
  expect(urls[urls.length - 1]).toContain('scope=ledger'); expect(urls[urls.length - 1]).toContain('formKey=A'); expect(urls[urls.length - 1]).toContain('keyword=设备'); expect(urls[urls.length - 1]).toContain('submitStart=2026-11-01')
})

test('admin demand table groups by collection, drills down and returns', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/publications?tab=requirements')
  await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toBeVisible(); await expect(page.getByRole('button', { name: '进入设备改善需求征集' })).toBeVisible(); await expect(page.locator('.form-overview:visible')).toContainText('需求 2')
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
  await expect(page.locator('.demand-detail-dialog')).toBeVisible(); await expect(page.locator('.demand-detail-dialog')).toContainText('管理员录入')
  await expect(page.locator('.demand-detail-dialog .detail-entry-by')).toHaveText(/录入人：测试经办人/)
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
  await page.goto('/demand/publications?tab=requirements')
  await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toBeVisible()
  await page.getByRole('button', { name: '进入设备改善需求征集' }).click()
  await expect(page.locator('.el-tabs__item').filter({ hasText: '全部需求' })).toHaveCount(0)
  await page.getByRole('button', { name: '全部收集单' }).click()
  await page.getByRole('button', { name: '导出全部需求' }).click()
  await expect.poll(() => exportUrl).toContain('scope=ledger')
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
  await expect(page.getByRole('button', { name: '权限与设置' }).first()).toBeVisible()
})

test('permission matrix toggles independent capabilities', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page)
  await mockApi(page, 'all', { permissionUsers: [{ userId: '60', name: '授权人员', capabilities: ['form.manage'] }] })
  await page.goto('/demand/admin'); await page.getByRole('button', { name: '平台权限授权' }).click()
  const drawer = page.locator('.demand-detail-drawer').filter({ hasText: '平台权限授权' })
  await expect(drawer.getByText('单据管理', { exact: true }).first()).toBeVisible()
  await expect(drawer.getByText('用户管理', { exact: true }).first()).toBeVisible()
  await expect(drawer.getByText('首页排序', { exact: true }).first()).toBeVisible()
  const row = drawer.locator('.permission-matrix-row').filter({ hasText: '授权人员' })
  const checks = row.locator('.el-checkbox')
  await expect(checks).toHaveCount(3)
  await expect(checks.nth(0)).toHaveClass(/is-checked/)
  await checks.nth(1).click()
  await checks.nth(2).click()
  await row.getByRole('button', { name: '保存' }).click()
  await expect.poll(() => calls.filter(c => c.type === 'savePermissions').length).toBe(1)
  expect(calls.filter(c => c.type === 'savePermissions')[0].body.capabilities).toEqual(['form.manage', 'org', 'form.sort'])
  await expect(row.locator('.el-checkbox').nth(1)).toHaveClass(/is-checked/)
  await expect(row.locator('.el-checkbox').nth(2)).toHaveClass(/is-checked/)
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
  const detail = detailDialog(page)
  await expect(detail.locator('.detail-status-card')).toContainText('采纳与实施')
  const publication = await openDetailAction(page, 'publication')
  await publication.getByRole('button', { name: '不公示', exact: true }).click(); await page.getByRole('button', { name: '确定', exact: true }).click()
  await expect(page.getByText('已记录为不公示', { exact: true })).toBeVisible()
  expect(calls.filter(c => c.type === 'skip').map(c => c.body.revision)).toEqual([1])
  await expect(detail.getByText('已标记为不公示，仍可在「内部公示」重新发布。')).toBeVisible()
})

test('manager publishes the full ticket without an outcome', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager', { pendingDecision: true, noReply: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const publication = await openDetailAction(page, 'publication')
  await expect(publication.locator('.el-radio-button').filter({ hasText: '完整工单' }).locator('input')).toBeChecked()
  await publication.getByRole('button', { name: '发布公示', exact: true }).click()
  await page.getByRole('button', { name: '确定', exact: true }).click()
  await expect(page.getByText('公示已发布', { exact: true })).toBeVisible()
  expect(calls.filter(c => c.type === 'publish').map(c => c.body.mode)).toEqual(['FULL'])
})
test('brief publication is generated by AI from the whole ticket', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const publication = await openDetailAction(page, 'publication')
  await publication.locator('.el-radio-button').filter({ hasText: '简要公示' }).click()
  const field = (label) => publication.locator('.el-form-item').filter({ hasText: label }).locator('textarea')
  await expect(publication.locator('.el-form-item').filter({ hasText: '公示标题' }).locator('input')).toHaveValue('AI 简要标题')
  await expect(field('需求摘要')).toHaveValue('AI 摘要')
  await expect(field('正式说明与进展')).toHaveValue('AI 生成的简要正文')
  expect(calls.filter(c => c.type === 'publicationBrief').length).toBe(1)
  await publication.getByRole('button', { name: '发布公示', exact: true }).click()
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
  const dialog = page.locator('.el-dialog').filter({ hasText: '批量分派' }); await expect(dialog).toBeVisible()
  // 批量分派按收集单默认处理天数预填，避免批量路径漏设时限。
  await expect(dialog.getByPlaceholder('处理时限（选填，统一应用）')).toHaveValue(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:00$/)
  await dialog.locator('.el-select').click()
  await page.locator('.el-select-dropdown:visible .el-select-dropdown__item').filter({ hasText: '测试经办人' }).first().click()
  await dialog.getByRole('button', { name: '确认分派' }).click()
  await expect(page.locator('.el-dialog').filter({ hasText: '批量处理结果' })).toContainText('成功 1 条，失败 1 条'); await expect(page.getByText('需求已更新，请刷新后重试')).toBeVisible()
  expect(calls.filter(c => c.type === 'assign').map(c => c.body.revision).sort()).toEqual([1, 5]); expect(calls.filter(c => c.type === 'assign').every(c => c.body.handlerId === '30')).toBeTruthy()
  expect(calls.filter(c => c.type === 'assign').every(c => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:00$/.test(c.body.dueAt))).toBeTruthy()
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
  await page.goto('/demand/admin'); const drawer = await openCollectionSettings(page, '信息化需求征集', '成员与权限'); await expect(drawer.getByText('全选可管理', { exact: true }).first()).toBeVisible(); await expect(drawer.getByRole('columnheader', { name: '管理' })).toBeVisible()
  const memberRow = drawer.locator('.member-grant-table .el-table__row').filter({ hasText: '测试经办人' }).first()
  const manage = memberRow.locator('.el-checkbox').nth(2); await expect(manage).toHaveClass(/is-checked/); await manage.click()
  await drawer.getByRole('button', { name: '一键保存' }).first().click(); await expect(page.getByText('每个收集单至少保留一名有效单据管理员', { exact: true })).toBeVisible(); expect(saves).toBe(0)
})
test('admin member removal asks confirmation and removes the row', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin'); const drawer = await openCollectionSettings(page, '信息化需求征集', '成员与权限')
  const table = drawer.locator('.member-grant-table')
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
  await page.goto('/demand/admin'); const drawer = await openCollectionSettings(page, '信息化需求征集', '成员与权限')
  const table = drawer.locator('.member-grant-table')
  const memberRow = table.locator('.el-table__row').filter({ hasText: '测试经办人' }).first()
  await memberRow.getByRole('button', { name: '移除' }).click(); await page.getByRole('button', { name: '确认移除' }).click()
  await expect(page.getByText('每个收集单至少保留一名有效单据管理员', { exact: true })).toBeVisible()
  await expect(memberRow).toBeVisible()
})

test('global admin deletes a demand from the admin table', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page)
  await page.goto('/demand/publications?tab=requirements'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const row = page.locator('.demand-list-desktop tr').filter({ hasText: '优化设备维护记录查询' })
  await row.getByRole('button', { name: '删除' }).click()
  const box = page.locator('.el-message-box'); await expect(box).toContainText('移入回收站'); await expect(box).toContainText('原答卷仍保留在原表单数据中')
  await box.getByRole('button', { name: '确认删除' }).click()
  await expect(page.getByText('需求已移入回收站', { exact: true })).toBeVisible()
  expect(calls.filter((c) => c.type === 'deleteDemand').map((c) => ({ id: c.id, revision: c.body.revision }))).toEqual([{ id: 'demand-1', revision: 1 }])
})

test('global admin deletes a demand from the mobile admin card', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await login(page); await mockApi(page)
  await page.goto('/demand/publications?tab=requirements'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const card = page.locator('.demand-list-mobile .demand-card').filter({ hasText: '优化设备维护记录查询' })
  await card.getByRole('button', { name: '删除' }).click()
  const box = page.locator('.el-message-box'); await expect(box).toContainText('移入回收站')
  await box.getByRole('button', { name: '确认删除' }).click()
  await expect(page.getByText('需求已移入回收站', { exact: true })).toBeVisible()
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
  await expect(card.locator('.demand-card-action.is-secondary')).toHaveCount(1)
  await expect(card.locator('.demand-card-action.is-secondary')).toHaveText(['权限与设置'])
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
  expect(menuGeometry.items.map((item) => item.text)).toEqual(['查看需求', '作废', '删除'])
  expect(Math.abs(menuGeometry.items[0].rect.left - menuGeometry.items[1].rect.left)).toBeLessThan(1)
  expect(menuGeometry.items[2].borderTop).toBe('1px')
  const box = await menu.boundingBox(); const width = page.viewportSize().width
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width)
  await page.screenshot({ path: 'test-results/admin-card-menu-open-1024.png', fullPage: true, animations: 'disabled' })
  await page.keyboard.press('Escape')
  await page.locator('.demand-main').evaluate((el) => { el.scrollTop = 0 })
  await page.evaluate(() => document.activeElement && document.activeElement.blur())
  await page.screenshot({ path: 'test-results/admin-cards-1024.png', fullPage: true, animations: 'disabled' })
  await noOverflow(page); await noInnerOverflow(page)
})

test('manager collection card exposes delete entry and sidebar recycle', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/manage'); await expect(page.getByRole('heading', { name: '单据管理' })).toBeVisible()
  const labels = (await page.locator('.demand-sidebar .el-menu-item').allTextContents()).map((text) => text.trim())
  expect(labels).toContain('回收站')
  expect(labels.indexOf('回收站')).toBeGreaterThan(labels.indexOf('需求台账'))
  const card = page.locator('.admin-form-list .demand-card').first()
  await card.getByRole('button', { name: '权限与设置' }).click()
  await expect(page.locator('.collection-admin-actions').getByRole('button', { name: '删除收集单' })).toBeVisible()
  await page.getByRole('button', { name: '返回收集单' }).click()
  await expect(page.getByRole('button', { name: '全局回收站' })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: '回收站' })).toHaveCount(0)
  const firstCard = page.locator('.admin-form-list .demand-card').first()
  await firstCard.getByRole('button', { name: '更多操作' }).click()
  const menu = page.locator('.demand-card-more-menu:visible')
  await expect(menu.getByRole('menuitem')).toHaveText(['查看需求', '作废', '删除'])
  await menu.getByRole('menuitem', { name: '删除', exact: true }).click()
  await expect(page.getByText('删除收集单', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '确认删除', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'deleteForm')).toEqual([{ type: 'deleteForm', key: 'A' }])
  await expect(page.getByText('已移入回收站，需求与答卷已保留', { exact: true })).toBeVisible()
  await page.locator('.demand-sidebar').getByRole('menuitem', { name: '回收站' }).click()
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  const deletedCard = page.getByRole('button', { name: '进入信息化需求征集' })
  await expect(deletedCard).toContainText('已删除收集单')
  await deletedCard.click()
  const detail = page.locator('.recycle-form-detail')
  await expect(detail).toBeVisible()
  await expect(detail.getByRole('button', { name: '彻底删除', exact: true })).toHaveCount(0)
  await noOverflow(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(detail).toBeVisible()
  await noOverflow(page)
  await page.setViewportSize({ width: 1024, height: 768 })
  await detail.getByRole('button', { name: '恢复收集单', exact: true }).click()
  await page.getByRole('button', { name: '确认恢复', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'restore')).toEqual([{ type: 'restore', key: 'A' }])
  await expect(page.getByText('收集单已恢复', { exact: true })).toBeVisible()
  await expect(page.locator('.recycle-form-detail')).toHaveCount(0)
  const restoredCard = page.getByRole('button', { name: '进入信息化需求征集' })
  await expect(restoredCard).toContainText('已删除需求')
  await expect(restoredCard).not.toContainText('已删除收集单')
})

test('manager deletes demand and restores it from ledger-style recycle', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/publications?tab=requirements'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const publishedRow = page.locator('.demand-list-desktop tr').filter({ hasText: '优化设备维护记录查询' })
  await publishedRow.getByRole('button', { name: '删除', exact: true }).click()
  const box = page.locator('.el-message-box'); await expect(box).toContainText('移入回收站')
  await box.getByRole('button', { name: '确认删除' }).click()
  await expect(page.getByText('需求已移入回收站', { exact: true })).toBeVisible()
  await page.locator('.demand-sidebar').getByRole('menuitem', { name: '回收站' }).click()
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  await expect(page.getByRole('button', { name: '进入设备改善需求征集' })).toHaveCount(0)
  const card = page.getByRole('button', { name: '进入信息化需求征集' })
  await expect(card).toContainText('已删除需求 3')
  await card.click()
  const desktop = page.locator('.demand-list-desktop')
  const demandPanel = page.locator('.demand-page')
  const deletedRow = desktop.locator('.el-table__row').filter({ hasText: '优化设备维护记录查询' })
  await expect(deletedRow).toBeVisible()
  await expect(desktop.getByRole('columnheader', { name: '提报时间', exact: true })).toBeVisible()
  await expect(deletedRow).toContainText('测试经办人')
  await expect(deletedRow).toContainText('采纳')
  await expect(deletedRow).toContainText('实施中')
  await expect(desktop.locator('.el-table__row').filter({ hasText: '已删除的报表需求' })).toBeVisible()
  await expect(desktop.locator('.el-table__row').filter({ hasText: '已删除的旧需求' })).toBeVisible()
  await expect(desktop.getByRole('button', { name: '彻底删除', exact: true })).toHaveCount(0)
  await expect(demandPanel).toContainText('仅显示可管理收集单下的已删除需求')
  await expect(demandPanel).not.toContainText('原答卷仍保留在原表单数据中')
  await noOverflow(page); await noInnerOverflow(page)
  const tableOverflow = await page.locator('.demand-list-desktop .el-table__body-wrapper').evaluate(el => el.scrollWidth - el.clientWidth)
  expect(tableOverflow).toBeLessThanOrEqual(1)
  await page.setViewportSize({ width: 390, height: 844 })
  const mobileCard = page.locator('.demand-list-mobile .demand-card').filter({ hasText: '优化设备维护记录查询' })
  await expect(mobileCard).toBeVisible()
  await expect(mobileCard).toContainText('测试管理员')
  await expect(mobileCard.getByRole('button', { name: '恢复', exact: true })).toBeVisible()
  await expect(page.locator('.demand-list-mobile').getByRole('button', { name: '彻底删除', exact: true })).toHaveCount(0)
  await noOverflow(page)
  await page.setViewportSize({ width: 1024, height: 768 })
  await deletedRow.getByRole('button', { name: '恢复', exact: true }).click()
  await page.getByRole('button', { name: '确认恢复', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'restoreDemand')).toEqual([{ type: 'restoreDemand', id: 'demand-1' }])
  await expect(page.getByText('需求已恢复', { exact: true })).toBeVisible()
  await expect(deletedRow).toHaveCount(0)
  await page.getByRole('button', { name: '返回回收站' }).click()
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toContainText('已删除需求 2')
})

test('global admin purges deleted demands and returns to overview when empty', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'all')
  await page.goto('/demand/recycle')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const desktop = page.locator('.demand-list-desktop')
  const row = desktop.locator('.el-table__row').filter({ hasText: '已删除的报表需求' })
  await expect(row).toBeVisible()
  await expect(row.getByRole('button', { name: '恢复', exact: true })).toBeVisible()
  await expect(row.getByRole('button', { name: '彻底删除', exact: true })).toBeVisible()
  await row.getByRole('button', { name: '彻底删除', exact: true }).click()
  const prompt = page.locator('.el-message-box')
  await expect(prompt).toContainText('原答卷保留')
  await prompt.locator('input').fill('已删除的报表需求')
  await prompt.getByRole('button', { name: '确认删除', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'purgeDemand')).toEqual([{ type: 'purgeDemand', id: 'deleted-demand-2' }])
  await expect(page.getByText('需求已彻底删除，原答卷仍保留', { exact: true })).toBeVisible()
  await expect(row).toHaveCount(0)
  const lastRow = desktop.locator('.el-table__row').filter({ hasText: '已删除的旧需求' })
  await expect(lastRow).toBeVisible()
  await lastRow.getByRole('button', { name: '彻底删除', exact: true }).click()
  const prompt2 = page.locator('.el-message-box')
  await prompt2.locator('input').fill('已删除的旧需求')
  await prompt2.getByRole('button', { name: '确认删除', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'purgeDemand')).toEqual([
    { type: 'purgeDemand', id: 'deleted-demand-2' },
    { type: 'purgeDemand', id: 'deleted-demand-1' }
  ])
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  await expect(page.locator('.recycle-form-detail')).toHaveCount(0)
  await expect(page.locator('.demand-list-desktop')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '进入信息化需求征集' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '进入设备改善需求征集' })).toBeVisible()
})

test('non-manager document user sees empty standalone recycle page', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'consoleOnly')
  await page.goto('/demand/manage')
  await expect(page.getByRole('heading', { name: '单据管理' })).toBeVisible()
  await expect(page.getByRole('tab', { name: '回收站' })).toHaveCount(0)
  await page.locator('.demand-sidebar').getByRole('menuitem', { name: '回收站' }).click()
  await expect(page).toHaveURL(/\/demand\/recycle$/)
  await expect(page.getByRole('heading', { name: '回收站', exact: true })).toBeVisible()
  await expect(page.getByText('回收站为空', { exact: true })).toBeVisible()
  await expect(page.locator('.recycle-card-grid .demand-card')).toHaveCount(0)
  await expect(page.locator('.demand-page').getByRole('button', { name: '恢复', exact: true })).toHaveCount(0)
  await expect(page.locator('.demand-page').getByRole('button', { name: '彻底删除', exact: true })).toHaveCount(0)
  await noOverflow(page)
})
test('viewer cannot enter management or recycle pages', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'viewer')
  await page.goto('/demand/home')
  await expect(page.locator('.demand-sidebar').getByRole('menuitem', { name: '回收站' })).toHaveCount(0)
  await page.goto('/demand/manage')
  await expect(page).toHaveURL(/\/demand\/home$/)
  await expect(page.locator('.admin-recycle-panel, .recycle-card-grid')).toHaveCount(0)
  await page.goto('/demand/recycle')
  await expect(page).toHaveURL(/\/demand\/home$/)
  await expect(page.locator('.recycle-card-grid, .recycle-form-detail')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '删除', exact: true })).toHaveCount(0)
  await expect(page.getByText('已删除的报表需求', { exact: true })).toHaveCount(0)
})
test('mobile recycle at 320px keeps cards detail filters and actions within viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 }); await login(page); await mockApi(page, 'manager')
  await page.goto('/demand/recycle')
  await expect(page.locator('.recycle-card-grid .demand-card').first()).toBeVisible()
  await noOverflow(page)
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.demand-list-mobile .demand-card').first()).toBeVisible()
  await noOverflow(page)
  await expect(page.getByPlaceholder('删除开始')).toBeHidden()
  await page.getByRole('button', { name: /筛选/ }).click()
  await expect(page.getByPlaceholder('删除开始')).toBeVisible()
  await noOverflow(page)
  await page.getByRole('button', { name: '应用', exact: true }).click()
  await expect(page.getByPlaceholder('删除开始')).toBeHidden()
  await page.getByRole('button', { name: '返回回收站' }).click()
  await expect(page.locator('.recycle-card-grid .demand-card').first()).toBeVisible()
  await noOverflow(page)
  await page.screenshot({ path: 'test-results/mobile-recycle-320.png', fullPage: true, animations: 'disabled' })
})

test('collection settings expose seven tabs and save basic plus deadline', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin')
  const panel = await openCollectionSettings(page, '信息化需求征集')
  await expect(page.locator('.collection-admin-tabs .el-tabs__item')).toHaveText(['基本设置', '轮次与必填', '必填统计', '成员与权限', '处理时限', '显示列', '需求与公示'])
  await expect(panel.getByText('允许匿名填写', { exact: true })).toBeVisible()
  await noOverflow(page)
  await panel.locator('textarea').first().fill('收集说明调整')
  await panel.getByRole('button', { name: '保存设置' }).click()
  await expect(page.getByText('配置已保存', { exact: true }).first()).toBeVisible()
  await expect.poll(() => calls.filter(c => c.type === 'configure' && c.key === 'A').length).toBe(1)
  expect(calls.filter(c => c.type === 'configure' && c.key === 'A')[0].body.summary).toBe('收集说明调整')

  await page.getByRole('tab', { name: '处理时限' }).click()
  const deadline = page.locator('.collection-tab-body:visible')
  const days = deadline.locator('.el-form-item').filter({ hasText: '默认处理天数' }).locator('input').first()
  await days.fill('7'); await days.blur()
  await deadline.getByRole('button', { name: '保存设置' }).click()
  await expect.poll(() => calls.filter(c => c.type === 'configure' && c.key === 'A').length).toBe(2)
  const saved = calls.filter(c => c.type === 'configure' && c.key === 'A').pop()
  expect(Number(saved.body.handleDays)).toBe(7)
  await noOverflow(page)
})

test('collection settings data tab opens ledger requirements and publications', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin')
  await openCollectionSettings(page, '信息化需求征集', '需求与公示')
  const data = page.locator('.collection-tab-body:visible')
  await expect(data.getByText('需求总数')).toBeVisible()
  await data.getByRole('button', { name: '全部需求' }).click()
  await expect(page).toHaveURL(/\/demand\/publications\?.*tab=requirements/)
  await expect(page.locator('.el-tabs__item.is-active')).toHaveText('全部需求')
  await page.goto('/demand/admin?form=A&tab=data')
  await expect(page.locator('.collection-tab-body:visible').getByText('需求总数')).toBeVisible()
  await page.getByRole('button', { name: '已公示' }).click()
  await expect(page).toHaveURL(/\/demand\/publications\?.*tab=publications/)
  await expect(page.locator('.el-tabs__item.is-active')).toHaveText('已公示')
})

test('collection settings tabs fit desktop and mobile without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await login(page); await mockApi(page)
  for (const tab of ['basic', 'rounds', 'required', 'members', 'deadline', 'columns', 'data']) {
    await page.goto(`/demand/admin?form=A&tab=${tab}`)
    await expect(page.locator('.collection-admin-tabs .el-tabs__item.is-active')).toBeVisible()
    await noOverflow(page)
    const pane = page.locator('.collection-tab-body:visible')
    expect(await pane.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  }
  await page.setViewportSize({ width: 1024, height: 768 })
  for (const tab of ['basic', 'rounds', 'required', 'members', 'deadline', 'columns', 'data']) {
    await page.goto(`/demand/admin?form=A&tab=${tab}`)
    await expect(page.locator('.collection-admin-tabs .el-tabs__item.is-active')).toBeVisible()
    await noOverflow(page)
    const pane = page.locator('.collection-tab-body:visible')
    expect(await pane.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  }
})

test('collection cards use unified cover and status pills', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await login(page); await mockApi(page)
  await page.goto('/demand/forms'); await expect(page.getByRole('heading', { name: '需求收集' })).toBeVisible()
  const cards = page.locator('.collection-grid .demand-card')
  await expect(cards).toHaveCount(2)
  await expect(cards.first().locator('.demand-card-cover')).toHaveCSS('height', '44px')
  await expect(cards.first().locator('.demand-card-cover-pattern')).toBeHidden()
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
  const drawer = detailDialog(page)
  await expect(drawer.locator('[data-detail-action="followup"]')).toBeVisible()
  await expect(drawer.locator('[data-detail-action="reply"]')).toHaveCount(0)
  await expect(drawer.locator('[data-detail-action="outcome"]')).toHaveCount(0)
  const action = await openDetailAction(page, 'followup')
  await action.getByPlaceholder('补充说明或追问内容').fill('请问预计什么时候可以完成？')
  await action.getByRole('button', { name: '提交追问' }).click()
  await expect(page.getByText('追问已提交', { exact: true })).toBeVisible()
  await expect(detailTimeline(page).getByText('填报者追问', { exact: true })).toBeVisible()
  await expect(drawer.getByText('请问预计什么时候可以完成？', { exact: true })).toBeVisible()
  await expect(drawer.getByText('已提交追问，等待经办人回复。', { exact: true })).toBeVisible()
  await expectTimelineLeftAligned(drawer)
  await page.screenshot({ path: 'test-results/detail-timeline-left-1280.png', animations: 'disabled' })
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
  const drawer = detailDialog(page)
  await expect(drawer.getByText('填报者已追问，请发布正式回复', { exact: true })).toBeVisible()
  const action = await openDetailAction(page, 'reply')
  await action.getByPlaceholder('发布后填报者即可查看').fill('已收到追问，预计本周完成。')
  await action.getByRole('button', { name: '发布回复', exact: true }).click()
  await expect(page.getByText('回复已发布', { exact: true })).toBeVisible()
  await expect(drawer.getByText('填报者已追问，请发布正式回复', { exact: true })).toHaveCount(0)
  await expect(drawer.getByText('已收到追问，预计本周完成。', { exact: true })).toBeVisible()
  await noOverflow(page)
})

test('non-owner cannot follow up or reply', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'all', { canViewTable: false })
  await page.goto('/demand/mine'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = detailDialog(page)
  await expect(drawer.getByText('已完成初步评估，目前正在实施。')).toBeVisible()
  await expect(drawer.locator('[data-detail-action="followup"]')).toHaveCount(0)
  await expect(drawer.locator('[data-detail-action="reply"]')).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: '提交追问' })).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: '发布回复', exact: true })).toHaveCount(0)
})

test('detail feed explains empty state and exposes note composer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'all', { noReply: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = detailDialog(page)
  await expect(detailTimeline(page).getByText('暂无回复、备注或操作记录。', { exact: true })).toBeVisible()
  const note = await openDetailAction(page, 'reply')
  await note.getByText('内部备注（仅内部可见）', { exact: true }).click()
  await expect(note.getByPlaceholder('仅管理人员可见')).toBeVisible()
  await note.getByPlaceholder('仅管理人员可见').fill('合成内部备注')
  await note.getByRole('button', { name: '保存内部备注', exact: true }).click()
  await expect(page.getByText('内部备注已保存', { exact: true })).toBeVisible()
  await expect(detailTimeline(page).getByText('合成内部备注', { exact: true })).toBeVisible()
  await expect(detailTimeline(page).getByText('内部备注', { exact: true })).toBeVisible()
  await expect(detailTimeline(page).getByText('仅内部', { exact: true })).toBeVisible()
  const reply = await openDetailAction(page, 'reply')
  await expect(reply.getByRole('button', { name: '发布回复', exact: true })).toBeVisible()
})

test('publication defaults to the full ticket without a snapshot form', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page)
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const publication = await openDetailAction(page, 'publication')
  await expect(publication.locator('.el-radio-button').filter({ hasText: '完整工单' }).locator('input')).toBeChecked()
  await expect(publication.locator('.el-form-item').filter({ hasText: '公示标题' })).toHaveCount(0)
  await expect(publication.getByText('发布后，所有可查看该收集单的登录人员都能在「需求公示」中打开这张工单；内部备注、草稿与操作记录不会公开。未处理完也可以发布。', { exact: true })).toBeVisible()
})

test('detail dialog and action dialogs fit 1024 and 320 without horizontal overflow', async ({ page }) => {
  const fits = async (locator, width) => {
    await page.waitForTimeout(350)
    const box = await locator.boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize().height + 1)
    const overflow = await locator.locator('.el-dialog__body').evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(overflow).toBeLessThanOrEqual(1)
  }
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'all', { followupPending: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.locator('.demand-list-desktop .el-table__row').first().click()
  const detail = detailDialog(page)
  await expect(detail.locator('.detail-status-card')).toContainText('经办分派')
  await fits(detail, 1024); await noOverflow(page)
  await expectTimelineLeftAligned(detail)
  await page.screenshot({ path: 'test-results/detail-timeline-left-1024.png', animations: 'disabled' })
  await page.screenshot({ path: 'test-results/detail-dialog-1024.png', animations: 'disabled' })
  const bar = detail.locator('.detail-action-bar')
  const barLayout = await bar.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const buttons = [...el.querySelectorAll('[data-detail-action]')]
    const last = buttons[buttons.length - 1].getBoundingClientRect()
    return { justify: getComputedStyle(el).justifyContent, buttons: buttons.length, delta: box.right - last.right }
  })
  expect(barLayout.buttons).toBeGreaterThanOrEqual(4)
  expect(['flex-end', 'flow-end']).toContain(barLayout.justify)
  expect(Math.abs(barLayout.delta)).toBeLessThanOrEqual(1)
  const assign = await openDetailAction(page, 'assign')
  await fits(assign, 1024)
  await page.screenshot({ path: 'test-results/detail-action-assign-1024.png', animations: 'disabled' })
  await assign.getByRole('button', { name: '取消' }).click()
  await closeDetail(page)
  await page.setViewportSize({ width: 960, height: 800 }); await page.reload()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.demand-list-desktop .el-table__row').first().click()
  const compactDetail = detailDialog(page)
  await expect(compactDetail.locator('.detail-pane-switch')).toBeVisible()
  await fits(compactDetail, 960)
  await compactDetail.getByRole('tab', { name: /处理记录/ }).click()
  await expectTimelineLeftAligned(compactDetail)
  await closeDetail(page)
  await page.setViewportSize({ width: 320, height: 740 }); await page.reload()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.demand-list-mobile .demand-card').first().getByText('追问', { exact: true })).toBeVisible()
  await page.locator('.demand-list-mobile').getByRole('button', { name: '查看', exact: true }).first().click()
  const mobileDetail = detailDialog(page)
  await fits(mobileDetail, 320); await noOverflow(page)
  await expect(mobileDetail.locator('.detail-head .demand-window-grip')).toHaveCount(0)
  await expect(mobileDetail.locator('.demand-window-maximize')).toHaveCount(0)
  const mobileActionBoxes = await mobileDetail.locator('.detail-action-bar .el-button').evaluateAll((els) =>
    els.map((el) => { const box = el.getBoundingClientRect(); return { height: box.height, width: box.width } })
  )
  expect(mobileActionBoxes.length).toBeGreaterThan(0)
  expect(mobileActionBoxes.every((box) => box.height >= 40)).toBeTruthy()
  await page.screenshot({ path: 'test-results/mobile-detail-content-320.png', animations: 'disabled' })
  await mobileDetail.getByRole('tab', { name: /处理记录/ }).click()
  await expect(detailTimeline(page)).toBeVisible()
  await expect(mobileDetail.locator('.detail-main')).toBeHidden()
  await expectTimelineLeftAligned(mobileDetail)
  await page.screenshot({ path: 'test-results/detail-timeline-left-320.png', animations: 'disabled' })
  await page.screenshot({ path: 'test-results/detail-dialog-320-timeline.png', animations: 'disabled' })
  await mobileDetail.getByRole('tab', { name: '需求内容' }).click()
  await expect(mobileDetail.locator('.detail-main')).toBeVisible()
  const mobileAction = await openDetailAction(page, 'reply')
  await fits(mobileAction, 320)
  const mobileFooterBoxes = await mobileAction.locator('.action-dialog-footer .el-button').evaluateAll((els) =>
    els.map((el) => { const box = el.getBoundingClientRect(); return { y: box.y, height: box.height } })
  )
  expect(mobileFooterBoxes.length).toBe(3)
  expect(Math.max(...mobileFooterBoxes.map((box) => box.y)) - Math.min(...mobileFooterBoxes.map((box) => box.y))).toBeLessThanOrEqual(1)
  expect(mobileFooterBoxes.every((box) => box.height >= 40)).toBeTruthy()
  await page.screenshot({ path: 'test-results/mobile-action-reply-320.png', animations: 'disabled' })
  await page.screenshot({ path: 'test-results/detail-action-reply-320.png', animations: 'disabled' })
})

test('demand list shows content overview and detail uses collection name', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page)
  await mockApi(page, 'all', { overview: '总体满意度：一般；优先改善：薪酬福利' })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const row = page.locator('.demand-list-desktop .el-table__row').first()
  await expect(row.locator('.request-summary')).toHaveText('总体满意度：一般；优先改善：薪酬福利')
  await expect(row).toContainText('REQ-20261113-TEST001')
  await expect(row.locator('.request-summary')).not.toContainText('优化设备维护记录查询')
  await page.screenshot({ path: 'test-results/demand-list-overview-1280.png', fullPage: true, animations: 'disabled' })
  await row.click()
  const detail = detailDialog(page)
  await expect(detail.getByRole('heading', { name: '信息化需求征集' })).toBeVisible()
  await expect(detail.locator('.detail-title')).not.toContainText('优化设备维护记录查询')
  await expect(detail.locator('.request-summary')).toHaveCount(0)
})

test('detail window maximizes restores and drags with translucent feedback', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page)
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.demand-list-desktop .el-table__row').first().click()
  const detail = detailDialog(page)
  await page.screenshot({ path: 'test-results/detail-dialog-1280-refined.png', animations: 'disabled' })
  const maxBtn = detail.locator('.detail-head .demand-window-maximize')
  await expect(maxBtn).toHaveAttribute('aria-label', '最大化窗口')
  await maxBtn.click()
  await expect(detail).toHaveClass(/is-fullscreen/)
  await page.screenshot({ path: 'test-results/detail-dialog-maximized.png', animations: 'disabled' })
  const fullBox = await detail.boundingBox()
  expect(fullBox.width).toBeGreaterThanOrEqual(1279)
  expect(fullBox.height).toBeGreaterThanOrEqual(899)
  await expect(maxBtn).toHaveAttribute('aria-label', '还原窗口')
  await maxBtn.click()
  await expect(detail).not.toHaveClass(/is-fullscreen/)
  await page.waitForTimeout(250)
  const normal = await detail.boundingBox()
  expect(normal.width).toBeLessThanOrEqual(1181)
  expect(normal.y).toBeGreaterThan(0)

  const head = detail.locator('.detail-head')
  const headBox = await head.boundingBox()
  const startX = headBox.x + 60
  const startY = headBox.y + 18
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + 70, startY + 40, { steps: 5 })
  await expect(detail).toHaveClass(/is-dragging/)
  await page.screenshot({ path: 'test-results/detail-dialog-dragging.png', animations: 'disabled' })
  const opacity = await detail.evaluate((el) => Number(getComputedStyle(el).opacity))
  expect(opacity).toBeLessThan(1)
  await page.mouse.up()
  await expect(detail).not.toHaveClass(/is-dragging/)
  await expect.poll(() => detail.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
  expect(await detail.evaluate((el) => getComputedStyle(el).transform)).not.toBe('none')

  await closeDetail(page)
  await page.locator('.demand-list-desktop .el-table__row').first().click()
  const reopened = detailDialog(page)
  await expect(reopened.getByRole('heading', { name: '信息化需求征集' })).toBeVisible()
  await expect.poll(() => reopened.evaluate((el) => getComputedStyle(el).transform)).toBe('none')

  // destroy-on-close 会重建 .el-dialog，关闭重开后必须仍能拖动。
  const reopenedHead = reopened.locator('.detail-head')
  const reopenedBox = await reopenedHead.boundingBox()
  await page.mouse.move(reopenedBox.x + 60, reopenedBox.y + 18)
  await page.mouse.down()
  await page.mouse.move(reopenedBox.x + 130, reopenedBox.y + 58, { steps: 5 })
  await expect(reopened).toHaveClass(/is-dragging/)
  await page.mouse.up()
  await expect(reopened).not.toHaveClass(/is-dragging/)
  const reopenedOffset = await reopened.evaluate((el) => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform)
    return Math.abs(matrix.m41) + Math.abs(matrix.m42)
  })
  expect(reopenedOffset).toBeGreaterThan(30)
})

test('detail window resizes from the corner and keeps its size across reopen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 }); await login(page); await mockApi(page)
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.demand-list-desktop .el-table__row').first().click()
  const detail = detailDialog(page)
  await expect(detail.getByRole('heading', { name: '信息化需求征集' })).toBeVisible()
  await expect(detail.locator('.el-loading-mask')).toBeHidden()
  const before = await detail.boundingBox()
  const corner = { x: before.x + before.width - 8, y: before.y + before.height - 8 }
  await page.mouse.move(corner.x, corner.y)
  await page.mouse.down()
  await page.mouse.move(corner.x + 100, corner.y + 60, { steps: 6 })
  await expect(detail).toHaveClass(/is-resizing/)
  await page.mouse.up()
  await expect(detail).not.toHaveClass(/is-resizing/)
  const resized = await detail.boundingBox()
  expect(resized.width).toBeGreaterThan(before.width + 70)
  expect(resized.height).toBeGreaterThan(before.height + 40)
  expect(Math.abs(resized.x - before.x)).toBeLessThanOrEqual(2)
  expect(resized.x + resized.width).toBeLessThanOrEqual(1440 - 7)
  expect(resized.y + resized.height).toBeLessThanOrEqual(1000 - 7)
  expect(await detail.locator('.detail-main').evaluate((el) => getComputedStyle(el).overflowY)).toBe('auto')
  await page.screenshot({ path: 'test-results/detail-dialog-resized.png', animations: 'disabled' })

  // 继续向右下拖，窗口不能越过视口安全边距。
  const corner2 = { x: resized.x + resized.width - 8, y: resized.y + resized.height - 8 }
  await page.mouse.move(corner2.x, corner2.y)
  await page.mouse.down()
  await page.mouse.move(1439, 999, { steps: 6 })
  await page.mouse.up()
  const clamped = await detail.boundingBox()
  expect(clamped.x + clamped.width).toBeLessThanOrEqual(1440 - 7)
  expect(clamped.y + clamped.height).toBeLessThanOrEqual(1000 - 7)

  // 尺寸在关闭重开后保持，位置复位。
  await closeDetail(page)
  await page.locator('.demand-list-desktop .el-table__row').first().click()
  const reopened = detailDialog(page)
  await expect(reopened.getByRole('heading', { name: '信息化需求征集' })).toBeVisible()
  const persisted = await reopened.boundingBox()
  expect(Math.abs(persisted.width - clamped.width)).toBeLessThanOrEqual(2)
  expect(Math.abs(persisted.height - clamped.height)).toBeLessThanOrEqual(2)

  // 最大化铺满，还原后回到自定义尺寸。
  const maxBtn = reopened.locator('.detail-head .demand-window-maximize')
  await maxBtn.click()
  await expect(reopened).toHaveClass(/is-fullscreen/)
  const full = await reopened.boundingBox()
  expect(full.width).toBeGreaterThanOrEqual(1439)
  expect(full.height).toBeGreaterThanOrEqual(999)
  await maxBtn.click()
  await expect(reopened).not.toHaveClass(/is-fullscreen/)
  await page.waitForTimeout(250)
  const restored = await reopened.boundingBox()
  expect(Math.abs(restored.width - clamped.width)).toBeLessThanOrEqual(2)
  expect(Math.abs(restored.height - clamped.height)).toBeLessThanOrEqual(2)

  // 缩放、最大化还原后仍可拖动。
  const restoredHead = await reopened.locator('.detail-head').boundingBox()
  await page.mouse.move(restoredHead.x + 60, restoredHead.y + 18)
  await page.mouse.down()
  await page.mouse.move(restoredHead.x + 100, restoredHead.y + 48, { steps: 5 })
  await expect(reopened).toHaveClass(/is-dragging/)
  await page.mouse.up()
  const dragged = await reopened.boundingBox()
  expect(Math.abs(dragged.x - restored.x) + Math.abs(dragged.y - restored.y)).toBeGreaterThan(20)

  // 向内拖到最小尺寸。
  const corner3 = { x: dragged.x + dragged.width - 8, y: dragged.y + dragged.height - 8 }
  await page.mouse.move(corner3.x, corner3.y)
  await page.mouse.down()
  await page.mouse.move(restored.x, restored.y, { steps: 6 })
  await page.mouse.up()
  const minimum = await reopened.boundingBox()
  expect(minimum.width).toBeGreaterThanOrEqual(719)
  expect(minimum.height).toBeGreaterThanOrEqual(419)
})

test('detail window drags with touch input and disables native pan', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page)
  const client = await page.context().newCDPSession(page)
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.demand-list-desktop .el-table__row').first().click()
  const detail = detailDialog(page)
  await expect(detail.getByRole('heading', { name: '信息化需求征集' })).toBeVisible()
  await expect(detail.locator('.el-loading-mask')).toBeHidden()
  await expect(detail.locator('.detail-head')).toHaveCSS('touch-action', 'none')
  const headBox = await detail.locator('.detail-head').boundingBox()
  const startX = headBox.x + 60
  const startY = headBox.y + 18
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: startX, y: startY }] })
  for (const [dx, dy] of [[20, 10], [50, 30], [80, 50]]) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: startX + dx, y: startY + dy }] })
    await page.waitForTimeout(30)
  }
  await expect(detail).toHaveClass(/is-dragging/)
  await page.screenshot({ path: 'test-results/detail-dialog-touch-drag.png', animations: 'disabled' })
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(detail).not.toHaveClass(/is-dragging/)
  const offset = await detail.evaluate((el) => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform)
    return Math.abs(matrix.m41) + Math.abs(matrix.m42)
  })
  expect(offset).toBeGreaterThan(20)
})

test('action dialog resizes with footer and body intact', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.demand-list-desktop .el-table__row').first().click()
  const action = await openDetailAction(page, 'assign')
  const before = await action.boundingBox()
  const corner = { x: before.x + before.width - 8, y: before.y + before.height - 8 }
  await page.mouse.move(corner.x, corner.y)
  await page.mouse.down()
  await page.mouse.move(corner.x + 80, corner.y + 50, { steps: 6 })
  await expect(action).toHaveClass(/is-resizing/)
  await page.mouse.up()
  await expect(action).not.toHaveClass(/is-resizing/)
  const resized = await action.boundingBox()
  expect(resized.width).toBeGreaterThan(before.width + 60)
  expect(resized.height).toBeGreaterThan(before.height + 30)
  await expect(action.getByRole('button', { name: '保存分派' })).toBeVisible()
  const footer = await action.locator('.el-dialog__footer').boundingBox()
  expect(footer.y + footer.height).toBeLessThanOrEqual(768)
  await page.screenshot({ path: 'test-results/detail-action-resized.png', animations: 'disabled' })
})

test('action dialog maximizes with footer and body intact', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.demand-list-desktop .el-table__row').first().click()
  const action = await openDetailAction(page, 'assign')
  await action.locator('.demand-window-maximize').click()
  await expect(action).toHaveClass(/is-fullscreen/)
  await page.waitForTimeout(350)
  const box = await action.boundingBox()
  expect(box.width).toBeGreaterThanOrEqual(1023)
  expect(box.height).toBeGreaterThanOrEqual(767)
  await expect(action.getByRole('button', { name: '保存分派' })).toBeVisible()
  expect(await action.locator('.el-dialog__body').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'test-results/detail-action-assign-maximized.png', animations: 'disabled' })
})

// 品牌回归同时覆盖旧缓存与配置异步返回，防止标题恢复成旧名称。
test('collect-only detail hides all handling and shows notice', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page); await mockApi(page, 'manager', { collectOnly: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = detailDialog(page)
  await expect(drawer.getByText('该收集单仅收集信息，无需回复、采纳或公示。', { exact: true })).toBeVisible()
  await expect(drawer.getByText('只收集', { exact: true })).toBeVisible()
  await expect(drawer.getByText('采纳，已安排实施。', { exact: true })).toHaveCount(0)
  await expect(drawer.locator('[data-detail-action]')).toHaveCount(0)
  await expect(drawer.locator('.detail-status-card')).toHaveCount(0)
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
  await page.goto('/demand/publications?tab=requirements'); await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const row = page.locator('.demand-list-desktop tr').filter({ hasText: '优化设备维护记录查询' })
  await expect(row.getByText('未读', { exact: true })).toBeVisible()
  await expect(row.getByText('只收集', { exact: true }).first()).toBeVisible()
  await row.getByRole('button', { name: '查看', exact: true }).click()
  const drawer = detailDialog(page)
  await expect(drawer.getByText('该收集单仅收集信息，无需回复、采纳或公示。', { exact: true })).toBeVisible()
  await closeDetail(page)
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
  await page.goto('/demand/admin'); const drawer = await openCollectionSettings(page, '信息化需求征集')
  const toggle = drawer.locator('.el-form-item').filter({ hasText: '只收集' }).locator('.el-switch')
  await expect(toggle).toBeVisible(); await toggle.click()
  await drawer.getByRole('button', { name: '保存设置' }).click()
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
  await expect(page).toHaveURL(/\/demand\/publications\?tab=requirements&form=A/)
  await expect(page.getByRole('heading', { name: '需求台账', exact: true })).toBeVisible()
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
  await expect(page.locator('.demand-sidebar .el-submenu')).toHaveCount(0)
  await expect(
    page.locator('.demand-sidebar .el-menu-item').filter({ hasText: '消息中心' })
  ).toHaveCount(1)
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
  await expect(page.locator('.demand-detail-dialog')).toBeVisible()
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
  await page.goto('/demand/admin'); const drawer = await openCollectionSettings(page, '信息化需求征集', '轮次与必填')
  await expect(drawer.getByText('不启用轮次', { exact: true })).toBeVisible()
  await expect(drawer.getByText('本轮截止期限', { exact: true })).toHaveCount(0)
  await expect(drawer.getByText('不提醒', { exact: true })).toBeVisible()
  await drawer.getByRole('button', { name: '保存设置' }).click()
  await expect(page.getByText('配置已保存', { exact: true }).first()).toBeVisible()
  const saved = calls.find(c => c.type === 'configure' && c.key === 'A')
  expect(saved.body.roundMode).toBe('SINGLE')
  expect(saved.body.roundDay).toBe(null)

  const periodic = page.locator('.collection-tab-body:visible')
  await periodic.locator('.el-radio').filter({ hasText: '周期' }).first().click()
  await periodic.locator('.el-radio').filter({ hasText: '每月' }).first().click()
  await expect(
    periodic.locator('.el-radio.is-checked').filter({ hasText: '不指定（沿用原周期）' })
  ).toBeVisible()
  await periodic.locator('.el-radio').filter({ hasText: '从周期结束倒数' }).first().click()
  await periodic.getByRole('button', { name: '保存设置' }).click()
  await expect(page.getByText('配置已保存', { exact: true }).first()).toBeVisible()
  const periodicSaved = calls.filter(c => c.type === 'configure' && c.key === 'A').pop()
  expect(periodicSaved.body.roundMode).toBe('PERIODIC')
  expect(periodicSaved.body.roundPeriod).toBe('MONTH')
  expect(periodicSaved.body.roundDay).toBe(-1)

  await page.getByRole('tab', { name: '成员与权限' }).click()
  const members = page.locator('.collection-tab-body:visible')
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
  await page.getByRole('tab', { name: '轮次与必填' }).click()
  await members.locator('.member-required-head .el-checkbox').first().click()
  await expect.poll(() => calls.some(c => c.type === 'saveRequiredMembers' && c.body.requireMembers)).toBe(true)
  await noOverflow(page)
})

test('required stats tab shows summary, refreshes and deep links', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'all', { required: true })
  await page.goto('/demand/admin?form=A&tab=required')
  await expect(page.locator('.collection-admin-tabs .el-tabs__item.is-active')).toHaveText('必填统计')
  const pane = page.locator('.collection-tab-body:visible')
  await expect(pane.getByText(/轮次：不启用轮次；本轮截止：2026-12-31 18:00；提醒：截止前提醒/)).toBeVisible()
  await expect(pane.getByText(/必填 1 · 已提交 0 · 未提交 1 · 匿名提交 0/)).toBeVisible()
  await expect(pane.locator('.member-required-table-wrap .el-table__row').filter({ hasText: '测试经办人' })).toBeVisible()
  await expect(pane.getByRole('button', { name: '保存设置' })).toHaveCount(0)
  const before = calls.filter((c) => c.type === 'loadRequiredMembers').length
  await pane.getByRole('button', { name: '刷新' }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'loadRequiredMembers').length).toBe(before + 1)
  await noOverflow(page)
})

test('required stats tab reminds single pending member', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page)
  await mockApi(page, 'all', {
    required: true,
    requiredMembers: [
      { userId: '30', name: '未提交成员', submitted: false },
      { userId: '31', name: '已提交成员', submitted: true }
    ]
  })
  await page.goto('/demand/admin?form=A&tab=required')
  const pane = page.locator('.collection-tab-body:visible')
  const pendingRow = pane.locator('.member-required-table-wrap .el-table__row').filter({ hasText: '未提交成员' })
  const submittedRow = pane.locator('.member-required-table-wrap .el-table__row').filter({ hasText: '已提交成员' })
  await expect(pendingRow.getByRole('button', { name: '提醒' })).toBeVisible()
  await expect(submittedRow.getByRole('button', { name: '提醒' })).toHaveCount(0)
  await pendingRow.getByRole('button', { name: '提醒' }).click()
  await expect(page.getByText('已提醒 未提交成员', { exact: true }).first()).toBeVisible()
  const remindCall = calls.find((c) => c.type === 'remindRequired')
  expect(remindCall.key).toBe('A')
  expect(remindCall.body).toEqual({ userIds: ['30'] })
  await expect(pendingRow.getByRole('button', { name: '今日已提醒' })).toBeDisabled()
  await noOverflow(page)
})

test('required stats one-click reminds pending and skips reminded or submitted', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page)
  await mockApi(page, 'all', {
    required: true,
    requiredMembers: [
      { userId: '30', name: '待提醒成员', submitted: false },
      { userId: '31', name: '已提醒成员', submitted: false, remindedToday: true },
      { userId: '32', name: '已提交成员', submitted: true }
    ]
  })
  await page.goto('/demand/admin?form=A&tab=required')
  const pane = page.locator('.collection-tab-body:visible')
  await expect(pane.getByText(/必填 3 · 已提交 1 · 未提交 2/)).toBeVisible()
  const remindAll = pane.getByRole('button', { name: '一键提醒未提交（2）' })
  await expect(remindAll).toBeEnabled()
  await remindAll.click()
  const confirm = page.locator('.el-message-box:visible')
  await expect(confirm.getByText(/将向 1 名未提交必填人发送待填报提醒/)).toBeVisible()
  await confirm.getByRole('button', { name: '发送提醒' }).click()
  await expect(page.getByText('已提醒 1 人，1 人已跳过', { exact: true }).first()).toBeVisible()
  expect(calls.find((c) => c.type === 'remindRequired').body).toEqual({})
  await expect(pane.locator('.member-required-table-wrap .el-table__row').filter({ hasText: '待提醒成员' }).getByRole('button', { name: '今日已提醒' })).toBeVisible()
  await expect(pane.getByRole('button', { name: '一键提醒未提交（2）' })).toBeDisabled()
  await noOverflow(page)
})

test('required stats one-click disabled when no pending required members', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await login(page)
  await mockApi(page, 'all', { required: true, requiredSubmitted: true })
  await page.goto('/demand/admin?form=A&tab=required')
  const pane = page.locator('.collection-tab-body:visible')
  await expect(pane.getByRole('button', { name: '一键提醒未提交（0）' })).toBeDisabled()
  await noOverflow(page)
})

test('message center manual required reminder opens home', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'all')
  noticeRows.push({ id: 'notice-required-manual', kind: 'REQUIRED_MANUAL', formKey: 'A', demandId: null, publicationId: null, title: '待填报提醒', content: '测试员工提醒您填报「信息化需求征集」', unread: true, createTime: '2026-11-13 12:00:00' })
  await page.goto('/demand/messages')
  const row = page.locator('.notice-row').filter({ hasText: '待填报提醒' })
  await expect(row.getByText('待填报催办', { exact: true })).toBeVisible()
  await row.click()
  await expect(page).toHaveURL(/\/demand\/home/)
})

test('admin bulk required also selects and locks member fill', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 }); await login(page); await mockApi(page, 'all', { required: true, noMemberFill: true })
  await page.goto('/demand/admin')
  const members = await openCollectionSettings(page, '信息化需求征集', '成员与权限')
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
  const members = await openCollectionSettings(page, '信息化需求征集', '成员与权限')
  const row = members.locator('.member-grant-table .el-table__row').filter({ hasText: '测试经办人' }).first()
  await expect(row.locator('.member-grant-flags')).toBeVisible()
  await expect(row.locator('.member-grant-flags .el-checkbox')).toHaveCount(4)
  await expect(row.locator('.member-grant-flags .el-checkbox').filter({ hasText: '必填' })).toBeVisible()
  await noOverflow(page)
  await page.setViewportSize({ width: 1024, height: 768 }); await page.reload()
  const desktop = page.locator('.collection-tab-body:visible')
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
  await expect(page.locator('.demand-detail-dialog').getByRole('heading', { name: '信息化需求征集' })).toBeVisible()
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
  await expect(page).toHaveURL(/\/demand\/pending$/)
  await expect(page.getByRole('heading', { name: '待我处理', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.demand-list-desktop .approval-hint').first()).toHaveText(/第1级 · 技术部/)
  await expect(page.locator('.demand-list-desktop .request-title').filter({ hasText: '优化设备维护记录查询' })).toBeVisible()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = detailDialog(page)
  await expect(drawer.getByText('待部门主管审批：人员20', { exact: true })).toBeVisible()
  const approval = await openDetailAction(page, 'approval')
  await approval.getByPlaceholder('审批意见（驳回时必填）').fill('同意，请安排实施')
  await approval.getByRole('button', { name: '通过', exact: true }).click()
  await expect(page.getByText('已通过审批', { exact: true })).toBeVisible()
  const call = calls.find(c => c.type === 'decideApproval')
  expect(call.body.decision).toBe('APPROVE')
  expect(call.body.comment).toBe('同意，请安排实施')
  await expect(drawer.getByText('部门主管已通过审批', { exact: true })).toBeVisible()
  await noOverflow(page)
})

test('approved demand remains visible after approval', async ({ page }) => {
  let listUrl = ''
  page.on('request', req => { if (req.url().includes('/demand-api/requests?') && !req.url().includes('/summary')) listUrl = req.url() })
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page)
  await mockApi(page, 'all', { approver: true, approvalStatus: 'PENDING', listApprovalStatus: 'APPROVED', canApprove: true, canViewTable: false })
  await page.goto('/demand/approvals')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.demand-status-tabs')).toHaveCount(1)
  await expect.poll(() => listUrl).toContain('scope=involved')
  await expect.poll(() => listUrl).toContain('view=pending')
  await expect(page.locator('.demand-list-desktop')).toContainText('优化设备维护记录查询')
  await expect(page.locator('.demand-list-desktop .request-title')).not.toContainText('待审批')
})

test('approval rows stay out of batch operations', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page)
  await mockApi(page, 'all', { mixedApprovalRow: true })
  await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const approvalRow = page.locator('.demand-list-desktop .el-table__body tr').filter({ hasText: '待我审批的需求' })
  await expect(approvalRow).toHaveCount(1)
  await expect(approvalRow.locator('.el-checkbox.is-disabled')).toHaveCount(1)
  await expect(approvalRow.getByText('待审批', { exact: true })).toBeVisible()
  await page.locator('.demand-list-desktop th .el-checkbox').first().click()
  await expect(page.locator('.demand-batch-bar')).toContainText('已选 2 条')
  await expect(approvalRow.locator('.el-checkbox.is-checked')).toHaveCount(0)
  await noInnerOverflow(page)
})

test('leader rejection requires a comment', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await login(page)
  await mockApi(page, 'all', { approver: true, approvalStatus: 'PENDING', canApprove: true, canViewTable: false, approvalLeaderName: '人员20' })
  await page.goto('/demand/approvals')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = detailDialog(page)
  const approval = await openDetailAction(page, 'approval')
  await approval.getByRole('button', { name: '驳回', exact: true }).click()
  await expect(page.getByText('驳回时请填写审批意见', { exact: true })).toBeVisible()
  await approval.getByPlaceholder('审批意见（驳回时必填）').fill('信息不足，请补充')
  await approval.getByRole('button', { name: '驳回', exact: true }).click()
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
  const drawer = detailDialog(page)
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
  const drawer = detailDialog(page)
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
  const drawer = detailDialog(page)
  await expect(drawer.getByText('待审批：第1/2级 · 技术中心 / 机械（吴开勇）', { exact: true })).toBeVisible()
  await expect(drawer.getByText('第1级 · 技术中心 / 机械', { exact: true })).toBeVisible()
  await expect(drawer.getByText('未开始', { exact: true })).toBeVisible()
  let approval = await openDetailAction(page, 'approval')
  await expect(approval.locator('.el-dialog__title')).toHaveText('第1/2级审批 · 技术中心 / 机械')
  await approval.getByPlaceholder('审批意见（驳回时必填）').fill('组内同意')
  await approval.getByRole('button', { name: '通过', exact: true }).click()
  await expect(page.getByText('已通过审批', { exact: true })).toBeVisible()
  await expect(drawer.getByText('待审批：第2/2级 · 技术中心（王东民）', { exact: true })).toBeVisible()
  approval = await openDetailAction(page, 'approval')
  await expect(approval.locator('.el-dialog__title')).toHaveText('第2/2级审批 · 技术中心')
  await approval.getByPlaceholder('审批意见（驳回时必填）').fill('部门同意')
  await approval.getByRole('button', { name: '通过', exact: true }).click()
  await expect(page.getByText('已通过审批', { exact: true }).last()).toBeVisible()
  await expect(drawer.getByText('审批已通过（共2级）', { exact: true })).toBeVisible()
  await expect(drawer.locator('[data-detail-action="approval"]')).toHaveCount(0)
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
  const drawer = detailDialog(page)
  let approval = await openDetailAction(page, 'approval')
  await approval.getByPlaceholder('审批意见（驳回时必填）').fill('组内同意')
  await approval.getByRole('button', { name: '通过', exact: true }).click()
  await expect(drawer.getByText('待审批：第2/3级 · 技术中心（王东民）', { exact: true })).toBeVisible()
  approval = await openDetailAction(page, 'approval')
  await approval.getByPlaceholder('审批意见（驳回时必填）').fill('信息不足，请补充')
  await approval.getByRole('button', { name: '驳回', exact: true }).click()
  await expect(drawer.getByText('第2级（技术中心）驳回：信息不足，请补充', { exact: true })).toBeVisible()
  await expect(drawer.getByText('已跳过', { exact: true })).toBeVisible()
  await expect(drawer.locator('[data-detail-action="approval"]')).toHaveCount(0)
})

test('admin enables leader approval and disables anonymous', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page, 'all')
  await page.goto('/demand/admin'); const approvalDrawer = await openCollectionSettings(page, '信息化需求征集')
  await expect(approvalDrawer.locator('.el-form-item').filter({ hasText: '审批方式' }).locator('.demand-muted')).toContainText('开启主管审批后，各部门主管默认可在需求台账只读查看本部门及下级部门提交的需求')
  await expect(approvalDrawer.locator('.el-form-item').filter({ hasText: '审批方式' }).locator('.demand-muted')).toContainText('填报人本人任部门主管的层级自动跳过')
  await expect(approvalDrawer.locator('.el-form-item').filter({ hasText: '审批方式' }).locator('.demand-muted')).toContainText('填报人本人任部门主管的层级与无主管的部门自动跳过')
  await approvalDrawer.locator('.el-radio').filter({ hasText: '直属主管审批' }).click()
  const anonymousSwitch = approvalDrawer.locator('.el-form-item').filter({ hasText: '允许匿名填写' }).locator('.el-switch')
  await expect(anonymousSwitch).toHaveClass(/is-disabled/)
  await approvalDrawer.getByRole('button', { name: '保存设置' }).click()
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
  await expect(page).toHaveURL(/\/demand\/pending\?id=demand-1/)
  await expect(page.getByRole('heading', { name: '待我处理', exact: true })).toBeVisible()
  await page.goto('/demand/messages')
  await page.locator('.notice-row').filter({ hasText: '部门主管已通过审批' }).click()
  await expect(page).toHaveURL(/\/demand\/mine\?id=demand-1/)
})

test('pending page separates pending and handled tabs', async ({ page }) => {
  let listUrl = ''
  page.on('request', req => { if (req.url().includes('/demand-api/requests?') && !req.url().includes('/summary')) listUrl = req.url() })
  await login(page); await mockApi(page); await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  const tabs = page.locator('.demand-status-tabs')
  await expect(tabs).toHaveCount(1)
  await expect(tabs.locator('.el-radio-button.is-active')).toHaveText('待处理')
  await expect.poll(() => listUrl).toContain('scope=involved')
  await expect.poll(() => listUrl).toContain('view=pending')
  await expect.poll(() => listUrl).not.toContain('status=')
  await expect(page.locator('.request-title').filter({ hasText: '优化设备维护记录查询' }).first()).toBeVisible()
  await expect(page.locator('.demand-page > .el-radio-group').filter({ hasText: '获授权总表' })).toHaveCount(0)
  // 已处理页签只取我处理过且当前不在待办里的记录，批量操作不出现。
  await tabs.getByText('已处理', { exact: true }).click()
  await expect.poll(() => listUrl).toContain('view=handled')
  await expect(page.locator('.request-title').filter({ hasText: '已处理过的需求' })).toBeVisible()
  await expect(page.locator('.request-title').filter({ hasText: '优化设备维护记录查询' })).toHaveCount(0)
  await expect(page.locator('.demand-list-desktop .el-table-column--selection')).toHaveCount(0)
  await expect(page.locator('.demand-batch-bar')).toHaveCount(0)
  // 全部页签回到 involved 并集。
  await tabs.getByText('全部', { exact: true }).click()
  await expect.poll(() => listUrl).not.toContain('view=handled')
  await expect.poll(() => listUrl).not.toContain('view=pending')
  await expect(page.locator('.request-title').filter({ hasText: '已处理过的需求' })).toBeVisible()
})

test('pending card with only unread handled update opens handled tab with unread row', async ({ page }) => {
  let listUrl = ''
  page.on('request', req => { if (req.url().includes('/demand-api/requests?') && !req.url().includes('/summary')) listUrl = req.url() })
  await login(page); await mockApi(page, 'all', { unreadHandledOnly: true }); await page.goto('/demand/pending')
  const card = page.getByRole('button', { name: '进入信息化需求征集' })
  await expect(card).toContainText('需求 1')
  await expect(card).toContainText('未读 1')
  await expect(card).not.toContainText('待办')
  await card.click()
  const tabs = page.locator('.demand-status-tabs')
  await expect(tabs.locator('.el-radio-button.is-active')).toHaveText('已处理')
  await expect.poll(() => listUrl).toContain('scope=involved')
  await expect.poll(() => listUrl).toContain('view=handled')
  const handledRow = page.locator('.demand-list-desktop .request-title').filter({ hasText: '已处理过的需求' })
  await expect(handledRow).toBeVisible()
  await expect(handledRow.locator('.el-tag').filter({ hasText: '未读' })).toBeVisible()
  await tabs.getByText('待处理', { exact: true }).click()
  await expect.poll(() => listUrl).toContain('view=pending')
  await expect(page.locator('.demand-list-desktop .el-table__empty-text')).toContainText('暂无需求')
  await expect(page.locator('.demand-list-mobile')).toContainText('暂无待处理需求')
  await tabs.getByText('全部', { exact: true }).click()
  const allRow = page.locator('.demand-list-desktop .request-title').filter({ hasText: '已处理过的需求' })
  await expect(allRow).toBeVisible()
  await expect(allRow.locator('.el-tag').filter({ hasText: '未读' })).toBeVisible()
})

test('mobile pending unread handled card opens handled tab and keeps unread tag', async ({ page }) => {
  let listUrl = ''
  page.on('request', req => { if (req.url().includes('/demand-api/requests?') && !req.url().includes('/summary')) listUrl = req.url() })
  await page.setViewportSize({ width: 390, height: 844 }); await login(page); await mockApi(page, 'all', { unreadHandledOnly: true }); await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.demand-status-tabs .el-radio-button.is-active')).toHaveText('已处理')
  await expect.poll(() => listUrl).toContain('view=handled')
  const mobileRow = page.locator('.demand-list-mobile .demand-card').filter({ hasText: '已处理过的需求' })
  await expect(mobileRow).toBeVisible()
  await expect(mobileRow.locator('.el-tag').filter({ hasText: '未读' })).toBeVisible()
  await noOverflow(page)
  await page.screenshot({ path: 'test-results/mobile-pending-unread-handled-390.png', fullPage: true, animations: 'disabled' })
})

test('mine page has no pending tabs', async ({ page }) => {
  await login(page); await mockApi(page); await page.goto('/demand/mine')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.demand-status-tabs')).toHaveCount(0)
})

test('handler pending list uses involved scope', async ({ page }) => {
  let listUrl = ''
  page.on('request', req => { if (req.url().includes('/demand-api/requests?') && !req.url().includes('/summary')) listUrl = req.url() })
  await login(page); await mockApi(page, 'handlerOnly'); await page.goto('/demand/pending')
  await expect(page.locator('.form-overview .demand-card')).toHaveCount(1)
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.demand-status-tabs')).toHaveCount(1)
  await expect.poll(() => listUrl).toContain('scope=involved')
  await expect.poll(() => listUrl).toContain('view=pending')
  await expect.poll(() => listUrl).not.toContain('status=')
})

test('manager pending list uses involved scope', async ({ page }) => {
  let listUrl = ''
  page.on('request', req => { if (req.url().includes('/demand-api/requests?') && !req.url().includes('/summary')) listUrl = req.url() })
  await login(page); await mockApi(page, 'manager'); await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.demand-status-tabs')).toHaveCount(1)
  await expect.poll(() => listUrl).toContain('scope=involved')
  await expect.poll(() => listUrl).toContain('view=pending')
  await expect.poll(() => listUrl).not.toContain('status=')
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
  await expect(page.getByRole('columnheader', { name: '评分' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '填报人部门' })).toBeVisible()
})

test('admin cards expose column settings entry', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await login(page); await mockApi(page); await page.goto('/demand/admin')
  await page.screenshot({ path: 'test-results/admin-cards-1024.png', fullPage: true })
  await expect(page.locator('.demand-card-actions .el-icon-setting')).toHaveCount(0)
  const panel = await openCollectionSettings(page, '信息化需求征集', '显示列')
  await expect(panel.getByText('可选字段', { exact: true })).toBeVisible()
  await panel.locator('.column-config-pool .column-config-item').filter({ hasText: '评分' }).getByRole('button', { name: '加入 →' }).click()
  await panel.getByRole('button', { name: '保存', exact: true }).click()
  await expect.poll(() => calls.some(c => c.type === 'saveColumnConfig')).toBe(true)
  expect(calls.find(c => c.type === 'saveColumnConfig').body.columns).toContain('score')
  await page.getByRole('button', { name: '返回收集单' }).click()
  await page.goto('/demand/publications?tab=requirements')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '显示列设置' }).click()
  await expect(page.locator('.el-dialog').filter({ hasText: '可选字段' }).last()).toBeVisible()
})

test('column config drawer saves ordered columns', async ({ page }) => {
  await login(page); await mockApi(page); await page.goto('/demand/admin')
  await page.goto('/demand/publications?tab=requirements')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '显示列设置' }).click()
  const drawer = page.locator('.demand-detail-drawer').filter({ hasText: '可选字段' }).last()
  await expect(drawer).toBeVisible()
  const fixed = drawer.locator('.column-config-selected .column-config-item[data-key="title"]')
  await fixed.getByRole('button', { name: '改名' }).click()
  await fixed.locator('input').fill('临时名称')
  await fixed.locator('input').press('Escape')
  await expect(drawer).toBeVisible()
  await expect(fixed.locator('.column-config-label')).toHaveText('需求')
  await expect(drawer.getByText('评分', { exact: true })).toBeVisible()
  const poolItem = drawer.locator('.column-config-pool .column-config-item').filter({ hasText: '评分' })
  await poolItem.getByRole('button', { name: '加入 →' }).click()
  await expect(drawer.locator('.column-config-selected .column-config-item').filter({ hasText: '评分' })).toHaveCount(1)
  await drawer.getByRole('button', { name: '保存' }).click()
  await expect.poll(() => calls.some(c => c.type === 'saveColumnConfig')).toBe(true)
  const saved = calls.find(c => c.type === 'saveColumnConfig')
  expect(saved.body.columns).toContain('score')
})

test('column config panel renames fixed and selected columns', async ({ page }) => {
  await login(page); await mockApi(page); await page.goto('/demand/admin')
  const panel = await openCollectionSettings(page, '信息化需求征集', '显示列')
  const fixed = panel.locator('.column-config-selected .column-config-item[data-key="title"]')
  await expect(fixed.locator('.column-config-label')).toHaveText('需求')
  await expect(fixed.locator('.column-config-origin')).toHaveCount(0)
  await fixed.getByRole('button', { name: '改名' }).click()
  await fixed.locator('input').fill('事项')
  await fixed.locator('input').press('Enter')
  await expect(fixed.locator('.column-config-label')).toHaveText('事项')
  await expect(fixed.locator('.column-config-origin')).toHaveText('原名：需求')
  const poolItem = panel.locator('.column-config-pool .column-config-item').filter({ hasText: '评分' })
  await poolItem.getByRole('button', { name: '加入 →' }).click()
  const selected = panel.locator('.column-config-selected .column-config-item[data-key="score"]')
  await expect(selected.locator('.column-config-origin')).toHaveCount(0)
  await selected.getByRole('button', { name: '改名' }).click()
  await selected.locator('input').fill(' 得分 ')
  await expect(selected.locator('.column-config-origin')).toHaveText('原名：评分')
  await selected.locator('input').press('Enter')
  await expect(selected.locator('.column-config-label')).toHaveText('得分')
  await expect(selected.locator('.column-config-origin')).toHaveText('原名：评分')
  await panel.getByRole('button', { name: '保存', exact: true }).click()
  await expect.poll(() => calls.some(c => c.type === 'saveColumnConfig')).toBe(true)
  const saved = calls.find(c => c.type === 'saveColumnConfig')
  expect(saved.body.columns[0]).toBe('title')
  expect(saved.body.columns).toContain('score')
  expect(saved.body.labels).toEqual({ title: '事项', score: '得分' })
})

test('column config panel handles legacy names and reset defaults', async ({ page }) => {
  await login(page)
  await mockApi(page, 'all', {
    adminColumnConfig: [
      { key: 'title', label: '需求', type: 'SYSTEM' },
      { key: 'score', label: '评分', type: 'FIELD' }
    ]
  })
  await page.goto('/demand/admin')
  const panel = await openCollectionSettings(page, '信息化需求征集', '显示列')
  const fixed = panel.locator('.column-config-selected .column-config-item[data-key="title"]')
  await fixed.getByRole('button', { name: '改名' }).click()
  await fixed.locator('input').fill('事项')
  await fixed.locator('input').press('Enter')
  await expect(fixed.locator('.column-config-origin')).toHaveText('原名：需求')
  const selected = panel.locator('.column-config-selected .column-config-item[data-key="score"]')
  await selected.getByRole('button', { name: '改名' }).click()
  await selected.locator('input').fill('')
  await selected.locator('input').press('Enter')
  await expect(selected.locator('.column-config-label')).toHaveText('评分')
  await expect(selected.locator('.column-config-origin')).toHaveCount(0)
  await panel.getByRole('button', { name: '恢复默认' }).click()
  await expect(fixed.locator('.column-config-label')).toHaveText('需求')
  await expect(fixed.locator('.column-config-origin')).toHaveCount(0)
  await expect(panel.locator('.column-config-selected .column-config-item[data-key="score"]')).toHaveCount(0)
  await panel.getByRole('button', { name: '保存', exact: true }).click()
  await expect.poll(() => calls.some(c => c.type === 'saveColumnConfig')).toBe(true)
  const saved = calls.find(c => c.type === 'saveColumnConfig')
  expect(saved.body.columns).toEqual([
    'title', 'submitterName', 'handlerName', 'decision', 'progress', 'createTime', 'replyTime'
  ])
  expect(saved.body.labels).toEqual({})
})

test('custom column labels drive desktop table headers', async ({ page }) => {
  await login(page)
  await mockApi(page, 'all', {
    formColumnConfig: [
      { key: 'title', label: '事项', defaultLabel: '需求', type: 'SYSTEM' },
      { key: 'department', label: '提出部门', defaultLabel: '填报人部门', type: 'SYSTEM' },
      { key: 'score', label: '得分', defaultLabel: '评分', type: 'FIELD' }
    ]
  })
  await page.goto('/demand/publications?tab=requirements')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.getByRole('columnheader', { name: '事项' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '提出部门' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '得分' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '需求', exact: true })).toHaveCount(0)
  await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.getByRole('columnheader', { name: '事项' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '得分' })).toBeVisible()
})

test('column config panel shows original names for saved custom labels', async ({ page }) => {
  await login(page)
  await mockApi(page, 'all', {
    adminColumnConfig: [
      { key: 'title', label: '事项', defaultLabel: '需求', type: 'SYSTEM' },
      { key: 'score', label: '得分', defaultLabel: '评分', type: 'FIELD' }
    ]
  })
  await page.goto('/demand/admin')
  const panel = await openCollectionSettings(page, '信息化需求征集', '显示列')
  const fixed = panel.locator('.column-config-selected .column-config-item[data-key="title"]')
  await expect(fixed.locator('.column-config-label')).toHaveText('事项')
  await expect(fixed.locator('.column-config-origin')).toHaveText('原名：需求')
  const selected = panel.locator('.column-config-selected .column-config-item[data-key="score"]')
  await expect(selected.locator('.column-config-label')).toHaveText('得分')
  await expect(selected.locator('.column-config-origin')).toHaveText('原名：评分')
  await selected.getByRole('button', { name: '改名' }).click()
  await expect(selected.locator('input')).toHaveValue('得分')
  await expect(selected.locator('.column-config-origin')).toHaveText('原名：评分')
  await selected.locator('input').press('Escape')
  await expect(selected.locator('.column-config-label')).toHaveText('得分')
  await expect(selected.locator('.column-config-origin')).toHaveText('原名：评分')
})

test('column config rename guards Enter during IME composition', async ({ page }) => {
  await login(page); await mockApi(page); await page.goto('/demand/admin')
  const panel = await openCollectionSettings(page, '信息化需求征集', '显示列')
  const fixed = panel.locator('.column-config-selected .column-config-item[data-key="title"]')
  await fixed.getByRole('button', { name: '改名' }).click()
  const input = fixed.locator('input')
  await input.fill('事项')
  await input.evaluate((el) => {
    const fire = (type, init = {}) => {
      const event = new KeyboardEvent(type, {
        bubbles: true,
        cancelable: true,
        key: 'Enter',
        code: 'Enter',
        ...init
      })
      if (init.keyCode) Object.defineProperty(event, 'keyCode', { get: () => init.keyCode })
      el.dispatchEvent(event)
    }
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    fire('keydown', { keyCode: 229, isComposing: true })
    fire('keyup', { keyCode: 229 })
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }))
    fire('keydown', { keyCode: 13 })
    fire('keyup', { keyCode: 13 })
  })
  await expect(fixed.locator('input')).toBeVisible()
  await fixed.locator('input').press('Enter')
  await expect(fixed.locator('.column-config-label')).toHaveText('事项')
  await expect(fixed.locator('.column-config-origin')).toHaveText('原名：需求')
})

test('column config edit commits on blur when saving', async ({ page }) => {
  await login(page); await mockApi(page); await page.goto('/demand/admin')
  const panel = await openCollectionSettings(page, '信息化需求征集', '显示列')
  const fixed = panel.locator('.column-config-selected .column-config-item[data-key="title"]')
  await fixed.getByRole('button', { name: '改名' }).click()
  await fixed.locator('input').fill('事项')
  await expect(fixed.locator('.column-config-origin')).toHaveText('原名：需求')
  await panel.getByRole('button', { name: '保存', exact: true }).click()
  await expect.poll(() => calls.some(c => c.type === 'saveColumnConfig')).toBe(true)
  const saved = calls.find(c => c.type === 'saveColumnConfig')
  expect(saved.body.labels).toEqual({ title: '事项' })
})

test('column config panel keeps title-only configuration', async ({ page }) => {
  await login(page)
  await mockApi(page, 'all', {
    adminColumnConfig: [
      { key: 'title', label: '事项', defaultLabel: '需求', type: 'SYSTEM' }
    ]
  })
  await page.goto('/demand/admin')
  const panel = await openCollectionSettings(page, '信息化需求征集', '显示列')
  const fixed = panel.locator('.column-config-selected .column-config-item[data-key="title"]')
  await expect(fixed.locator('.column-config-label')).toHaveText('事项')
  await expect(fixed.locator('.column-config-origin')).toHaveText('原名：需求')
  await expect(panel.locator('.column-config-selected .column-config-item')).toHaveCount(1)
  await expect(panel.getByText('请从左侧加入字段')).toBeVisible()
  const poolItem = panel.locator('.column-config-pool .column-config-item').filter({ hasText: '评分' })
  await poolItem.getByRole('button', { name: '加入 →' }).click()
  const score = panel.locator('.column-config-selected .column-config-item[data-key="score"]')
  await expect(score).toHaveCount(1)
  await score.getByRole('button', { name: '← 移除' }).click()
  await expect(score).toHaveCount(0)
  await panel.getByRole('button', { name: '保存', exact: true }).click()
  await expect.poll(() => calls.some(c => c.type === 'saveColumnConfig')).toBe(true)
  const saved = calls.find(c => c.type === 'saveColumnConfig')
  expect(saved.body.columns).toEqual(['title'])
  expect(saved.body.labels).toEqual({ title: '事项' })
})

test('column config panel blocks save after load failure and retries', async ({ page }) => {
  await login(page)
  await mockApi(page, 'all', {
    adminColumnConfig: [
      { key: 'title', label: '事项', defaultLabel: '需求', type: 'SYSTEM' },
      { key: 'decision', label: '采纳结果', defaultLabel: '采纳结果', type: 'SYSTEM' }
    ],
    adminColumnConfigFailures: 1
  })
  await page.goto('/demand/admin')
  const panel = await openCollectionSettings(page, '信息化需求征集', '显示列')
  const alert = panel.locator('.column-config-load-error')
  await expect(alert).toBeVisible()
  await expect(alert).toContainText('显示列配置加载失败')
  await expect(panel.getByRole('button', { name: '保存', exact: true })).toHaveCount(0)
  await expect(panel.getByRole('button', { name: '恢复默认' })).toHaveCount(0)
  await expect(panel.getByText('可选字段', { exact: true })).toHaveCount(0)
  await panel.getByRole('button', { name: '重新加载' }).click()
  const fixed = panel.locator('.column-config-selected .column-config-item[data-key="title"]')
  await expect(fixed.locator('.column-config-label')).toHaveText('事项')
  await expect(panel.locator('.column-config-selected .column-config-item[data-key="decision"]')).toHaveCount(1)
  expect(calls.filter(c => c.type === 'saveColumnConfig')).toHaveLength(0)
})

test('column config rename fits narrow mobile widths', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await login(page)
  const longOrigin = '设备运行状态与维护评分项'
  await mockApi(page, 'all', {
    adminColumnConfig: [
      { key: 'title', label: '需求', defaultLabel: '需求', type: 'SYSTEM' },
      { key: 'score', label: longOrigin, defaultLabel: longOrigin, type: 'FIELD' }
    ],
    adminFieldOptions: [{ value: 'score', label: longOrigin, type: 'INPUT' }]
  })
  await page.goto('/demand/admin')
  const panel = await openCollectionSettings(page, '信息化需求征集', '显示列')
  const fixed = panel.locator('.column-config-selected .column-config-item[data-key="title"]')
  await fixed.getByRole('button', { name: '改名' }).click()
  await fixed.locator('input').fill('事项名称')
  expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await fixed.locator('input').press('Enter')
  await expect(fixed.locator('.column-config-origin')).toHaveText('原名：需求')
  const selected = panel.locator('.column-config-selected .column-config-item[data-key="score"]')
  await selected.getByRole('button', { name: '改名' }).click()
  await selected.locator('input').fill('设备状态评分结果名称')
  expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await selected.locator('input').press('Enter')
  await expect(selected.locator('.column-config-origin')).toHaveText('原名：' + longOrigin)
  expect(
    await selected.locator('.column-config-origin').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
  ).toBe(true)
  expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await noOverflow(page)
})

test('table columns follow per-form config after re-entering', async ({ page }) => {
  await login(page)
  await mockApi(page, 'all', {
    formColumnConfig: [
      { key: 'title', label: '需求', type: 'SYSTEM' },
      { key: 'submitterName', label: '填报者', type: 'SYSTEM' },
      { key: 'decision', label: '采纳结果', type: 'SYSTEM' },
      { key: 'progress', label: '实施进度', type: 'SYSTEM' },
      { key: 'createTime', label: '提报时间', type: 'SYSTEM' },
      { key: 'replyTime', label: '回复时间', type: 'SYSTEM' }
    ]
  })
  await page.goto('/demand/publications?tab=requirements')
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

test('ledger renders configured department column', async ({ page }) => {
  await login(page)
  await mockApi(page, 'all', {
    formColumnConfig: [
      { key: 'title', label: '需求', type: 'SYSTEM' },
      { key: 'department', label: '填报人部门', type: 'SYSTEM' }
    ]
  })
  await page.goto('/demand/publications?tab=requirements')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.getByRole('columnheader', { name: '填报人部门' })).toBeVisible()
})


test('request list shows due tags and filters by due status', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await login(page)
  await mockApi(page, 'all', { dueStatus: 'OVERDUE' })
  await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await expect(page.locator('.demand-list-desktop').getByText('超期', { exact: true }).first()).toBeVisible()
  await page.getByPlaceholder('处理时限').click()
  const dueOptions = page.locator('.el-select-dropdown:visible .el-select-dropdown__item')
  await dueOptions.filter({ hasText: '临期' }).click()
  await page.locator('.demand-toolbar button').filter({ hasText: '查询' }).click()
  await expect
    .poll(() => calls.filter((c) => c.type === 'listRequests' && c.dueStatus === 'DUE_SOON').length)
    .toBe(1)
})

test('detail status card keeps assignment, outcome, extension and publication visible', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page)
  await mockApi(page, 'all', {
    dueAt: '2026-12-20 18:00:00',
    dueStatus: 'DUE_SOON',
    canUrge: true,
    canDecideExtension: true,
    extension: {
      status: 'PENDING', dueAt: '2026-12-25 18:00:00', reason: '需要协调外部供应商',
      applyAt: '2026-12-11 09:00:00', decidedByName: null, decidedAt: null, comment: ''
    },
    publication: { id: 'pub-1', mode: 'BRIEF', title: '简要公示标题', published: true, archived: false, version: 1 }
  })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const status = detailDialog(page).locator('.detail-status-card')
  await expect(status.locator('.detail-status-row').filter({ hasText: '经办分派' })).toContainText('测试经办人')
  await expect(status.locator('.detail-status-row').filter({ hasText: '经办分派' })).toContainText('处理时限：2026-12-20 18:00 · 临期')
  await expect(status.locator('.detail-status-row').filter({ hasText: '经办分派' })).toContainText('延期待审 · 申请延至 2026-12-25 18:00')
  await expect(status.locator('.detail-status-row').filter({ hasText: '经办分派' })).toContainText('延期原因：需要协调外部供应商')
  await expect(status.locator('.detail-status-row').filter({ hasText: '采纳与实施' })).toContainText('采纳')
  await expect(status.locator('.detail-status-row').filter({ hasText: '采纳与实施' })).toContainText('实施中')
  await expect(status.locator('.detail-status-row').filter({ hasText: '采纳与实施' })).toContainText('采纳说明：采纳，已安排实施。')
  await expect(status.locator('.detail-status-row').filter({ hasText: '公示状态' })).toContainText('已公示')
  await expect(status.locator('.detail-status-row').filter({ hasText: '公示状态' })).toContainText('简要公示')
  await expect(status.locator('.detail-status-row').filter({ hasText: '公示状态' })).toContainText('简要公示：简要公示标题')
  await page.screenshot({ path: 'test-results/detail-status-card-1280.png', animations: 'disabled' })
  await noOverflow(page)
})

test('detail status card stacks rows with full-width notes on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page)
  await mockApi(page, 'all', {
    dueAt: '2026-12-20 18:00:00',
    dueStatus: 'DUE_SOON',
    canUrge: true,
    canDecideExtension: true,
    extension: {
      status: 'PENDING', dueAt: '2026-12-25 18:00:00', reason: '需要协调外部供应商',
      applyAt: '2026-12-11 09:00:00', decidedByName: null, decidedAt: null, comment: ''
    },
    publication: { id: 'pub-1', mode: 'BRIEF', title: '简要公示标题', published: true, archived: false, version: 1 }
  })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const status = detailDialog(page).locator('.detail-status-card')
  const rows = status.locator('.detail-status-row')
  await expect(rows).toHaveCount(3)
  await expect(status).toBeVisible()
  const layout = await rows.evaluateAll((els) => els.map((el) => {
    const box = el.getBoundingClientRect()
    const label = el.querySelector('dt').getBoundingClientRect()
    const content = el.querySelector('dd').getBoundingClientRect()
    const style = getComputedStyle(el)
    return { top: box.top, width: box.width, labelWidth: label.width, contentWidth: content.width, display: style.display, tracks: style.gridTemplateColumns.split(' ').length }
  }))
  // 纵向堆叠：三行依次向下、每行铺满卡片内容宽度；标签在左、内容通栏在右。
  expect(layout[1].top).toBeGreaterThan(layout[0].top + 20)
  expect(layout[2].top).toBeGreaterThan(layout[1].top + 20)
  expect(layout.every((row) => row.display === 'grid' && row.tracks === 2)).toBeTruthy()
  expect(layout.every((row) => row.width > 500)).toBeTruthy()
  expect(layout.every((row) => row.contentWidth > 400)).toBeTruthy()
  expect(layout.every((row) => row.contentWidth > row.labelWidth * 4)).toBeTruthy()
  const noteWidth = await status.locator('.detail-status-row').filter({ hasText: '采纳与实施' }).locator('.detail-status-note').filter({ hasText: '采纳说明' }).evaluate((el) => el.getBoundingClientRect().width)
  expect(noteWidth).toBeGreaterThan(400)
  await noOverflow(page)
  await page.screenshot({ path: 'test-results/detail-status-card-stacked-1280.png', animations: 'disabled' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.screenshot({ path: 'test-results/detail-status-card-stacked-1440.png', animations: 'disabled' })
  await noOverflow(page)
})

test('detail status card shows empty assignment, outcome and publication states', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page)
  await mockApi(page, 'all', { handlerId: null, pendingDecision: true })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const status = detailDialog(page).locator('.detail-status-card')
  await expect(status.locator('.detail-status-row').filter({ hasText: '经办分派' })).toContainText('待分派')
  await expect(status.locator('.detail-status-row').filter({ hasText: '采纳与实施' })).toContainText('待评估')
  await expect(status.locator('.detail-status-row').filter({ hasText: '采纳与实施' })).toContainText('尚未发布处理结果')
  await expect(status.locator('.detail-status-row').filter({ hasText: '公示状态' })).toContainText('未公示')
})

test('handler applies for an extension from the action dialog', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page)
  await mockApi(page, 'all', { canApplyExtension: true, dueAt: '2026-12-20 18:00:00' })
  await page.goto('/demand/pending'); await page.getByRole('button', { name: '进入信息化需求征集' }).click(); await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const extension = await openDetailAction(page, 'extension')
  await expect(extension).toContainText('当前处理时限 2026-12-20 18:00')
  await extension.getByPlaceholder('选择新的处理时限').fill('2026-12-30 18:00:00')
  await extension.getByPlaceholder('选择新的处理时限').press('Enter')
  await extension.getByPlaceholder('说明延期原因，便于单据管理员审批').fill('供应商排期调整')
  await extension.getByRole('button', { name: '提交延期申请' }).click()
  await expect(page.getByText('延期申请已提交', { exact: true })).toBeVisible()
  const call = calls.find((c) => c.type === 'extension')
  expect(call.body.dueAt).toBe('2026-12-30 18:00:00')
  expect(call.body.reason).toBe('供应商排期调整')
  await expect(detailDialog(page).locator('.detail-status-card')).toContainText('延期待审')
  await noOverflow(page)
})

test('assign with processing deadline sends dueAt', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await login(page)
  await mockApi(page, 'all')
  await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = detailDialog(page)
  await expect(drawer.locator('.detail-status-card')).toContainText('经办分派')
  const assign = await openDetailAction(page, 'assign')
  await assign.getByRole('button', { name: '+3天', exact: true }).click()
  await assign.getByRole('button', { name: '保存分派', exact: true }).click()
  await expect(page.getByText('分派已保存', { exact: true })).toBeVisible()
  const call = calls.find((c) => c.type === 'assign')
  expect(call.body.handlerId).toBe('30')
  expect(call.body.dueAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:00$/)
})

test('assign without a handler warns and keeps the API untouched', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await login(page)
  await mockApi(page, 'all', { handlerId: null })
  await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const assign = await openDetailAction(page, 'assign')
  await assign.getByRole('button', { name: '保存分派', exact: true }).click()
  await expect(page.getByText('请选择经办人', { exact: true })).toBeVisible()
  expect(calls.filter((c) => c.type === 'assign').length).toBe(0)
  await assign.locator('.assign-controls .el-select').click()
  await page.locator('.el-select-dropdown:visible .el-select-dropdown__item').filter({ hasText: '测试经办人' }).click()
  await assign.getByRole('button', { name: '保存分派', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.type === 'assign').length).toBe(1)
  expect(calls.find((c) => c.type === 'assign').body.handlerId).toBe('30')
})

test('assign can cancel an existing handler by clearing the selection', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await login(page)
  await mockApi(page, 'all')
  await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const assign = await openDetailAction(page, 'assign')
  const select = assign.locator('.assign-controls .el-select')
  await select.hover()
  const clear = select.locator('.el-icon-circle-close')
  await expect(clear).toBeVisible()
  await clear.click()
  await assign.getByRole('button', { name: '保存分派', exact: true }).click()
  await expect(page.getByText('分派已保存', { exact: true })).toBeVisible()
  expect(calls.find((c) => c.type === 'assign').body.handlerId).toBeNull()
})

test('manager urges handler and approves extension', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await login(page)
  await mockApi(page, 'all', {
    dueAt: '2026-12-20 18:00:00',
    dueStatus: 'DUE_SOON',
    canUrge: true,
    canDecideExtension: true,
    extension: {
      status: 'PENDING',
      dueAt: '2026-12-25 18:00:00',
      reason: '需要协调外部供应商',
      applyAt: '2026-12-11 09:00:00',
      decidedByName: null,
      decidedAt: null,
      comment: ''
    }
  })
  await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = detailDialog(page)
  await expect(drawer.locator('.detail-status-card')).toContainText('延期待审')
  const assign = await openDetailAction(page, 'assign')
  await assign.getByPlaceholder('催办附言（选填）').fill('请在时限内完成')
  await assign.getByRole('button', { name: '催办经办人', exact: true }).click()
  await expect(page.getByText('已催办经办人', { exact: true })).toBeVisible()
  expect(calls.find((c) => c.type === 'urge').body.message).toBe('请在时限内完成')
  await assign.getByRole('button', { name: '取消' }).click()
  const decision = await openDetailAction(page, 'extension-decide')
  await decision.getByRole('button', { name: '同意延期', exact: true }).click()
  await expect(page.getByText('已同意延期', { exact: true })).toBeVisible()
  const call = calls.find((c) => c.type === 'extensionDecision')
  expect(call.body.approve).toBe(true)
})

test('collection and admin cards show compact managers with full names on click', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/home')
  const cardA = page.locator('.collection-grid .demand-card').filter({ hasText: '信息化需求征集' })
  const cardB = page.locator('.collection-grid .demand-card').filter({ hasText: '设备改善需求征集' })
  await expect(cardA.locator('.demand-managers-text')).toHaveText('测试创建人、测试管理员')
  await expect(cardA.locator('.demand-managers')).toHaveAttribute('title', '单据管理员：测试创建人、测试管理员')
  await expect(cardB.locator('.demand-managers-text')).toHaveText('设备管理员甲、设备管理员乙 等3人')
  await expect(cardB.locator('.demand-managers')).toHaveAttribute('title', '单据管理员：设备管理员甲、设备管理员乙、设备管理员丙')
  const metaHeights = await page.locator('.collection-grid .demand-card-meta').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))
  expect(metaHeights.every((height) => height <= 24)).toBeTruthy()
  const before = page.url()
  await cardB.locator('.demand-managers').click()
  const popover = page.locator('.demand-managers-popover:visible')
  await expect(popover).toBeVisible()
  await expect(popover).toContainText('设备管理员甲、设备管理员乙、设备管理员丙')
  expect(page.url()).toBe(before)
  await page.goto('/demand/admin')
  const adminCard = page.locator('.admin-form-list .demand-card').filter({ hasText: '信息化需求征集' })
  await expect(adminCard.locator('.demand-managers-text')).toHaveText('测试创建人、测试管理员')
  await adminCard.locator('.demand-managers').click()
  await expect(page.locator('.demand-managers-popover:visible')).toContainText('测试创建人、测试管理员')
  await noOverflow(page); await noInnerOverflow(page)
})

test('admin permission save and remove refresh card manager names', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await login(page); await mockApi(page)
  await page.goto('/demand/admin')
  let drawer = await openCollectionSettings(page, '信息化需求征集', '成员与权限')
  const memberRow = drawer.locator('.member-grant-table .el-table__row').filter({ hasText: '测试经办人' }).first()
  await memberRow.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByText('成员权限已保存', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '返回收集单' }).click()
  const card = page.locator('.admin-form-list .demand-card').filter({ hasText: '信息化需求征集' })
  await expect(card.locator('.demand-managers')).toHaveAttribute('title', /测试经办人/)
  drawer = await openCollectionSettings(page, '信息化需求征集', '成员与权限')
  const again = drawer.locator('.member-grant-table .el-table__row').filter({ hasText: '测试经办人' }).first()
  await again.getByRole('button', { name: '移除', exact: true }).click()
  await page.getByRole('button', { name: '确认移除' }).click()
  await expect(page.getByText('成员授权已移除', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '返回收集单' }).click()
  await expect(page.locator('.admin-form-list .demand-card').filter({ hasText: '信息化需求征集' }).locator('.demand-managers')).not.toHaveAttribute('title', /测试经办人/)
})

test('fill page shows compact managers and stays on one line on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); await mockApi(page)
  const errors = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/s/A')
  const header = page.locator('.demand-write-header')
  const managers = header.locator('.demand-managers')
  await expect(managers).toBeVisible()
  await expect(managers).toContainText('单据管理员：')
  await expect(managers).toContainText('测试创建人、测试管理员')
  await managers.click()
  const popover = page.locator('.demand-managers-popover:visible')
  await expect(popover).toBeVisible()
  await expect(popover).toContainText('单据管理员')
  await expect(popover).toContainText('测试创建人、测试管理员')
  expect(errors).toEqual([])
  await noOverflow(page)
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 740 })
    await page.reload()
    const mobileHeader = page.locator('.demand-write-header')
    await expect(mobileHeader.locator('.demand-managers')).toBeVisible()
    const geometry = await mobileHeader.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      const managerRect = el.querySelector('.demand-managers').getBoundingClientRect()
      const links = [...el.querySelectorAll('a')].map((a) => a.getBoundingClientRect())
      return { header: { left: rect.left, right: rect.right, height: rect.height }, managers: { left: managerRect.left, right: managerRect.right }, links: links.map((link) => ({ width: link.width })) }
    })
    expect(geometry.header.height).toBeLessThanOrEqual(56)
    expect(geometry.managers.left).toBeGreaterThanOrEqual(geometry.header.left)
    expect(geometry.managers.right).toBeLessThanOrEqual(geometry.header.right + 1)
    expect(geometry.links.every((link) => link.width > 0)).toBeTruthy()
    await noOverflow(page)
  }
})

test('timeline appends a next-step node without counting it as a record', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page)
  const nextStep = { key: 'APPROVAL', label: '待部门主管审批', detail: '总部 / 技术部 / 研发组 · 人员20', tone: 'warning', terminal: false }
  await mockApi(page, 'all', { noReply: true, nextStep })
  await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = detailDialog(page)
  await expect(drawer.locator('.detail-side-head span')).toHaveText('0 条')
  await expect(detailTimeline(page).getByText('暂无回复、备注或操作记录。', { exact: true })).toBeVisible()
  const node = detailTimeline(page).locator('.el-timeline-item.is-next-step')
  await expect(node).toBeVisible()
  await expect(node).toHaveClass(/is-warning/)
  await expect(node.locator('.next-step-tag')).toHaveText('下一环节')
  await expect(node.locator('.next-step-label')).toHaveText('待部门主管审批')
  await expect(node.locator('.next-step-detail')).toHaveText('总部 / 技术部 / 研发组 · 人员20')
  await expect(detailTimeline(page).locator('.feed-item')).toHaveCount(0)
  await expect(detailTimeline(page).locator('.el-timeline-item')).toHaveCount(1)
  const nodeStyle = await node.locator('.el-timeline-item__node').evaluate((el) => { const style = getComputedStyle(el); return { border: style.borderTopColor, background: style.backgroundColor } })
  expect(nodeStyle.border).not.toBe(nodeStyle.background)
  await noOverflow(page)
})

test('timeline shows implemented and terminal next-step states with mobile fit', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await login(page)
  await mockApi(page, 'all')
  await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = detailDialog(page)
  await expect(drawer.locator('.detail-side-head span')).toHaveText('1 条')
  const node = detailTimeline(page).locator('.el-timeline-item.is-next-step')
  await expect(node).toHaveClass(/is-info/)
  await expect(node.locator('.next-step-label')).toHaveText('待经办人推进实施')
  await expect(node.locator('.next-step-detail')).toHaveText('经办人：测试经办人 · 实施中')
  await expect(detailTimeline(page).locator('.feed-item')).toHaveCount(1)
  await expect(detailTimeline(page).locator('.el-timeline-item')).toHaveCount(2)
  await closeDetail(page)

  await page.unroute('**/*')
  await mockApi(page, 'all', { nextStep: { key: 'COMPLETED', label: '已完成，流程结束', detail: null, tone: 'success', terminal: true } })
  await page.reload()
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const terminal = detailDialog(page).locator('.el-timeline-item.is-next-step')
  await expect(terminal).toHaveClass(/is-success/)
  await expect(terminal.locator('.next-step-label')).toHaveText('已完成，流程结束')
  await expect(terminal.locator('.next-step-detail')).toHaveCount(0)
  await closeDetail(page)

  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/demand/pending')
  await page.getByRole('button', { name: '进入信息化需求征集' }).click()
  await page.locator('.demand-list-mobile').getByRole('button', { name: '查看', exact: true }).first().click()
  const mobile = detailDialog(page)
  await mobile.getByRole('tab', { name: /处理记录/ }).click()
  const mobileNode = detailTimeline(page).locator('.el-timeline-item.is-next-step')
  await expect(mobileNode).toBeVisible()
  await expect(mobileNode.locator('.next-step-label')).toHaveText('已完成，流程结束')
  await noOverflow(page)
  const overflow = await detailTimeline(page).evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(overflow).toBeLessThanOrEqual(1)
})
