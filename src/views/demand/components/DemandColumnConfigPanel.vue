<template>
  <div
    class="column-config-body"
    :class="{ 'is-loading': loadStatus === 'loading' }"
    v-loading="loadStatus === 'loading'"
  >
    <h3>{{ formName || '当前收集单' }}</h3>
    <template v-if="loadStatus === 'error'">
      <el-alert
        class="column-config-load-error"
        type="error"
        :closable="false"
        show-icon
        title="显示列配置加载失败"
        description="请检查网络或权限后重试；加载成功前不能保存，以免覆盖已有配置。"
      ></el-alert>
      <div class="column-config-actions">
        <el-button type="primary" size="small" @click="load">重新加载</el-button>
      </div>
    </template>
    <template v-else-if="loadStatus === 'ready'">
    <p class="demand-muted">
      点击左侧字段加入右侧已选列；拖动已选列调整顺序；「需求」固定为首列。点击「改名」可调整表头显示名称，最多
      20 个字，清空恢复默认；改名后会同时显示原名称。
    </p>
    <div class="column-config-panel">
      <div class="column-config-pool">
        <h4>可选字段</h4>
        <div
          v-for="item in availableColumns"
          :key="item.key"
          class="column-config-item"
          :data-key="item.key"
        >
          <span class="column-config-label" :title="item.label">{{ item.label }}</span>
          <el-tag size="mini" type="info">{{ item.type === 'SYSTEM' ? '系统' : '表单' }}</el-tag>
          <el-button type="text" size="mini" @click="addColumn(item)">加入 →</el-button>
        </div>
        <el-empty v-if="!availableColumns.length" description="字段已全部加入" :image-size="40" />
      </div>
      <div class="column-config-selected">
        <h4>已选列</h4>
        <div
          class="column-config-item is-selected is-fixed"
          :data-key="titleColumn.key"
        >
          <i class="el-icon-lock column-config-lock" title="固定首列" />
          <div class="column-config-names">
            <template v-if="editingKey === titleColumn.key">
              <el-input
                v-model="draftLabel"
                class="column-config-name"
                size="mini"
                maxlength="20"
                :aria-label="'显示名称-' + titleColumn.key"
                @keydown.enter.native="handleEnter"
                @keydown.esc.native.stop.prevent="cancelEdit"
                @compositionstart.native="startComposition"
                @compositionend.native="endComposition"
                @keyup.native="clearCompositionGuard"
                @blur="commitEdit"
              />
            </template>
            <span v-else class="column-config-label" :title="titleColumn.label">{{
              titleColumn.label
            }}</span>
            <span
              v-if="showOrigin(titleColumn)"
              class="column-config-origin"
              :title="'原名：' + originLabel(titleColumn)"
              >原名：{{ originLabel(titleColumn) }}</span
            >
          </div>
          <el-button
            v-if="editingKey !== titleColumn.key"
            type="text"
            size="mini"
            @click="beginEdit(titleColumn)"
            >改名</el-button
          >
        </div>
        <draggable v-model="selectedColumns" @end="dragColumns = true">
          <div
            v-for="item in selectedColumns"
            :key="item.key"
            class="column-config-item is-selected"
            :data-key="item.key"
          >
            <i class="el-icon-rank" />
            <div class="column-config-names">
              <template v-if="editingKey === item.key">
                <el-input
                  v-model="draftLabel"
                  class="column-config-name"
                  size="mini"
                  maxlength="20"
                  :aria-label="'显示名称-' + item.key"
                  @keydown.enter.native="handleEnter"
                  @keydown.esc.native.stop.prevent="cancelEdit"
                  @compositionstart.native="startComposition"
                  @compositionend.native="endComposition"
                  @keyup.native="clearCompositionGuard"
                  @blur="commitEdit"
                />
              </template>
              <span v-else class="column-config-label" :title="item.label">{{ item.label }}</span>
              <span
                v-if="showOrigin(item)"
                class="column-config-origin"
                :title="'原名：' + originLabel(item)"
                >原名：{{ originLabel(item) }}</span
              >
            </div>
            <template v-if="editingKey !== item.key">
              <el-button type="text" size="mini" @click="beginEdit(item)">改名</el-button>
              <el-button type="text" size="mini" @click="removeColumn(item)">← 移除</el-button>
            </template>
          </div>
        </draggable>
        <el-empty v-if="!selectedColumns.length" description="请从左侧加入字段" :image-size="40" />
      </div>
    </div>
    <div class="column-config-actions">
      <el-button @click="resetColumns">恢复默认</el-button>
      <el-button type="primary" :loading="saving" @click="save">保存</el-button>
    </div>
    </template>
    <p v-else class="demand-muted column-config-loading">正在加载显示列配置…</p>
  </div>
