<template>
  <div class="demand-entry-form">
    <el-form label-position="top" size="small" @submit.native.prevent>
      <el-form-item
        v-for="field in fields"
        :key="field.key"
        :label="field.label"
        :required="field.required && field.supported"
      >
        <template v-if="field.supported">
          <el-input
            v-if="field.type === 'INPUT' || field.type === 'PHONE_VERIFICATION'"
            v-model="model[field.key]"
            :disabled="disabled"
            :placeholder="field.placeholder || '请输入'"
            maxlength="5000"
            show-word-limit
          />
          <el-input
            v-else-if="field.type === 'TEXTAREA'"
            v-model="model[field.key]"
            type="textarea"
            :rows="3"
            :disabled="disabled"
            :placeholder="field.placeholder || '请输入'"
            maxlength="5000"
            show-word-limit
          />
          <el-input-number
            v-else-if="field.type === 'NUMBER'"
            v-model="model[field.key]"
            :disabled="disabled"
            :controls-position="'right'"
            style="width: 100%"
          />
          <el-date-picker
            v-else-if="field.type === 'DATE'"
            v-model="model[field.key]"
            type="date"
            value-format="yyyy-MM-dd"
            :disabled="disabled"
            placeholder="选择日期"
            style="width: 100%"
          />
          <el-rate v-else-if="field.type === 'RATE'" v-model="model[field.key]" :disabled="disabled" />
          <el-slider
            v-else-if="field.type === 'SLIDER'"
            v-model="model[field.key]"
            :disabled="disabled"
            show-input
          />
          <el-upload
            v-else-if="isUpload(field)"
            :action="uploadAction"
            :headers="uploadHeaders"
            :data="uploadData(field)"
            :file-list="filesOf(field)"
            :limit="limitOf(field)"
            :accept="acceptOf(field)"
            :disabled="disabled"
            :on-success="(response, file) => handleUploadSuccess(field, response, file)"
            :on-remove="(file) => handleUploadRemove(field, file)"
            :on-error="(error, file) => handleUploadError(field, error, file)"
            :before-upload="(file) => beforeUpload(field, file)"
          >
            <el-button size="small" icon="el-icon-upload" :disabled="disabled">
              {{ field.buttonText || '点击上传' }}
            </el-button>
            <div slot="tip" class="el-upload__tip">
              最多 {{ limitOf(field) }} 个，单个不超过 {{ field.fileSize || 10 }}{{ field.sizeUnit || 'MB' }}
            </div>
          </el-upload>
          <el-checkbox-group
            v-else-if="isCheckbox(field)"
            v-model="model[field.key]"
            :disabled="disabled"
            class="entry-checkbox-group"
          >
            <el-checkbox
              v-for="option in field.options || []"
              :key="option.value"
              :label="option.value"
            >
              {{ option.label }}
            </el-checkbox>
          </el-checkbox-group>
          <el-select
            v-else-if="isChoice(field)"
            v-model="model[field.key]"
            :multiple="isMultiple(field)"
            :disabled="disabled"
            filterable
            clearable
            placeholder="请选择"
            style="width: 100%"
          >
            <el-option
              v-for="option in field.options || []"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </el-select>
          <el-input
            v-else
            v-model="model[field.key]"
            :disabled="disabled"
            :placeholder="field.placeholder || '请输入'"
            maxlength="5000"
          />
        </template>
        <div v-else class="entry-unsupported">
          该题（{{ typeLabel(field) }}）暂不支持录入{{ field.required ? '，保存时跳过必填校验' : '' }}
        </div>
      </el-form-item>
    </el-form>
    <el-empty v-if="!fields.length" description="该收集单暂无可录入题目" :image-size="60" />
  </div>
</template>

<script>
const TYPES = {
  INPUT: '单行文本',
  TEXTAREA: '多行文本',
  NUMBER: '数字',
  DATE: '日期',
  RADIO: '单选',
  SELECT: '下拉',
  CHECKBOX: '多选',
  IMAGE_SELECT: '图片选择',
  RATE: '评分',
  SLIDER: '滑块',
  PHONE_VERIFICATION: '手机号',
  UPLOAD: '附件',
  IMAGE_UPLOAD: '图片上传',
  CASCADER: '级联选择',
  PROVINCE_CITY: '省市联动',
  SIGN_PAD: '手写签名',
  SUB_FORM: '子表单',
  INPUT_MAP: '地理位置',
  DATE_RANGE: '日期范围'
}

