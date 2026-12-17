<template>
  <span v-if="clean.length" class="demand-managers-shell">
    <el-popover
      ref="popover"
      placement="top"
      trigger="click"
      :width="240"
      popper-class="demand-managers-popover"
    >
      <span
        slot="reference"
        class="demand-managers"
        :title="fullTitle"
        :aria-label="fullTitle"
        tabindex="0"
        @click.stop
        @keydown.enter.prevent="togglePopover"
      >
        <i class="el-icon-user" aria-hidden="true" />
        <span v-if="showLabel" class="demand-managers-label">单据管理员：</span>
        <span class="demand-managers-text">{{ summary }}</span>
      </span>
      <div class="demand-managers-popover-inner">
        <div class="demand-managers-popover-title">
          <i class="el-icon-user" aria-hidden="true" />单据管理员
        </div>
        <div class="demand-managers-popover-names">{{ clean.join('、') }}</div>
      </div>
    </el-popover>
  </span>
</template>

<script>
export default {
  name: 'DemandManagers',
  props: {
    names: {
      type: Array,
      default: () => []
    },
    showLabel: {
      type: Boolean,
      default: false
    }
  },
  computed: {
    clean() {
      const result = []
      ;(this.names || []).forEach((name) => {
        const value = String(name == null ? '' : name).trim()
        if (value && !result.includes(value)) result.push(value)
      })
      return result
    },
    summary() {
      if (this.clean.length <= 2) return this.clean.join('、')
      return `${this.clean.slice(0, 2).join('、')} 等${this.clean.length}人`
    },
    fullTitle() {
      return `单据管理员：${this.clean.join('、')}`
    }
  },
  methods: {
    togglePopover() {
      const popover = this.$refs.popover
      if (!popover) return
      if (popover.showPopper) popover.doClose()
      else popover.doShow()
    }
  }
}
</script>

<style scoped>
.demand-managers-shell {
  display: inline-flex;
  min-width: 0;
  max-width: 170px;
  vertical-align: middle;
}
.demand-managers {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  color: #8f959e;
  font-size: 12px;
  line-height: 1.5;
  white-space: nowrap;
  cursor: pointer;
  outline: none;
}
.demand-managers:hover,
.demand-managers:focus {
  color: #3370ff;
}
.demand-managers > i {
  flex: none;
  font-size: 12px;
}
.demand-managers-label {
  flex: none;
}
.demand-managers-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

<style>
.demand-managers-popover {
  min-width: 180px;
  max-width: 280px;
  line-height: 1.6;
}
.demand-managers-popover .demand-managers-popover-title {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 4px;
  color: #303133;
  font-size: 13px;
  font-weight: 500;
}
.demand-managers-popover .demand-managers-popover-names {
  color: #606266;
  font-size: 13px;
  overflow-wrap: anywhere;
}
</style>
