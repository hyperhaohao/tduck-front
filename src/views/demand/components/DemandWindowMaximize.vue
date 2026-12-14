<template>
  <button
    type="button"
    class="demand-window-maximize"
    :class="{ 'is-active': maximized }"
    :aria-label="maximized ? '还原窗口' : '最大化窗口'"
    :title="maximized ? '还原窗口' : '最大化窗口'"
    @click.stop="$emit('toggle')"
  >
    <i :class="maximized ? 'el-icon-c-scale-to-original' : 'el-icon-full-screen'" aria-hidden="true"></i>
  </button>
</template>

<script>
export default {
  name: 'DemandWindowMaximize',
  props: {
    maximized: {
      type: Boolean,
      default: false
    }
  }
}
</script>

<style scoped>
.demand-window-maximize {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #909399;
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
}
.demand-window-maximize:hover,
.demand-window-maximize:focus-visible {
  background: #f2f4f8;
  color: #303133;
  outline: none;
}
.demand-window-maximize.is-active {
  color: #3370ff;
}
</style>