export default {
  name: 'DemandEntryForm',
  props: {
    fields: { type: Array, default: () => [] },
    value: { type: Object, default: () => ({}) },
    formKey: { type: String, default: '' },
    disabled: { type: Boolean, default: false }
  },
  data() {
    return { model: {}, uploading: {} }
  },
  computed: {
    uploadAction() {
      return (process.env.VUE_APP_API_ROOT || '') + '/form/file/upload/' + this.formKey
    },
    uploadHeaders() {
      if (typeof window !== 'undefined' && typeof window.tduckUploadHeaders === 'function') {
        return window.tduckUploadHeaders()
      }
      return {}
    }
  },
  watch: {
    value: {
      immediate: true,
      deep: true,
      handler(value) {
        const next = {}
        for (const key of Object.keys(value || {})) {
          const item = value[key]
          next[key] = Array.isArray(item) ? item.slice() : item
        }
        // 多选必须绑定数组；批量导入的行值可能是“设备,安全”字符串，先映射成选项值。
        for (const field of this.fields || []) {
          if (field.type === 'CHECKBOX' || (field.type === 'IMAGE_SELECT' && field.multiple)) {
            next[field.key] = this.checkboxModel(field, next[field.key])
          }
        }
        this.model = next
      }
    }
  },
  methods: {
    getValues() {
      const values = {}
      for (const field of this.fields || []) {
        if (!field.supported) continue
        const value = this.model[field.key]
        if (value === '' || value === null || value === undefined) continue
        if (Array.isArray(value) && !value.length) continue
        values[field.key] = value
      }
      return values
    },
    /** 有文件仍在上传时禁止保存，避免丢附件。 */
    hasUploading() {
      return Object.keys(this.uploading).some((key) => (this.uploading[key] || 0) > 0)
    },
    isChoice(field) {
      return ['RADIO', 'SELECT', 'CHECKBOX', 'IMAGE_SELECT'].includes(field.type)
    },
    isCheckbox(field) {
      return field.type === 'CHECKBOX'
    },
    /** 把数组、字符串或空值统一成选项值数组；批量导入行值形如“设备,安全”。 */
    checkboxModel(field, raw) {
      const options = field.options || []
      const tokenValue = (token) => {
        const text = String(token == null ? '' : token).trim()
        if (!text) return null
        const option = options.find(
          (item) => String(item.value) === text || String(item.label) === text
        )
        return option ? option.value : text
      }
      let tokens
      if (Array.isArray(raw)) {
        tokens = raw
      } else if (raw === null || raw === undefined || raw === '') {
        tokens = []
      } else if (typeof raw === 'string' && options.some((item) => String(item.label) === raw.trim())) {
        tokens = [raw]
      } else if (typeof raw === 'string') {
        tokens = raw.split(/[,，、;；\n]/)
      } else {
        tokens = [raw]
      }
      const values = []
      for (const token of tokens) {
        const value = tokenValue(token)
        if (value !== null && !values.some((item) => String(item) === String(value))) values.push(value)
      }
      return values
    },
    isUpload(field) {
      return field.type === 'UPLOAD' || field.type === 'IMAGE_UPLOAD'
    },
    isMultiple(field) {
      return field.multiple === true || field.type === 'CHECKBOX'
    },
    typeLabel(field) {
      return TYPES[field.type] || field.type || '未知题型'
    },
    limitOf(field) {
      return field.limit && field.limit > 0 ? field.limit : 2
    },
    acceptOf(field) {
      if (field.accept) return field.accept
      return field.type === 'IMAGE_UPLOAD' ? 'image/*' : ''
    },
    uploadData(field) {
      return field.type === 'IMAGE_UPLOAD' ? { fileType: 'IMAGE' } : {}
    },
    filesOf(field) {
      return (this.model[field.key] || []).map((item, index) => ({
        name: item.name,
        url: item.url,
        uid: item.uid || field.key + '-' + index,
        status: 'success'
      }))
    },
    beforeUpload(field, file) {
      const unitMap = { KB: 1024, MB: 1024 * 1024, GB: 1024 * 1024 * 1024 }
      const unit = unitMap[field.sizeUnit || 'MB'] || 1024 * 1024
      const max = (field.fileSize || 10) * unit
      if (file.size > max) {
        this.$message.error(`单个文件不能超过 ${field.fileSize || 10}${field.sizeUnit || 'MB'}`)
        return false
      }
      const accept = this.acceptOf(field)
      if (accept && !this.acceptMatches(accept, file)) {
        this.$message.error(`请选择 ${accept} 类型的文件`)
        return false
      }
      this.$set(this.uploading, field.key, (this.uploading[field.key] || 0) + 1)
      return true
    },
    acceptMatches(accept, file) {
      const name = (file.name || '').toLowerCase()
      const type = file.type || ''
      return accept.split(',').some((raw) => {
        const pattern = raw.trim().toLowerCase()
        if (!pattern) return false
        if (pattern.endsWith('/*')) return type.startsWith(pattern.slice(0, -1))
        return name.endsWith(pattern) || type === pattern
      })
    },
    handleUploadSuccess(field, response, file) {
      this.finishUpload(field)
      const url = response && response.code === 200 ? response.data : null
      if (!url) {
        this.$message.error((response && response.msg) || '附件上传失败，请重试')
        return
      }
      const list = (this.model[field.key] || []).slice()
      list.push({ name: file.name, url, uid: file.uid })
      this.$set(this.model, field.key, list)
    },
    handleUploadRemove(field, file) {
      const url = (file.response && file.response.data) || file.url
      const list = (this.model[field.key] || []).slice()
      const index = list.findIndex(
        (item) => (file.uid && item.uid === file.uid) || (url && item.url === url)
      )
      if (index >= 0) list.splice(index, 1)
      this.$set(this.model, field.key, list)
    },
    handleUploadError(field, error) {
      this.finishUpload(field)
      this.$message.error((error && (error.msg || error.message)) || '附件上传失败，请重试')
    },
    finishUpload(field) {
      const left = (this.uploading[field.key] || 1) - 1
      this.$set(this.uploading, field.key, left > 0 ? left : 0)
    }
  }
}
</script>

<style scoped>
.demand-entry-form {
  width: 100%;
}
.demand-entry-form .el-form-item {
  margin-bottom: 14px;
}
.entry-unsupported {
  color: #909399;
  font-size: 12px;
  line-height: 20px;
  background: #f5f7fa;
  border-radius: 4px;
  padding: 6px 10px;
}
.entry-checkbox-group {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
}
.entry-checkbox-group .el-checkbox {
  margin-right: 0;
}
</style>
