<template>
  <footer class="icp-footer" aria-label="ICP备案信息">
    <a :href="icp.queryUrl" target="_blank" rel="noopener noreferrer">{{ icp.number }}</a>
    <div><a :href="icp.queryUrl" target="_blank" rel="noopener noreferrer">{{ icp.queryLabel }}</a></div>
  </footer>
</template>

<script>
import { icp } from '@/config/compliance'

export default {
  name: 'IcpFooter',
  data() {
    return { icp }
  }
}
</script>

<style scoped>
.icp-footer {
  flex: none;
  padding: 1px 12px calc(1px + env(safe-area-inset-bottom, 0px));
  background: #fafbfc;
  color: #4e5969;
  font-size: 12px;
  line-height: 14px;
  text-align: center;
  overflow-wrap: anywhere;
}
.icp-footer a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.icp-footer a:hover {
  color: #245bdb;
}
.icp-footer a:focus-visible {
  outline: 2px solid #245bdb;
  outline-offset: 3px;
}
</style>
