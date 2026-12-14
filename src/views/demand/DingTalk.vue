<template>
  <div class="demand-page dingtalk-page">
    <h1 class="demand-sr-title">钉钉配置</h1>
    <component :is="dingtalkPanel" />
  </div>
</template>
<script>
import DingTalkPanel from './components/DingTalkPanel'

export default {
  name: 'DemandDingTalk',
  components: { DingTalkPanel },
  data() {
    return { dingtalkPanel: DingTalkPanel }
  }
}
</script>
<style scoped>
.dingtalk-page {
  display: grid;
  gap: 16px;
}
</style>