</template>
<script>
import * as api from '@/api/demand'
import draggable from 'vuedraggable'
const TITLE_DEFAULT = '需求'
const COMPOSITION_END_ENTER_GUARD_MS = 80
const DEFAULT_COLUMNS = [
  { key: 'title', label: '需求', type: 'SYSTEM', sort: 0 },
  { key: 'submitterName', label: '填报者', type: 'SYSTEM', sort: 1 },
  { key: 'handlerName', label: '经办人', type: 'SYSTEM', sort: 2 },
  { key: 'decision', label: '采纳结果', type: 'SYSTEM', sort: 3 },
  { key: 'progress', label: '实施进度', type: 'SYSTEM', sort: 4 },
  { key: 'createTime', label: '提报时间', type: 'SYSTEM', sort: 5 },
  { key: 'replyTime', label: '回复时间', type: 'SYSTEM', sort: 6 }
]
const SYSTEM_COLUMN_OPTIONS = [
  { key: 'submitterName', label: '填报者', type: 'SYSTEM' },
  { key: 'department', label: '填报人部门', type: 'SYSTEM' },
  { key: 'handlerName', label: '经办人', type: 'SYSTEM' },
  { key: 'decision', label: '采纳结果', type: 'SYSTEM' },
  { key: 'progress', label: '实施进度', type: 'SYSTEM' },
  { key: 'createTime', label: '提报时间', type: 'SYSTEM' },
  { key: 'replyTime', label: '回复时间', type: 'SYSTEM' },
  { key: 'dueAt', label: '处理时限', type: 'SYSTEM' },
  { key: 'requestNo', label: '需求编号', type: 'SYSTEM' }
]
const SYSTEM_LABELS = DEFAULT_COLUMNS.concat(SYSTEM_COLUMN_OPTIONS).reduce((map, item) => {
  map[item.key] = item.label
  return map
}, {})
const defaultTitleColumn = () => ({
  key: 'title',
  label: TITLE_DEFAULT,
  defaultLabel: TITLE_DEFAULT,
  type: 'SYSTEM'
})
const defaultSelected = () =>
  DEFAULT_COLUMNS.filter((item) => item.key !== 'title').map((item) => ({
    ...item,
    defaultLabel: item.label
  }))
