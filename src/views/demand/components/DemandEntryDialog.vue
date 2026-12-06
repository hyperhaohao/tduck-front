<template>
  <el-dialog
    :visible.sync="visible"
    title="录入需求"
    width="860px"
    top="4vh"
    append-to-body
    :close-on-click-modal="false"
    custom-class="demand-entry-dialog"
    @closed="onClosed"
  >
    <div v-loading="loading" class="entry-dialog-body">
      <div class="entry-tip">
        管理员录入直接生成需求，跳过部门主管审批；保存后可在需求详情中回复、分派、采纳和公示。
      </div>
      <el-form label-width="84px" size="small" class="entry-meta">
        <el-form-item label="收集单">
          <span class="entry-form-name">{{ schema.formName || formName || formKey }}</span>
        </el-form-item>
        <el-form-item label="填报人">
          <el-select
            v-model="submitterId"
            filterable
            remote
            clearable
            :remote-method="searchUsers"
            :loading="searching"
            placeholder="默认为本人"
            style="width: 100%"
            @visible-change="(shown) => shown && searchUsers('')"
          >
            <el-option
              v-for="user in userOptions"
              :key="user.id"
              :label="user.name"
              :value="user.id"
            />
          </el-select>
          <div class="entry-note">
            不选择时默认为本人（{{ selfUser.name || '当前用户' }}）；通知与“我的需求”按填报人身份生效，需求中同时记录录入人。
          </div>
        </el-form-item>
        <el-form-item label="需求标题">
          <el-input
            v-model="title"
            maxlength="200"
            show-word-limit
            placeholder="不填则自动取表单中的标题或首项内容"
          />
        </el-form-item>
      </el-form>
      <el-divider content-position="left">表单内容</el-divider>
      <DemandEntryForm
        :key="formVersion"
        ref="form"
        :fields="schema.fields || []"
        :value="values"
        :form-key="formKey"
      />
      <div v-if="unsupportedCount" class="entry-unsupported-tip">
        有 {{ unsupportedCount }} 个题目暂不支持录入（级联、省市、签名等复杂题型），请提交后到填报页补充。
      </div>
    </div>
    <span slot="footer" class="entry-footer">
      <el-button size="small" @click="visible = false">取消</el-button>
      <el-button size="small" :loading="saving" :disabled="!canSave" @click="save(false)">
        保存并继续录入
      </el-button>
      <el-button type="primary" size="small" :loading="saving" :disabled="!canSave" @click="save(true)">
        保存并查看
      </el-button>
    </span>
  </el-dialog>
</template>

<script>
import * as api from '@/api/demand'
import DemandEntryForm from './DemandEntryForm.vue'

export default {
  name: 'DemandEntryDialog',
  components: { DemandEntryForm },
  data() {
    return {
      visible: false,
      loading: false,
      saving: false,
      searching: false,
      formKey: '',
      formName: '',
      schema: { fields: [] },
      submitterId: '',
      userOptions: [],
      title: '',
      values: {},
      formVersion: 0
    }
  },
  computed: {
    selfUser() {
      try {
        return JSON.parse(this.$store.getters['user/userInfo'] || '{}')
      } catch (e) {
        return {}
      }
    },
    canSave() {
      return (this.schema.fields || []).some((field) => field.supported)
    },
    unsupportedCount() {
      return (this.schema.fields || []).filter((field) => !field.supported).length
    }
  },
  methods: {
    async open(formKey, formName) {
      this.formKey = formKey
      this.formName = formName || ''
      this.visible = true
      this.loading = true
      this.schema = { formKey, formName: formName || '', fields: [] }
      this.title = ''
      this.values = {}
      this.userOptions = []
      this.submitterId = this.selfUser.id || ''
      if (this.selfUser.id) this.userOptions = [{ id: this.selfUser.id, name: this.selfUser.name }]
      this.formVersion += 1
      try {
        const response = await api.entrySchema(formKey)
        this.schema = response.data || { fields: [] }
        if (!this.formName) this.formName = this.schema.formName || ''
        this.values = {}
        this.formVersion += 1
      } catch (e) {
        this.$message.error('录入表单加载失败，请稍后重试')
      } finally {
        this.loading = false
      }
    },
    async searchUsers(keyword) {
      if (!this.formKey) return
      this.searching = true
      try {
        const response = await api.entryUsers(this.formKey, keyword || '')
        const users = response.data || []
        const merged = []
        const seen = {}
        const all = this.selfUser.id
          ? [{ id: this.selfUser.id, name: this.selfUser.name }].concat(users)
          : users
        for (const user of all) {
          if (user == null || user.id == null || seen[user.id]) continue
          seen[user.id] = true
          merged.push(user)
        }
        this.userOptions = merged
      } catch (e) {
        // 错误提示由请求拦截器统一处理。
      } finally {
        this.searching = false
      }
    },
    async save(view) {
      const form = this.$refs.form
      if (!form || !this.canSave) return
      if (form.hasUploading && form.hasUploading()) {
        this.$message.warning('附件正在上传，请稍候再保存')
        return
      }
      this.saving = true
      try {
        const response = await api.createEntry(this.formKey, {
          submitterId: this.submitterId || null,
          title: this.title.trim() || null,
          values: form.getValues()
        })
        const data = response.data || {}
        this.$message.success(
          '录入成功' + (data.requestNo ? '：' + data.requestNo : '')
        )
        if (view) {
          this.visible = false
          if (data.id) this.$emit('view', data.id)
        } else {
          this.$emit('created', data)
          this.title = ''
          this.values = {}
          this.formVersion += 1
        }
      } catch (e) {
        // 错误提示由请求拦截器统一处理，失败时保留已填内容。
      } finally {
        this.saving = false
      }
    },
    onClosed() {
      this.schema = { fields: [] }
      this.values = {}
      this.title = ''
      this.userOptions = []
      this.submitterId = ''
      this.formKey = ''
      this.formName = ''
    }
  }
}
</script>

<style scoped>
.entry-dialog-body {
  max-height: 64vh;
  overflow-y: auto;
  padding-right: 4px;
}
.entry-tip {
  background: #f0f7ff;
  border: 1px solid #d6e8ff;
  border-radius: 4px;
  color: #3a6ea5;
  font-size: 12px;
  line-height: 20px;
  padding: 8px 12px;
  margin-bottom: 14px;
}
.entry-meta {
  margin-bottom: 4px;
}
.entry-form-name {
  color: #303133;
  font-weight: 600;
}
.entry-note {
  color: #909399;
  font-size: 12px;
  line-height: 18px;
  margin-top: 4px;
}
.entry-unsupported-tip {
  color: #b88230;
  background: #fdf6ec;
  border-radius: 4px;
  font-size: 12px;
  line-height: 20px;
  padding: 6px 10px;
  margin-top: 4px;
}
.entry-footer {
  display: flex;
  justify-content: flex-end;
}
</style>
