<template>
  <div id="app" :class="{ 'has-icp-footer': showIcpFooter }">
    <div class="icp-page-content"><RouterView v-if="isRouterAlive" /></div>
    <IcpFooter v-if="showIcpFooter" />
  </div>
</template>

<script>
import TduckForm from 'tduck-form-generator'
import { getCurrentDomain } from '@/utils'
import { brand, resolveSystemName } from '@/config/brand'
import IcpFooter from '@/components/IcpFooter.vue'
import { shouldDisplayIcp } from '@/config/compliance'
function cachedName() {
  try {
    return resolveSystemName(JSON.parse(localStorage.getItem('systemConfig') || '{}')?.systemName)
  } catch (e) {
    return brand.name
  }
}

export default {
  components: { IcpFooter },
  computed: {
    showIcpFooter() {
      return shouldDisplayIcp(this.$route.path)
    }
  },
  provide() {
    return {
      reload: this.reload
    }
  },
  data() {
    return {
      isRouterAlive: true,
      systemName: cachedName()
    }
  },
  watch: {
    $route: 'routeChange'
  },
  async created() {
    window.tduckBaseUrl = process.env['VUE_APP_API_ROOT']
    if (process.env['VUE_APP_API_ROOT']) {
      localStorage.setItem(TduckForm.constant.BASE_URL, process.env['VUE_APP_API_ROOT'])
    } else {
      localStorage.setItem(TduckForm.constant.BASE_URL, getCurrentDomain())
    }
    // 获取系统配置并存储到 localStorage
    try {
      const sysRes = await this.$api.get('/public/systemInfoConfig')
      const systemConfig = typeof sysRes.data === 'string' ? JSON.parse(sysRes.data) : sysRes.data || {}
      systemConfig.systemName = resolveSystemName(systemConfig.systemName)
      this.systemName = systemConfig.systemName
      localStorage.setItem('systemConfig', JSON.stringify(systemConfig))
    } catch (error) {
      console.error('获取系统配置失败:', error)
    }
    window.aMapKey = process.env['VUE_APP_MAP_KEY']
    window.aMapSecurityJsCode = process.env['VUE_APP_SECURITY_JSCODE']
    console.log('更新日期：2026 年 5 月 22 日 10:52:08')
  },
  methods: {
    reload() {
      this.isRouterAlive = false
      this.$nextTick(() => (this.isRouterAlive = true))
    },
    routeChange(newVal, oldVal) {
      // 仅路径或参数变化时重建页面；同一路径只改查询参数（如台账页签）不重挂载，避免整页闪烁。
      if (newVal.name == oldVal.name && newVal.path !== oldVal.path) {
        this.reload()
      }
    }
  },
  metaInfo() {
    const name = this.systemName
    return { titleTemplate: (title) => (title ? `${title} - ${name}` : name) }
  }
}
</script>

<style lang="scss">
#app.has-icp-footer {
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh;
}
.icp-page-content {
  display: contents;
}
.has-icp-footer > .icp-page-content {
  display: block;
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
}
.has-icp-footer > .icp-page-content > .demand-shell {
  height: 100%;
}
.has-icp-footer > .icp-page-content > .demand-login {
  min-height: 100%;
}
</style>