export default {
  name: 'DemandColumnConfigPanel',
  components: { draggable },
  props: {
    formKey: { type: String, default: '' },
    formName: { type: String, default: '' }
  },
  data() {
    return {
      options: SYSTEM_COLUMN_OPTIONS.map((item) => ({ ...item, defaultLabel: item.label })),
      titleColumn: defaultTitleColumn(),
      selectedColumns: [],
      editingKey: '',
      draftLabel: '',
      composing: false,
      compositionEndedAt: 0,
      loadStatus: 'idle',
      saving: false,
      dragColumns: false
    }
  },
  computed: {
    availableColumns() {
      const selected = new Set(this.selectedColumns.map((item) => item.key))
      return this.options.filter((item) => !selected.has(item.key))
    }
  },
  watch: {
    formKey: {
      immediate: true,
      handler() {
        if (this.formKey) this.load()
      }
    }
  },
  methods: {
    async load() {
      if (!this.formKey) return
      this.loadStatus = 'loading'
      this.editingKey = ''
      this.draftLabel = ''
      this.composing = false
      this.compositionEndedAt = 0
      try {
        const res = await api.columnConfig(this.formKey)
        const data = (res && res.data) || {}
        const fields = data.fieldOptions || []
        this.options = SYSTEM_COLUMN_OPTIONS.map((item) => ({
          ...item,
          defaultLabel: item.label
        })).concat(
          fields.map((item) => ({
            key: item.value,
            label: item.label,
            defaultLabel: item.label,
            type: 'FIELD'
          }))
        )
        const defaults = {}
        this.options.forEach((item) => {
          defaults[item.key] = item.defaultLabel
        })
        defaults.title = TITLE_DEFAULT
        const rawColumns = data.columnConfig || []
        const configured = rawColumns.map((col) => {
          const fallback =
            defaults[col.key] || SYSTEM_LABELS[col.key] || col.defaultLabel || col.label || col.key
          const defaultLabel = col.defaultLabel || fallback
          return { ...col, defaultLabel, label: col.label || defaultLabel }
        })
        const title = configured.find((col) => col.key === 'title')
        this.titleColumn = title
          ? { ...title, defaultLabel: title.defaultLabel || TITLE_DEFAULT }
          : defaultTitleColumn()
        const columns = configured.filter((col) => col.key !== 'title')
        this.selectedColumns = rawColumns.length
          ? columns.map((item) => ({ ...item }))
          : defaultSelected()
        this.loadStatus = 'ready'
      } catch (e) {
        this.options = SYSTEM_COLUMN_OPTIONS.map((item) => ({ ...item, defaultLabel: item.label }))
        this.titleColumn = defaultTitleColumn()
        this.selectedColumns = []
        this.loadStatus = 'error'
      }
    },
    cleanLabel(value) {
      return String(value || '')
        .replace(/\s+/g, ' ')
        .trim()
    },
    originLabel(item) {
      if (!item) return ''
      return this.cleanLabel(
        item.defaultLabel || (item.key === 'title' ? TITLE_DEFAULT : SYSTEM_LABELS[item.key]) || ''
      )
    },
    showOrigin(item) {
      const origin = this.originLabel(item)
      if (!origin) return false
      const label =
        this.editingKey === item.key ? this.cleanLabel(this.draftLabel) : this.cleanLabel(item.label)
      return !!label && label !== origin
    },
    addColumn(item) {
      if (!this.selectedColumns.some((col) => col.key === item.key))
        this.selectedColumns.push({
          ...item,
          label: item.defaultLabel || item.label,
          defaultLabel: item.defaultLabel || item.label
        })
    },
    removeColumn(item) {
      if (this.editingKey === item.key) {
        this.editingKey = ''
        this.draftLabel = ''
      }
      this.selectedColumns = this.selectedColumns.filter((col) => col.key !== item.key)
    },
    resetColumns() {
      this.editingKey = ''
      this.draftLabel = ''
      this.titleColumn = defaultTitleColumn()
      this.selectedColumns = defaultSelected()
    },
    beginEdit(item) {
      this.editingKey = item.key
      this.draftLabel = item.label || item.defaultLabel || ''
      this.composing = false
      this.compositionEndedAt = 0
      this.$nextTick(() => {
        const rows = this.$el.querySelectorAll('.column-config-item')
        for (let i = 0; i < rows.length; i += 1) {
          if (rows[i].getAttribute('data-key') !== item.key) continue
          const input = rows[i].querySelector('input')
          if (input) {
            input.focus()
            if (input.select) input.select()
          }
          break
        }
      })
    },
    startComposition() {
      this.composing = true
      this.compositionEndedAt = 0
    },
    endComposition() {
      this.composing = false
      this.compositionEndedAt = Date.now()
    },
    clearCompositionGuard() {
      if (!this.composing) this.compositionEndedAt = 0
    },
    handleEnter(event) {
      if (this.composing || (event && (event.isComposing || event.keyCode === 229))) return
      if (this.compositionEndedAt) {
        const elapsed = Date.now() - this.compositionEndedAt
        this.compositionEndedAt = 0
        if (elapsed >= 0 && elapsed < COMPOSITION_END_ENTER_GUARD_MS) return
      }
      this.commitEdit()
    },
    commitEdit() {
      if (!this.editingKey) return
      const key = this.editingKey
      const item =
        key === this.titleColumn.key
          ? this.titleColumn
          : this.selectedColumns.find((col) => col.key === key)
      const cleaned = this.cleanLabel(this.draftLabel)
      if (item) {
        const fallback = item.defaultLabel || SYSTEM_LABELS[item.key] || TITLE_DEFAULT
        item.defaultLabel = fallback
        item.label = cleaned || fallback
      }
      this.editingKey = ''
      this.draftLabel = ''
      this.composing = false
      this.compositionEndedAt = 0
    },
    cancelEdit() {
      this.editingKey = ''
      this.draftLabel = ''
      this.composing = false
      this.compositionEndedAt = 0
    },
    async save() {
      if (this.loadStatus !== 'ready') {
        return this.$message.warning('显示列配置尚未加载成功，请稍后重试')
      }
      this.commitEdit()
      const columns = ['title'].concat(this.selectedColumns.map((item) => item.key))
      const labels = {}
      const collectLabel = (item) => {
        const label = this.cleanLabel(item.label)
        const defaultLabel = this.cleanLabel(item.defaultLabel || SYSTEM_LABELS[item.key] || '')
        if (label && label !== defaultLabel) labels[item.key] = label
      }
      collectLabel(this.titleColumn)
      this.selectedColumns.forEach(collectLabel)
      this.saving = true
      try {
        await api.saveColumnConfig(this.formKey, columns, labels)
        this.$message.success('显示列配置已保存')
        this.$emit('saved', this.formKey)
      } finally {
        this.saving = false
      }
    }
  }
}
</script>
<style scoped>
.column-config-body h3 {
  margin: 0 0 6px;
}
.column-config-body.is-loading {
  min-height: 180px;
}
.column-config-loading {
  margin: 16px 0;
}
.column-config-load-error {
  margin-top: 12px;
}
.column-config-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 16px;
  margin-top: 12px;
}
.column-config-pool,
.column-config-selected {
  min-width: 0;
}
.column-config-pool .column-config-label {
  flex: 1 1 auto;
}
.column-config-panel h4 {
  margin: 0 0 10px;
  font-size: 14px;
}
.column-config-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  margin-bottom: 8px;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  background: #fff;
}
.column-config-item.is-selected {
  cursor: move;
}
.column-config-item.is-fixed {
  cursor: default;
}
.column-config-item .el-button {
  padding: 0;
  flex: none;
}
.column-config-lock {
  flex: none;
  color: #909399;
}
.column-config-name {
  flex: 1 1 auto;
  min-width: 0;
}
.column-config-name ::v-deep .el-input__inner {
  height: 28px;
  line-height: 28px;
  padding: 0 8px;
}
.column-config-names {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.column-config-label {
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.column-config-origin {
  display: block;
  min-width: 0;
  font-size: 12px;
  line-height: 1.35;
  color: #909399;
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: break-word;
}
.column-config-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}
@media (max-width: 767px) {
  .column-config-panel {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
