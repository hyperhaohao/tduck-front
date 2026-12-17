<template>
  <div class="demand-shell" :class="{ collapsed, 'menu-transitioning': menuTransitioning }">
    <header class="demand-header">
      <div class="header-left">
        <el-badge :is-dot="mobile && hasNotice && !drawer" class="menu-trigger">
          <el-button
            :icon="collapsed && !mobile ? 'el-icon-s-unfold' : 'el-icon-s-fold'"
            circle
            :aria-label="mobile ? '打开导航菜单' : '收缩或展开导航'"
            :aria-expanded="mobile ? drawer : !collapsed"
            @click="toggleMenu"
          />
        </el-badge>
        <router-link class="demand-brand" :class="{ 'is-compact': collapsed && !mobile }" to="/demand/home"><BrandLogo /></router-link>
      </div>
      <div v-if="pageTitle" class="header-page">
        <span class="header-page-divider" aria-hidden="true"></span>
        <span class="header-page-text">{{ pageTitle }}</span>
      </div>
      <div class="header-account">
        <el-badge
          v-if="logged"
          :value="counts.noticeUnread"
          :max="99"
          :hidden="!counts.noticeUnread"
          class="header-notice"
        >
          <el-button
            icon="el-icon-chat-dot-round"
            circle
            :aria-label="`消息中心，未读 ${counts.noticeUnread}`"
            @click="navigate('/demand/messages')"
          />
        </el-badge>
        <template v-if="logged">
          <el-dropdown
            v-if="mobile"
            class="header-account-menu"
            trigger="click"
            @command="accountCommand"
          >
            <button
              type="button"
              class="account-avatar is-trigger"
              aria-haspopup="menu"
              aria-label="账号菜单"
              ><img v-if="user.avatar" :src="user.avatar" alt="" /><span v-else>{{
                (user.name || '员工').slice(0, 1)
              }}</span></button
            >
            <el-dropdown-menu slot="dropdown" class="header-account-dropdown">
              <el-dropdown-item command="logout" icon="el-icon-switch-button"
                >退出登录</el-dropdown-item
              >
            </el-dropdown-menu>
          </el-dropdown>
          <template v-else
            ><span class="account-avatar" aria-hidden="true"
              ><img v-if="user.avatar" :src="user.avatar" alt="" /><span v-else>{{
                (user.name || '员工').slice(0, 1)
              }}</span></span
            ><span class="account-name">{{ user.name || '员工' }}</span
            ><el-button type="text" @click="logout">退出登录</el-button></template
          >
        </template>
        <el-button v-else type="primary" size="small" @click="login">登录</el-button>
      </div>
    </header>
    <div class="demand-body">
      <div v-if="mobile && drawer" class="demand-overlay" @click="drawer = false" />
      <aside class="demand-sidebar" :class="{ 'mobile-open': drawer }" aria-label="主导航">
        <el-menu
          :default-active="$route.path"
          :collapse="!mobile && collapsed"
          :collapse-transition="false"
          @select="navigate"
        >
          <el-menu-item index="/demand/home" aria-label="首页"
            ><i class="el-icon-house" /><span slot="title">首页</span></el-menu-item
          >
          <el-menu-item v-if="logged" index="/demand/messages" aria-label="消息中心"
            ><i class="el-icon-chat-dot-round" /><el-badge
              v-if="collapsed && !mobile"
              :value="counts.noticeUnread"
              :max="99"
              :hidden="!counts.noticeUnread"
              class="nav-badge-compact"
              title="未读消息数" /><span slot="title"
              >消息中心
              <el-badge
                :value="counts.noticeUnread"
                :max="99"
                :hidden="!counts.noticeUnread"
                class="nav-count"
                title="未读消息数" /></span
          ></el-menu-item>
          <el-menu-item v-if="logged && state.global" index="/demand/dingtalk" aria-label="钉钉配置"
            ><i class="el-icon-s-promotion" /><span slot="title">钉钉配置</span></el-menu-item
          >
          <li class="nav-group-title" :class="{ 'is-hidden': collapsed && !mobile }" role="presentation">
            <i class="el-icon-folder-opened" /><span>需求中心</span>
          </li>
          <el-menu-item index="/demand/forms" aria-label="需求收集"
            ><i class="el-icon-document-add" /><span slot="title">需求收集</span></el-menu-item
          >
          <el-menu-item v-if="logged" index="/demand/mine" aria-label="我的需求"
            ><i class="el-icon-tickets" /><el-badge
              v-if="collapsed && !mobile"
              :value="counts.mineUnread"
              :max="99"
              :hidden="!counts.mineUnread"
              class="nav-badge-compact"
              title="存在未读更新的需求数" /><span slot="title"
              >我的需求
              <el-badge
                :value="counts.mineUnread"
                :max="99"
                :hidden="!counts.mineUnread"
                class="nav-count"
                title="存在未读更新的需求数" /></span
          ></el-menu-item>
          <el-menu-item
            v-if="logged && (state.handler || state.manage || state.approver)"
            index="/demand/pending"
            aria-label="待我处理"
            ><i class="el-icon-bell" /><el-badge
              v-if="collapsed && !mobile"
              :value="todoCount"
              :max="99"
              :hidden="!todoCount"
              class="nav-badge-compact"
              title="待办数量（含待审批与未答复追问）" /><span slot="title"
              >待我处理
              <el-badge
                :value="todoCount"
                :max="99"
                :hidden="!todoCount"
                class="nav-count"
                title="待办数量（含待审批与未答复追问）" /></span
          ></el-menu-item>
          <el-menu-item v-if="logged" index="/demand/publications" aria-label="需求台账"
            ><i class="el-icon-notebook-2" /><el-badge
              v-if="collapsed && !mobile"
              :value="counts.publicationUnread"
              :max="99"
              :hidden="!counts.publicationUnread"
              class="nav-badge-compact"
              title="未读公示数" /><span slot="title"
              >需求台账
              <el-badge
                :value="counts.publicationUnread"
                :max="99"
                :hidden="!counts.publicationUnread"
                class="nav-count"
                title="未读公示数" /></span
          ></el-menu-item>
          <el-menu-item
            v-if="logged && (state.global || state.documentAccess)"
            index="/demand/recycle"
            aria-label="回收站"
            ><i class="el-icon-refresh-left" /><span slot="title">回收站</span></el-menu-item
          >
          <el-menu-item
            v-if="logged && state.documentAccess && !state.global"
            index="/demand/manage"
            aria-label="单据管理"
            ><i class="el-icon-folder-checked" /><span slot="title">单据管理</span></el-menu-item
          >
          <el-menu-item v-if="logged && state.global" index="/demand/admin" aria-label="后台管理"
            ><i class="el-icon-setting" /><span slot="title">后台管理</span></el-menu-item
          >
          <el-menu-item v-if="logged && state.org" index="/demand/users" aria-label="用户管理"
            ><i class="el-icon-user" /><span slot="title">用户管理</span></el-menu-item
          >
          <el-menu-item index="/demand/lookup" aria-label="匿名需求查询"
            ><i class="el-icon-search" /><span slot="title">匿名需求查询</span></el-menu-item
          >
        </el-menu>
        <div v-if="!collapsed || mobile" class="sidebar-foot">需求有回应 · 进度可追踪</div>
      </aside>
      <main class="demand-main" tabindex="-1"><router-view :key="$route.path" /></main>
    </div>
  </div>
