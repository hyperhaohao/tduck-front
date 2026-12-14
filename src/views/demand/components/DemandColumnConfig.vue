<template>
  <el-dialog
    title="显示列配置"
    :visible.sync="visible"
    :width="mobile ? '94%' : '520px'"
    append-to-body
    custom-class="demand-detail-drawer"
    ><demand-column-config-panel
      v-if="formKey"
      :key="panelKey"
      :form-key="formKey"
      :form-name="formName"
      @saved="onSaved"
  /></el-dialog>
</template>
<script>
import DemandColumnConfigPanel from './DemandColumnConfigPanel'
export default {
  name: 'DemandColumnConfig',
  components: { DemandColumnConfigPanel },
  data() {
    return {
      visible: false,
      formKey: '',
      formName: '',
      mobile: window.innerWidth < 768,
      panelKey: 0
    }
  },
  mounted() {
    window.addEventListener('resize', this.resize)
  },
  beforeDestroy() {
    window.removeEventListener('resize', this.resize)
  },
  methods: {
    resize() {
      this.mobile = window.innerWidth < 768
    },
    open(formKey, formName) {
      if (!formKey) return
      this.formKey = formKey
      this.formName = formName || ''
      this.panelKey += 1
      this.visible = true
    },
    onSaved(formKey) {
      this.visible = false
      this.$emit('saved', formKey)
    }
  }
}
</script>
