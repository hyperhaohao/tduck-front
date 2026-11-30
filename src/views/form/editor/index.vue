<template>
  <FormDesign ref="designer" :question-mode="true" />
</template>
<script>
import TduckForm, { FormDesign } from 'tduck-form-generator'
import 'tduck-form-generator/dist/TduckForm.css'
import mixin from '../TduckFormMixin.js'

export default {
  name: 'FormEditor',
  components: {
    FormDesign
  },
  mixins: [mixin],
  data() {
    return {}
  },
  computed: {},
  mounted() {
    this.saveNowHandler = () => this.saveNow()
    window.addEventListener('designer:save-now', this.saveNowHandler)
  },
  beforeDestroy() {
    if (this.saveNowHandler) window.removeEventListener('designer:save-now', this.saveNowHandler)
  },
  beforeRouteLeave(to, from, next) {
    // 仅离开 /project/form 整体时兜底保存；页内切页签交给 200ms 尾随防抖，
    // 避免每次切换都调用 /user/form/update 刷新 updateTime，被误判为“有改动”。
    if (to.path && to.path.startsWith('/project/form')) {
      next()
      return
    }
    this.saveNow({ wait: 300, next })
  },
  methods: {
    saveNow(options = {}) {
      const designer = this.$refs.designer
      if (!designer || typeof designer.saveProjectInfo !== 'function') {
        if (options.next) options.next()
        return
      }
      try {
        designer.saveProjectInfo()
      } catch (e) {
        /* 保存失败不阻断导航 */
      }
      if (options.next) window.setTimeout(options.next, options.wait || 0)
    }
  }
}
</script>

<style lang="scss"></style>