</template>
<script>
import { demandState, refreshDemand, badgeValue } from '@/utils/demand'
export default {
  name: 'DemandShell',
  data() {
    return {
      state: demandState,
      collapsed: localStorage.getItem('rm-sidebar-collapsed') === 'true',
      menuTransitioning: false,
      menuTimer: null,
      mobile: window.innerWidth < 768,
      drawer: false,
      timer: null
    }
  },
  computed: {
    logged() {
      return !!this.$store.getters['user/isLogin']
    },
    user() {
      try {
        return JSON.parse(this.$store.getters['user/userInfo'] || '{}')
      } catch (e) {
        return {}
      }
    },
    counts() {
      return {
        mineUnread: badgeValue(this.state.mineUnread),
        pending: badgeValue(this.state.pending),
        publicationUnread: badgeValue(this.state.publicationUnread),
        noticeUnread: badgeValue(this.state.noticeUnread),
        approvalPending: badgeValue(this.state.approvalPending)
      }
    },
    todoCount() {
      return this.counts.pending + this.counts.approvalPending
    },
    activeNotices() {
      return [
        { path: '/demand/mine', label: '我的需求：未读', icon: 'el-icon-document', count: this.counts.mineUnread },
        {
          path: '/demand/pending',
          label: '待我处理：待办',
          icon: 'el-icon-tickets',
          count:
            this.state.handler || this.state.manage || this.state.approver ? this.todoCount : 0
        },
        {
          path: '/demand/publications',
          label: '需求公示：未读',
          icon: 'el-icon-bell',
          count: this.counts.publicationUnread
        },
        {
          path: '/demand/messages',
          label: '消息中心：未读',
          icon: 'el-icon-chat-dot-round',
          count: this.counts.noticeUnread
        }
      ].filter((n) => n.count > 0)
    },
    hasNotice() {
      return this.logged && this.activeNotices.length > 0
    },
    pageTitle() {
      return (this.$route && this.$route.meta && this.$route.meta.title) || ''
    }
  },
  created() {
    this.refresh()
    this.timer = setInterval(() => {
      if (!document.hidden) this.refresh()
    }, 30000)
    window.addEventListener('resize', this.resize)
    document.addEventListener('visibilitychange', this.focusRefresh)
    window.addEventListener('demand-updated', this.refresh)
    window.addEventListener('keydown', this.escape)
  },
  beforeDestroy() {
    clearInterval(this.timer)
    clearTimeout(this.menuTimer)
    window.removeEventListener('resize', this.resize)
    document.removeEventListener('visibilitychange', this.focusRefresh)
    window.removeEventListener('demand-updated', this.refresh)
    window.removeEventListener('keydown', this.escape)
  },
  methods: {
    async refresh() {
      try {
        await refreshDemand()
      } catch (e) {
        /* 接口已显示错误，保持上次有效计数等待重试。 */
      }
    },
    resize() {
      const previous = this.mobile
      this.mobile = window.innerWidth < 768
      if (previous !== this.mobile) this.drawer = false
    },
    focusRefresh() {
      if (!document.hidden) this.refresh()
    },
    escape(e) {
      if (e.key === 'Escape') this.drawer = false
    },
    toggleMenu() {
      if (this.mobile) this.drawer = !this.drawer
      else {
        this.collapsed = !this.collapsed
        localStorage.setItem('rm-sidebar-collapsed', String(this.collapsed))
        this.menuTransitioning = !this.collapsed
        clearTimeout(this.menuTimer)
        this.menuTimer = setTimeout(() => {
          this.menuTransitioning = false
        }, 320)
      }
    },
    navigate(path) {
      this.drawer = false
      this.$router.push(path)
    },
    login() {
      this.$router.push({ path: '/login/entry', query: { redirect: this.$route.fullPath } })
    },
    accountCommand(command) {
      if (command === 'logout') this.logout()
    },
    async logout() {
      await this.$store.dispatch('user/logout')
      Object.assign(this.state, {
        admin: false,
        documentAccess: false,
        formManage: false,
        org: false,
        userManage: false,
        permissionApi: false,
        granted: [],
        global: false,
        handler: false,
        manage: false,
        mineUnread: 0,
        pending: 0,
        publicationUnread: 0,
        noticeUnread: 0,
        approvalPending: 0,
        approver: false
      })
      this.$router.replace('/demand/home')
    }
  }
}
</script>
<style lang="scss">
.demand-shell {
  height: 100vh;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  background: #f5f5f7;
  color: #1f2329;
  overflow: hidden;
}
.demand-header {
  height: 60px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 40px 0 20px;
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(20px) saturate(190%);
  -webkit-backdrop-filter: blur(20px) saturate(190%);
  border-bottom: 1px solid rgba(0, 0, 0, 0.05);
  z-index: 100;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 14px;
  width: auto;
  min-width: 0;
}
.header-page {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-left: 20px;
  min-width: 0;
}
.header-page-divider {
  width: 1px;
  height: 18px;
  flex: 0 0 1px;
  border-radius: 1px;
  background: rgba(31, 35, 41, 0.1);
}
.header-page-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #1f2329;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.2px;
}
.demand-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  text-decoration: none;
  color: #1f2329;
  font-weight: 600;
}
.demand-brand > img {
  width: 78px;
  height: 28px;
  object-fit: contain;
}
/* 品牌名随侧栏收缩平滑收起，顶栏页名随之靠左。 */
.demand-brand .ruima-brand-name {
  max-width: 240px;
  overflow: hidden;
  transition: max-width 0.26s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.18s ease,
    margin-left 0.26s cubic-bezier(0.4, 0, 0.2, 1);
}
.demand-brand.is-compact .ruima-brand-name {
  max-width: 0;
  opacity: 0;
  margin-left: -10px;
}
.header-account {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10px;
}
.header-account-menu {
  display: inline-flex;
  align-items: center;
}
.header-account-menu .account-avatar.is-trigger {
  padding: 0;
  border: 0;
  font-family: inherit;
  cursor: pointer;
  transition: box-shadow 0.15s ease;
}
.header-account-menu .account-avatar.is-trigger:hover,
.header-account-menu .account-avatar.is-trigger:focus-visible {
  box-shadow: 0 0 0 3px rgba(51, 112, 255, 0.16);
  outline: none;
}
.header-account-dropdown .el-dropdown-menu__item {
  min-height: 44px;
  padding: 0 18px;
  font-size: 14px;
}
.account-avatar {
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  border-radius: 50%;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #eef4ff, #dbe8ff);
  color: #3370ff;
  font-size: 13px;
  font-weight: 600;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}
