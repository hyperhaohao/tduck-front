// 依据公司《线上系统ICP备案信息展示规范》集中维护，保留完整网站序号。
export const icp = Object.freeze({
  number: '鲁ICP备2026076462号-1',
  queryUrl: 'https://beian.miit.gov.cn/',
  queryLabel: '工业和信息化部备案管理系统'
})

// 登录入口和首页展示；填报、查询、详情及管理内容页不占用空间。
export function shouldDisplayIcp(path) {
  const pathname = (path || '/').replace(/\/+$/, '') || '/'
  return ['/', '/login', '/login/entry', '/demand/home', '/home'].includes(pathname)
}