.account-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.account-name {
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.demand-body {
  display: flex;
  flex: 1;
  min-height: 0;
  position: relative;
}
.demand-sidebar {
  width: 230px;
  flex-shrink: 0;
  margin: 20px 0 20px 20px;
  padding: 16px 12px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  background: rgba(255, 255, 255, 0.75);
  backdrop-filter: blur(20px) saturate(180%);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  border: 1px solid rgba(0, 0, 0, 0.04);
  border-radius: 20px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.015);
  overflow-y: auto;
}
.demand-sidebar::-webkit-scrollbar {
  width: 0;
}
.demand-sidebar .el-menu {
  border: 0;
  background: transparent;
}
.demand-sidebar .el-menu-item {
  height: 44px;
  line-height: 44px;
  padding: 0 16px;
  margin-bottom: 6px;
  border-radius: 12px;
  color: #515154;
  font-size: 14.5px;
  font-weight: 500;
  transition: all 0.25s cubic-bezier(0.25, 0.8, 0.25, 1);
}
.demand-sidebar .el-menu-item i {
  margin-right: 12px;
  color: #86868b;
  font-size: 16px;
  transition: all 0.25s ease;
}
.demand-sidebar .el-menu-item span {
  transition: transform 0.25s ease;
}
.demand-sidebar .el-menu-item:hover {
  background: rgba(0, 0, 0, 0.035);
  color: #1d1d1f;
}
.demand-sidebar .el-menu-item:hover i {
  color: #1d1d1f;
  transform: scale(1.1);
}
.demand-sidebar .el-menu-item:hover span {
  transform: translateX(2px);
}
.demand-sidebar .el-menu-item.is-active {
  background: linear-gradient(135deg, #3370ff 0%, #1d4ed8 100%) !important;
  color: #ffffff !important;
  box-shadow: 0 8px 20px rgba(51, 112, 255, 0.25);
  font-weight: 600;
}
.demand-sidebar .el-menu-item.is-active i {
  color: #ffffff !important;
}
.demand-sidebar .el-menu-item.is-active:hover span {
  transform: none;
}
.demand-sidebar .nav-count {
  margin-left: 8px;
  vertical-align: baseline;
}
.nav-badge-compact {
  position: absolute;
  top: 6px;
  right: 2px;
  animation: nav-badge-pop 0.22s cubic-bezier(0.34, 1.56, 0.64, 1) 0.04s both;
}
@keyframes nav-badge-pop {
  from {
    opacity: 0;
    transform: scale(0.5);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
.demand-sidebar .el-badge__content {
  border: 0;
}
.nav-group-title {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 32px;
  margin: 12px 0 4px;
  padding: 0 16px;
  color: #86868b;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.4px;
  list-style: none;
  overflow: hidden;
  transition: height 0.26s cubic-bezier(0.4, 0, 0.2, 1), margin 0.26s cubic-bezier(0.4, 0, 0.2, 1),
    padding 0.26s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.16s ease;
}
/* 收缩时分组标题高度归零，避免下方菜单项瞬间上跳。 */
.nav-group-title.is-hidden {
  height: 0;
  margin-top: 0;
  margin-bottom: 0;
  padding-top: 0;
  padding-bottom: 0;
  opacity: 0;
}
.nav-group-title i {
  font-size: 14px;
}
.sidebar-foot {
  margin-top: auto;
  padding: 30px 12px 4px;
  color: #86868b;
  font-size: 11px;
}
.demand-main {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  padding: 20px;
  box-sizing: border-box;
}
.collapsed .demand-sidebar {
  width: 80px;
  margin: 20px 0 20px 20px;
}
.collapsed .demand-sidebar .el-menu--collapse {
  width: 56px;
}
.collapsed .demand-sidebar .el-menu-item i {
  margin: 0;
  width: 16px;
}
@media (min-width: 768px) {
  /* 收缩态菜单依赖 Element 的悬停提示，侧栏不能裁剪弹出层。 */
  .collapsed .demand-sidebar {
    overflow: visible;
  }
  /* 收缩/展开过渡：侧栏、菜单宽度与菜单文字同步，260ms 与品牌名一致。 */
  .demand-sidebar {
    transition: width 0.26s cubic-bezier(0.4, 0, 0.2, 1);
  }
  .demand-sidebar .el-menu {
    width: 206px;
    transition: width 0.26s cubic-bezier(0.4, 0, 0.2, 1);
  }
  .collapsed .demand-sidebar .el-menu {
    width: 56px;
  }
  /* 展开时菜单文字随侧栏宽度淡入；收缩态文字由 Element 收进悬停提示。 */
  .menu-transitioning .demand-sidebar .el-menu .el-menu-item > span {
    display: inline-block;
    overflow: hidden;
    white-space: nowrap;
    animation: nav-label-in 0.26s cubic-bezier(0.4, 0, 0.2, 1) both;
  }
}
@keyframes nav-label-in {
  from {
    opacity: 0;
    transform: translateX(-8px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}
@media (min-width: 768px) and (max-height: 720px) {
  .collapsed .demand-sidebar {
    overflow-y: auto;
  }
}
@media (prefers-reduced-motion: reduce) {
  .demand-sidebar,
  .demand-sidebar .el-menu,
  .demand-sidebar .el-menu .el-menu-item > span,
  .nav-group-title,
  .demand-brand .ruima-brand-name,
  .nav-badge-compact {
    transition: none !important;
    animation: none !important;
  }
}
.demand-page {
  background: #fff;
  border: 1px solid rgba(0, 0, 0, 0.04);
  border-radius: 20px;
  padding: 38px;
  min-height: 100%;
  box-sizing: border-box;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.015);
}
.demand-page h1 {
  margin: 0 0 6px;
  font-size: 24px;
  font-weight: 700;
  color: #1f2329;
  letter-spacing: -0.5px;
}
/* 页面标题仅保留给读屏与自动化断言，视觉上不占空间。 */
.demand-sr-title {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.demand-toolbar {
  display: flex;
  gap: 12px;
  align-items: center;
  flex-wrap: wrap;
  background: #fff;
  border: 1px solid #eaebee;
  border-radius: 12px;
  padding: 8px 12px;
  margin: 0 0 20px;
  box-shadow: 0 4px 12px rgba(31, 35, 41, 0.02);
}
.demand-toolbar > .el-input {
  width: 220px;
}
.demand-toolbar > .el-select {
  width: 150px;
}
.demand-toolbar > .el-date-editor {
  width: 280px;
}
.demand-toolbar .toolbar-search {
  width: 220px;
}
.demand-toolbar .toolbar-select {
  width: 150px;
}
.demand-toolbar .toolbar-date {
  width: 280px;
}
/* 手机端工具栏的分组容器在桌面只做语义包裹，不参与布局。 */
.demand-toolbar-search,
.demand-filter-panel,
.demand-toolbar-actions,
.demand-filter-panel-actions {
  display: contents;
}
.demand-mobile-only {
  display: none !important;
}
.demand-filter-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  margin-left: 6px;
  padding: 0 5px;
  border-radius: 9px;
  background: #3370ff;
  color: #fff;
  font-size: 11px;
  line-height: 1;
}
.demand-toolbar .el-input__inner,
.demand-toolbar .el-textarea__inner {
  background: #f1f2f5;
  border: 1px solid transparent;
  border-radius: 8px;
  height: 34px;
  line-height: 34px;
  font-size: 13px;
  color: #1f2329;
  transition: all 0.25s ease;
}
.demand-toolbar .el-input__inner::placeholder {
  color: #8f959e;
}
.demand-toolbar .el-input__inner:focus,
.demand-toolbar .el-textarea__inner:focus {
  background: #fff;
  border-color: rgba(51, 112, 255, 0.3);
  box-shadow: 0 0 0 3px rgba(51, 112, 255, 0.08);
}
.demand-toolbar .el-input__prefix {
  color: #8f959e;
}
.demand-toolbar .el-button {
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  color: #646a73;
  background: #f1f2f5;
  border-color: transparent;
}
.demand-toolbar .el-button:hover,
.demand-toolbar .el-button:focus {
  background: #e8ebf0;
  color: #1f2329;
  border-color: transparent;
}
.demand-toolbar .el-button:focus-visible {
  box-shadow: 0 0 0 3px rgba(51, 112, 255, 0.18);
}
.demand-toolbar .el-button--primary {
  color: #fff;
  background: #3370ff;
  border-color: #3370ff;
}
.demand-toolbar .el-button--primary:hover,
.demand-toolbar .el-button--primary:focus {
  color: #fff;
  background: #5a8fec;
  border-color: #5a8fec;
}
.demand-toolbar .el-button--text {
  height: auto;
  padding: 0;
  background: transparent;
}
.demand-toolbar-end {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-left: auto;
  flex-wrap: nowrap;
}
.demand-toolbar-end > .el-input {
  width: 220px;
  flex: 0 0 220px;
}
.demand-toolbar-end > .el-select {
  width: 150px;
  flex: 0 0 150px;
}
.demand-toolbar-end > .el-date-editor {
  width: 280px;
  flex: 0 0 280px;
}
.demand-pill-group {
  display: flex;
  gap: 2px;
  padding: 3px;
  border-radius: 8px;
  background: #f1f2f5;
}
.demand-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #646a73;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}
.demand-pill:hover {
  color: #1f2329;
}
.demand-pill.is-active {
  color: #3370ff;
  background: #fff;
  font-weight: 600;
  box-shadow: 0 2px 6px rgba(31, 35, 41, 0.08);
}
.demand-pill-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  opacity: 0.65;
}
.demand-pill.is-active .demand-pill-dot {
  opacity: 1;
  transform: scale(1.1);
}
.demand-page > .el-radio-group {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 8px;
  background: #f1f2f5;
  margin-bottom: 20px;
}
.demand-page > .el-radio-group .el-radio-button {
  margin: 0;
}
.demand-page > .el-radio-group .el-radio-button__inner {
  border: 0 !important;
  border-radius: 6px !important;
  background: transparent;
  box-shadow: none !important;
  color: #646a73;
  font-size: 13px;
  font-weight: 500;
  padding: 6px 14px;
}
.demand-page > .el-radio-group .el-radio-button__inner:hover {
  color: #1f2329;
}
.demand-page > .el-radio-group .el-radio-button.is-active .el-radio-button__inner,
.demand-page > .el-radio-group .el-radio-button__orig-radio:checked + .el-radio-button__inner {
  background: #fff !important;
  border-color: transparent !important;
  color: #3370ff !important;
  font-weight: 600;
  box-shadow: 0 2px 6px rgba(31, 35, 41, 0.08) !important;
}
.demand-page > .el-radio-group .el-radio-button.is-active + .el-radio-button .el-radio-button__inner {
  border-left-color: transparent !important;
}
.demand-page .el-tabs__header {
  margin-bottom: 20px;
}
.demand-page .el-tabs__nav-wrap::after {
  display: none;
}
.demand-page .el-tabs__item {
  height: 40px;
  line-height: 40px;
  padding: 0 18px;
  color: #646a73;
  font-size: 14px;
  font-weight: 500;
}
.demand-page .el-tabs__item.is-active {
  color: #3370ff;
  font-weight: 600;
}
.demand-page .el-tabs__active-bar {
  height: 3px;
  border-radius: 2px;
  background: #3370ff;
}
.demand-page .el-tag {
  border-radius: 6px;
  font-weight: 600;
}
.demand-page .el-button {
  border-radius: 8px;
}
.demand-page .el-button--primary {
  background: #3370ff;
  border-color: #3370ff;
}
.demand-page .el-button--primary:hover {
  background: #5a8fec;
  border-color: #5a8fec;
}
.demand-page .el-pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  margin-top: 30px;
  white-space: normal;
}
.demand-page .el-pagination .el-pager li,
.demand-page .el-pagination .btn-prev,
.demand-page .el-pagination .btn-next {
  border-radius: 6px;
}
.demand-page .el-table {
  background: transparent;
}
.demand-page .el-table::before {
  display: none;
}
.demand-page .el-table th {
  background: #fcfdfe !important;
  color: #1f2329;
  font-weight: 700;
  font-size: 13px;
  padding: 14px 0;
  border-bottom: 1px solid #eaebee;
}
.demand-page .el-table td {
  color: #1f2329;
  font-size: 13px;
  padding: 14px 0;
  border-bottom: 1px solid #f1f2f5;
}
.demand-page .el-table tr {
  transition: background-color 0.25s ease;
}
.demand-page .el-table tr:hover > td {
  background: #f7f9fc !important;
}
.demand-page .el-table .el-button--text {
  color: #646a73;
  font-weight: 600;
  padding: 0;
}
.demand-page .el-table .el-button--text:hover {
  color: #3370ff;
}
.demand-page .el-table .danger-text,
.demand-page .el-table .danger-text:hover {
  color: #f56c6c;
}
.demand-page .demand-table-compact th,
.demand-page .demand-table-compact td {
  font-size: 13px;
  padding: 10px 0;
}
.demand-page .demand-table-compact .cell {
  padding-left: 6px;
  padding-right: 6px;
}
.demand-table-compact .nowrap-cell .cell {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* 末尾占位列只用于吸收剩余宽度，不参与横向撑开。 */
.demand-page .demand-table-compact .cell {
  min-width: 0;
}
.demand-table-compact .request-title,
.demand-table-compact .request-meta {
  display: block;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.demand-table-compact .request-title .el-tag,
.demand-table-compact .request-meta .el-tag {
  margin-left: 4px;
}
/* 待审批行第二行：允许换行，避免 1024 宽度下级别/部门/候选人被省略号截断。 */
.demand-table-compact .approval-hint {
  display: block;
  margin-top: 2px;
  color: #e6a23c;
  line-height: 1.4;
  white-space: normal;
  word-break: break-word;
}
.demand-page .el-empty {
  padding: 50px 0;
}
.demand-error {
  margin: 20px 0;
}
.demand-muted {
  color: #8f959e;
}
.demand-link {
  color: #3370ff;
  cursor: pointer;
}
.demand-list-mobile {
  display: none;
}
.demand-tags {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.demand-card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 20px;
  align-items: stretch;
  min-width: 0;
}
.demand-card-grid > .el-empty {
  grid-column: 1 / -1;
}
.demand-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: #fff;
  border: 1px solid #eaebee;
  border-radius: 16px;
  box-shadow: 0 4px 18px rgba(31, 35, 41, 0.03);
  overflow: hidden;
  transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease;
}
.demand-card-full,
.demand-card-compact {
  padding: 0;
}
.demand-card-clickable {
  cursor: pointer;
}
.demand-card-clickable:focus-visible {
  outline: 2px solid rgba(51, 112, 255, 0.45);
  outline-offset: 2px;
}
@media (hover: hover) and (pointer: fine) {
  .demand-card:hover {
    border-color: rgba(51, 112, 255, 0.25);
    box-shadow: 0 18px 34px rgba(31, 35, 41, 0.08);
  }
  .demand-card-clickable:hover {
    transform: translateY(-4px);
  }
  .demand-card-clickable:hover .demand-card-title {
    color: #3370ff;
  }
}
.demand-card-cover {
  position: relative;
  flex: 0 0 110px;
  height: 110px;
  overflow: hidden;
  border-bottom: 1px solid #f1f2f5;
  background: radial-gradient(140px 90px at 84% 16%, rgba(51, 112, 255, 0.1), transparent 70%),
    linear-gradient(135deg, #eef4ff 0%, #f7faff 58%, #fff 100%);
}
.demand-card-cover-pattern {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #3370ff;
  opacity: 0.55;
  transition: transform 0.4s ease, opacity 0.4s ease;
}
.demand-card-cover-pattern svg {
  width: 70px;
  height: 70px;
}
.demand-card:hover .demand-card-cover-pattern {
  transform: scale(1.05);
  opacity: 0.75;
}
.demand-card-full.is-voided .demand-card-cover,
.demand-card-full.is-ended .demand-card-cover {
  filter: grayscale(0.35);
  opacity: 0.78;
}
.demand-card-type {
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 5px 10px;
  border-radius: 6px;
  background: rgba(51, 112, 255, 0.08);
  color: #3370ff;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.2px;
}
.demand-card-body {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 16px 18px 14px;
}
.demand-card-title-row {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}
.demand-card-title {
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
  color: #1f2329;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.demand-card-title.is-clickable {
  cursor: pointer;
}
.demand-card-title.is-clickable:hover {
  color: #3370ff;
}
.demand-card-title-row > .el-tag {
  flex: 0 0 auto;
  margin-top: 2px;
}
.demand-card-desc {
  margin: 8px 0 0;
  color: #8f959e;
  font-size: 13px;
  line-height: 1.6;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.demand-card-kicker {
  margin-top: 4px;
  color: #8f959e;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.demand-card-line {
  margin-top: 6px;
  color: #646a73;
  font-size: 13px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.demand-card-time {
  margin-top: 6px;
  color: #8f959e;
  font-size: 12px;
}
.demand-card-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  margin-top: 12px;
  color: #8f959e;
  font-size: 12px;
}
.demand-card-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 500;
  white-space: nowrap;
}
.demand-card-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #c0c4cc;
}
.demand-card-status.is-live {
  color: #409eff;
}
.demand-card-status.is-live .demand-card-status-dot {
  background: #409eff;
  animation: demand-pulse 2s infinite;
}
.demand-card-status.is-idle,
.demand-card-status.is-ended {
  color: #8f959e;
}
.demand-card-status.is-voided {
  color: #d9534f;
}
.demand-card-status.is-voided .demand-card-status-dot {
  background: #f56c6c;
}
.demand-card-meta-end {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}
.demand-card-count {
  font-variant-numeric: tabular-nums;
}
.demand-card-tags {
  margin-top: auto;
  padding-top: 10px;
  gap: 6px;
}
@keyframes demand-pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(51, 112, 255, 0.35);
  }
  70% {
    box-shadow: 0 0 0 6px rgba(51, 112, 255, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(51, 112, 255, 0);
  }
}
.demand-card-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-height: 50px;
  padding: 10px 14px;
  background: #fcfdfe;
  border-top: 1px solid #f1f2f5;
}
.demand-card-actions-main {
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}
.demand-card-actions .el-button {
  margin: 0;
}
.demand-card-action.el-button {
  height: 30px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
}
.demand-card-action.is-primary {
  color: #3370ff;
  background: #eef4ff;
  border-color: transparent;
}
.demand-card-action.is-primary:hover,
.demand-card-action.is-primary:focus {
  color: #fff;
  background: #3370ff;
  border-color: #3370ff;
}
.demand-card-action.is-primary.is-disabled,
.demand-card-action.is-primary:disabled {
  color: #c0c4cc;
  background: #f5f7fa;
  border-color: #e4e7ed;
}
.demand-card-action.is-secondary {
  color: #646a73;
  background: transparent;
  border-color: #eaebee;
}
.demand-card-action.is-secondary:hover,
.demand-card-action.is-secondary:focus {
  color: #1f2329;
  background: #f1f2f5;
  border-color: #d1d5db;
}
.demand-card-link {
  display: inline-flex;
  align-items: center;
  height: 30px;
  padding: 0 10px;
  border-radius: 8px;
  color: #3370ff;
  background: #eef4ff;
  font-size: 12px;
  font-weight: 600;
}
.demand-card-more {
  flex: 0 0 auto;
  margin-left: auto;
}
.demand-card-more-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #8f959e;
  font: inherit;
  outline: none;
  cursor: pointer;
}
.demand-card-more-trigger:hover,
.demand-card-more-trigger:focus-visible {
  background: #f1f2f5;
  color: #1f2329;
  box-shadow: 0 0 0 2px rgba(51, 112, 255, 0.22);
}
.demand-card-more-menu.el-dropdown-menu {
  min-width: 148px;
  padding: 6px;
  border: 1px solid #eaebee;
  border-radius: 10px;
  box-shadow: 0 12px 28px rgba(31, 35, 41, 0.12);
}
.demand-card-more-menu .el-dropdown-menu__item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 6px;
  color: #1f2329;
  font-size: 13px;
  line-height: 1.4;
}
.demand-card-more-menu .el-dropdown-menu__item--divided {
  margin-top: 6px;
  padding-top: 10px;
  border-top: 1px solid #f1f2f5;
}
.demand-card-more-menu .el-dropdown-menu__item--divided::before {
  display: none;
}
.demand-card-more-menu .el-dropdown-menu__item i {
  margin-right: 0;
}
.demand-card-more-menu .el-dropdown-menu__item.is-warning {
  color: #b88230;
}
.demand-card-more-menu .el-dropdown-menu__item.is-danger {
  color: #f56c6c;
}
.demand-card-more-menu .el-dropdown-menu__item.is-warning:hover {
  background: rgba(230, 162, 60, 0.08);
  color: #b88230;
}
.demand-card-more-menu .el-dropdown-menu__item.is-danger:hover {
  background: rgba(245, 108, 108, 0.08);
  color: #f56c6c;
}
.demand-card-compact .demand-card-body {
  padding: 16px 18px 14px;
}
.demand-card-compact .demand-card-title {
  font-size: 15px;
}
.demand-preline {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.demand-detail-drawer .el-drawer__body {
  overflow-y: auto;
  padding: 0 24px 24px;
}
.demand-detail-drawer .el-drawer__header {
  margin-bottom: 18px;
  color: #303133;
}
.demand-detail-drawer .el-form-item__content {
  overflow-wrap: anywhere;
}
.demand-detail-drawer .el-tabs__content {
  overflow: visible;
}
.demand-detail-drawer .el-textarea__inner {
  resize: vertical;
}
.demand-detail-drawer .el-button--primary {
  background: #3370ff;
  border-color: #3370ff;
}
.demand-window {
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 24px 80px rgba(15, 23, 42, 0.18), 0 4px 16px rgba(15, 23, 42, 0.06);
  transition: opacity 0.16s ease, box-shadow 0.16s ease;
}
.demand-window.is-dragging {
  opacity: 0.84;
  box-shadow: 0 16px 44px rgba(15, 23, 42, 0.16);
  transition: none;
}
.demand-window.is-resizing {
  transition: none;
}
.demand-window.is-dragging .detail-head,
.demand-window.is-dragging .el-dialog__header {
  cursor: grabbing;
}
body.demand-window-dragging {
  cursor: grabbing;
  user-select: none;
}
body.demand-window-resizing {
  cursor: nwse-resize;
  user-select: none;
}
.demand-window.is-fullscreen {
  border: 0;
  border-radius: 0;
}
.demand-window .detail-head,
.demand-window .el-dialog__header {
  cursor: grab;
  touch-action: none;
}
.demand-window .detail-head-tools,
.demand-window .detail-action-bar,
.demand-window .el-dialog__headerbtn {
  cursor: default;
}
.demand-window-grip {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 32px;
  color: #b3bdcc;
  font-size: 15px;
  line-height: 1;
  cursor: grab;
  transition: color 0.15s;
}
.demand-window-grip:hover {
  color: #7b8798;
}
.demand-window.is-dragging .demand-window-grip {
  cursor: grabbing;
}
.demand-window .el-form-item {
  margin-bottom: 12px;
}
.demand-window .el-form-item__label {
  color: #5b6472;
  font-size: 13px;
  line-height: 1.5;
  padding-bottom: 6px;
}
.demand-window .el-input__inner,
.demand-window .el-textarea__inner {
  border-color: #dfe4ec;
  border-radius: 6px;
}
.demand-window .el-input__inner:focus,
.demand-window .el-textarea__inner:focus {
  border-color: #3370ff;
  box-shadow: 0 0 0 3px rgba(51, 112, 255, 0.12);
}
.demand-window .el-button {
  border-radius: 6px;
}
.demand-detail-dialog {
  max-width: calc(100vw - 48px);
}
.demand-detail-dialog .el-dialog__header {
  display: none;
}
.demand-detail-dialog .el-dialog__body {
  height: min(90vh, 900px);
  padding: 0;
  overflow: hidden;
}
.demand-detail-dialog.is-fullscreen {
  max-width: none;
}
.demand-detail-dialog.is-fullscreen .el-dialog__body {
  height: 100%;
}
.demand-detail-dialog .el-form-item__content {
  overflow-wrap: anywhere;
}
.demand-detail-dialog .el-textarea__inner {
  resize: vertical;
}
.demand-detail-dialog .el-button--primary,
.demand-action-dialog .el-button--primary {
  background: #3370ff;
  border-color: #3370ff;
}
.demand-action-dialog {
  max-width: calc(100vw - 32px);
}
.el-dialog__wrapper[data-demand-window-centered] {
  display: flex;
}
.el-dialog__wrapper[data-demand-window-centered] > .el-dialog {
  flex: 0 0 auto;
  margin: auto !important;
}
.demand-action-dialog .el-dialog__header {
  padding: 16px 20px 12px;
  border-bottom: 1px solid #e8edf5;
  background: #fbfcfe;
}
.demand-action-dialog .el-dialog__title {
  color: #303133;
  font-size: 16px;
  font-weight: 600;
}
.demand-action-dialog .el-dialog__headerbtn {
  top: 16px;
  right: 20px;
}
.demand-action-dialog .el-dialog__body {
  max-height: min(66vh, 680px);
  padding: 18px 20px;
  overflow-y: auto;
}
.demand-action-dialog .el-dialog__footer {
  padding: 12px 20px 16px;
  border-top: 1px solid #e8edf5;
  background: #fafbfc;
}
.demand-action-dialog .el-dialog__footer .el-button {
  min-width: 84px;
}
.demand-action-dialog.is-fullscreen {
  display: flex;
  flex-direction: column;
  max-width: none;
  height: 100%;
  border-radius: 0;
}
.demand-action-dialog.is-fullscreen .el-dialog__body {
  flex: 1;
  max-height: none;
  overflow-y: auto;
}
.demand-action-dialog .el-form-item__content {
  overflow-wrap: anywhere;
}
.demand-action-dialog .el-textarea__inner {
  resize: vertical;
}
.el-dialog__wrapper[data-demand-window-resizable] > .el-dialog:not(.is-fullscreen)::after {
  content: '';
  position: absolute;
  right: 2px;
  bottom: 2px;
  z-index: 10;
  width: 16px;
  height: 16px;
  border-radius: 3px;
  background-image: linear-gradient(
    135deg,
    transparent 0 45%,
    #b6c1d1 45% 53%,
    transparent 53% 67%,
    #b6c1d1 67% 75%,
    transparent 75%
  );
  cursor: nwse-resize;
  touch-action: none;
}
.el-dialog__wrapper[data-demand-window-resizable] > .el-dialog:not(.is-fullscreen):hover::after {
  background-color: rgba(51, 112, 255, 0.06);
}
.el-dialog__wrapper[data-demand-window-resized] > .el-dialog:not(.is-fullscreen) {
  width: var(--demand-window-width) !important;
  height: var(--demand-window-height) !important;
}
.el-dialog__wrapper[data-demand-window-resized] > .demand-detail-dialog:not(.is-fullscreen),
.el-dialog__wrapper[data-demand-window-resized] > .demand-action-dialog:not(.is-fullscreen) {
  display: flex;
  flex-direction: column;
}
.el-dialog__wrapper[data-demand-window-resized] > .demand-detail-dialog:not(.is-fullscreen) .el-dialog__body {
  flex: 1 1 auto;
  min-height: 0;
  height: auto;
}
.el-dialog__wrapper[data-demand-window-resized] > .demand-action-dialog:not(.is-fullscreen) .el-dialog__body {
  flex: 1 1 auto;
  min-height: 0;
  max-height: none;
  overflow-y: auto;
}
.demand-window-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding-right: 28px;
}
.demand-window-title-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.demand-window-title .demand-window-maximize {
  margin-left: auto;
}
@media (prefers-reduced-motion: reduce) {
  .demand-window {
    transition: none;
  }
}
.demand-overlay {
  display: none;
}
@media (max-width: 1200px) {
  .demand-main {
    padding: 16px;
  }
  .demand-page {
    padding: 24px;
  }
  .demand-sidebar {
    margin: 16px 0 16px 16px;
  }
}
@media (max-width: 767px) {
  .demand-header {
    height: 58px;
    padding: 0 12px;
  }
  .demand-header .el-button.is-circle {
    width: 40px;
    height: 40px;
    padding: 0;
  }
  .header-left {
    flex: 1 1 auto;
    gap: 8px;
    overflow: hidden;
  }
  .header-page {
    display: none;
  }
  .demand-brand {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    font-size: 16px;
  }
  .demand-brand > img {
    display: none;
  }
  .demand-brand .ruima-brand-name {
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .header-account {
    flex: 0 0 auto;
    gap: 8px;
  }
  .account-name {
    display: none;
  }
  .account-avatar {
    width: 32px;
    height: 32px;
    font-size: 12px;
  }
  .demand-sidebar,
  .collapsed .demand-sidebar {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 240px;
    margin: 0;
    border-radius: 0 20px 20px 0;
    z-index: 1002;
    transform: translateX(-100%);
    transition: transform 0.2s;
  }
  .demand-sidebar.mobile-open {
    transform: translateX(0);
  }
  .demand-overlay {
    display: block;
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.3);
    z-index: 1001;
  }
  .demand-main {
    padding: 12px;
  }
  .demand-page {
    padding: 18px;
    border-radius: 16px;
  }
  .demand-page h1 {
    font-size: 21px;
  }
  .demand-toolbar {
    gap: 8px;
    padding: 10px;
    align-items: stretch;
  }
  .demand-toolbar > .el-input,
  .demand-toolbar > .el-select,
  .demand-toolbar > .el-date-editor {
    width: 100%;
  }
  .demand-toolbar-search {
    display: flex;
    width: 100%;
    align-items: center;
    gap: 8px;
    order: 1;
  }
  .demand-toolbar .toolbar-search {
    flex: 1 1 auto;
    width: 100%;
  }
  .demand-toolbar .toolbar-search-submit {
    display: inline-flex;
    flex: 0 0 64px;
    align-items: center;
    justify-content: center;
    height: 40px;
    margin: 0;
    padding: 0;
  }
  .demand-toolbar .toolbar-search .el-input__inner {
    height: 40px;
    line-height: 40px;
    font-size: 14px;
  }
  .demand-filter-panel {
    display: none;
    width: 100%;
    flex-wrap: wrap;
    gap: 8px;
    padding-top: 10px;
    border-top: 1px solid #eef1f5;
    order: 3;
  }
  .demand-toolbar.is-filter-open .demand-filter-panel {
    display: flex;
  }
  .demand-filter-panel .toolbar-select,
  .demand-filter-panel .toolbar-date {
    width: 100%;
  }
  .demand-toolbar .toolbar-select .el-input__inner,
  .demand-toolbar .toolbar-date.el-range-editor {
    height: 40px;
    line-height: 40px;
  }
  .demand-filter-panel-actions {
    display: flex;
    width: 100%;
    gap: 8px;
  }
  .demand-filter-panel-actions .el-button {
    flex: 1 1 0;
    height: 40px;
    margin: 0;
  }
  .demand-toolbar-actions {
    display: flex;
    width: 100%;
    flex-wrap: wrap;
    gap: 8px;
    order: 2;
  }
  .demand-toolbar-actions > .el-button {
    flex: 0 0 auto;
    height: 40px;
    margin: 0;
    padding: 0 12px;
    white-space: nowrap;
  }
  .demand-mobile-only {
    display: inline-flex !important;
  }
  .demand-desktop-only {
    display: none !important;
  }
  .demand-filter-toggle.is-open {
    background: #e8efff;
    color: #3370ff;
  }
  .demand-toolbar-more {
    flex: 0 0 40px;
  }
  .demand-toolbar-more .el-button {
    width: 40px;
    height: 40px;
    margin: 0;
    padding: 0;
  }
  .demand-toolbar-end {
    width: 100%;
    margin-left: 0;
    flex-wrap: wrap;
  }
  .demand-toolbar-end > .el-input,
  .demand-toolbar-end > .el-select,
  .demand-toolbar-end > .el-date-editor {
    width: 100%;
    flex: 1 1 100%;
  }
  .demand-pill-group {
    width: 100%;
    flex-wrap: wrap;
  }
  .demand-card-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }
  .demand-card-cover {
    flex: 0 0 44px;
    height: 44px;
    display: flex;
    align-items: center;
    padding: 0 14px;
    background: linear-gradient(90deg, #eef4ff 0%, #f7faff 72%, #fff 100%);
  }
  .demand-card-cover-pattern {
    display: none;
  }
  .demand-card-type {
    position: static;
    padding: 3px 8px;
    border-radius: 5px;
    font-size: 11px;
    line-height: 1.3;
  }
  .demand-card-body,
  .demand-card-compact .demand-card-body {
    padding: 14px 16px 12px;
  }
  .demand-card-desc,
  .demand-card-kicker,
  .demand-card-time {
    color: #6b7280;
  }
  .demand-card-actions {
    padding: 10px 12px;
  }
  .demand-card-more-trigger,
  .demand-card-link {
    height: 40px;
  }
  .demand-card-more-trigger {
    width: 40px;
  }
  .demand-list-desktop {
    display: none;
  }
  .demand-list-mobile {
    display: grid;
    gap: 12px;
  }
  .demand-detail-drawer .el-drawer__body {
    padding: 0 16px 20px;
  }
  .demand-detail-drawer .el-drawer__header {
    padding: 18px 16px 0;
  }
  .demand-page .el-button,
  .demand-detail-drawer .el-button,
  .demand-detail-dialog .el-button,
  .demand-action-dialog .el-button {
    min-height: 40px;
  }
  .demand-action-dialog .el-dialog__header {
    padding: 14px 16px 12px;
  }
  .demand-action-dialog .demand-window-title {
    padding-right: 40px;
  }
  .demand-action-dialog .el-dialog__headerbtn {
    top: 14px;
    right: 14px;
    width: 40px;
    height: 40px;
  }
  .demand-action-dialog .el-dialog__body {
    padding: 14px 16px;
    font-size: 14px;
  }
  .demand-action-dialog .el-textarea__inner {
    min-height: 150px;
    font-size: 14px;
  }
  .demand-action-dialog .el-dialog__footer {
    padding: 12px 16px max(12px, env(safe-area-inset-bottom));
  }
  .demand-action-dialog .el-dialog__footer .el-button {
    min-width: 0;
  }
  .demand-window .detail-head {
    touch-action: auto;
  }
  .demand-window .detail-action-bar {
    touch-action: pan-x;
  }
  .demand-detail-drawer .el-form-item__label {
    float: none;
    display: block;
    text-align: left;
  }
  .demand-detail-drawer .el-form-item__content {
    margin-left: 0 !important;
  }
}
@media (prefers-reduced-motion: reduce) {
  .demand-sidebar {
    transition: none;
  }
  .demand-card {
    transition: none;
  }
  .demand-card:hover {
    transform: none;
  }
  .demand-card-status-dot {
    animation: none !important;
  }
}
</style>
