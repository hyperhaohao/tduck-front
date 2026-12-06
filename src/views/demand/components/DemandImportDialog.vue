<template>
  <el-dialog
    :visible.sync="visible"
    title="批量录入需求"
    width="min(960px, 96vw)"
    top="3vh"
    append-to-body
    :close-on-click-modal="false"
    :before-close="beforeClose"
    custom-class="demand-import-dialog"
    @closed="onClosed"
  >
    <div v-loading="loading" class="import-body">
      <div class="import-head">
        <span class="import-form-name">{{ formName || formKey }}</span>
        <span class="import-form-tip">批量录入直接生成需求，跳过部门主管审批</span>
      </div>
      <el-steps :active="step" simple finish-status="success" class="import-steps">
        <el-step title="选择数据" />
        <el-step title="核对预览" />
        <el-step title="导入完成" />
      </el-steps>

      <!-- 第一步：选择数据来源 -->
      <div v-if="step === 0" class="import-source">
        <div class="source-actions">
          <el-button size="small" icon="el-icon-download" :loading="downloading" @click="downloadTemplate">
            下载录入模板
          </el-button>
          <el-upload
            action="#"
            accept=".xlsx"
            :auto-upload="false"
            :show-file-list="false"
            :on-change="onFileChange"
          >
            <el-button size="small" icon="el-icon-upload2" :loading="parsing">上传 Excel</el-button>
          </el-upload>
          <span class="source-hint">仅 .xlsx，最大 2MB，首行为表头</span>
        </div>
        <div class="source-paste">
          <div class="source-label">从加密系统等复制整块表格后，粘贴到下方：</div>
          <el-input
            v-model="pasteText"
            type="textarea"
            :rows="7"
            placeholder="点击此处后按 Ctrl+V 粘贴，支持 Excel 复制的制表符表格或 CSV 文本"
            @paste="onPaste"
          />
          <div class="source-actions">
            <el-button size="small" type="primary" :disabled="!pasteText.trim()" @click="parsePasted">
              解析粘贴内容
            </el-button>
            <el-button size="small" @click="pasteText = ''">清空</el-button>
            <el-checkbox v-model="firstRowHeader" class="source-header-check">首行是表头</el-checkbox>
          </div>
        </div>
        <el-alert type="info" :closable="false" show-icon>
          <template slot="default">
            首列建议为“填报人”（姓名或工号，留空默认为本人），其后每列对应一个题目；表头与题目名称不一致时，可在下一步手动指定列映射。单次最多 200 行。
          </template>
        </el-alert>
      </div>

      <!-- 第二步：列映射与逐项预览 -->
      <div v-else-if="step === 1" class="import-preview">
        <div class="preview-summary">
          <span>共 {{ rows.length }} 行，已选 {{ checkedCount }} 行</span>
          <span v-if="missingCount" class="summary-warn">{{ missingCount }} 行待补充，请点“编辑”补全</span>
          <span v-if="invalidCount" class="summary-invalid">{{ invalidCount }} 行需修正</span>
          <span v-if="duplicateCount" class="summary-warn">{{ duplicateCount }} 行重复</span>
          <span class="summary-source">来源：{{ sourceLabel }}</span>
        </div>
        <el-collapse v-model="mapOpen" class="import-map">
          <el-collapse-item title="列映射（表头未自动匹配时手动指定）" name="map">
            <el-table :data="columns" size="mini" border max-height="180">
              <el-table-column prop="header" label="源列" width="170" show-overflow-tooltip />
              <el-table-column label="对应题目" min-width="220">
                <template slot-scope="{ row }">
                  <el-select
                    v-model="row.target"
                    size="mini"
                    clearable
                    filterable
                    placeholder="忽略此列"
                    style="width: 100%"
                  >
                    <el-option label="填报人" value="__submitter__" />
                    <el-option
                      v-for="field in schema.fields"
                      :key="field.key"
                      :label="field.label + (field.batchSupported ? '' : '（不支持批量导入）')"
                      :value="field.key"
                      :disabled="!field.batchSupported"
                    />
                  </el-select>
                </template>
              </el-table-column>
              <el-table-column prop="sample" label="示例值" min-width="180" show-overflow-tooltip />
            </el-table>
            <div class="map-actions">
              <el-button
                size="mini"
                type="primary"
                :disabled="previewing"
                @click="applyMapping"
              >
                应用映射并重新预览
              </el-button>
            </div>
          </el-collapse-item>
        </el-collapse>

        <el-table
          ref="previewTable"
          v-loading="previewing"
          :data="rows"
          row-key="key"
          size="mini"
          border
          max-height="340"
          class="entry-preview-table"
          :row-class-name="rowClass"
        >
          <el-table-column width="50" align="center">
            <template slot="header">
              <el-checkbox
                :value="allSelected"
                :indeterminate="someSelected"
                :disabled="!selectableRows.length"
                @change="toggleAll"
              />
            </template>
            <template slot-scope="{ row }">
              <el-checkbox
                v-model="row.checked"
                :disabled="!row.valid || row.status === 'done' || row.status === 'running'"
              />
            </template>
          </el-table-column>
          <el-table-column prop="no" label="#" width="46" align="center" />
          <el-table-column label="填报人" width="110" show-overflow-tooltip>
            <template slot-scope="{ row }">{{ displaySubmitter(row) }}</template>
          </el-table-column>
          <el-table-column prop="title" label="需求标题" min-width="180" show-overflow-tooltip />
          <el-table-column label="内容摘要" min-width="220" show-overflow-tooltip>
            <template slot-scope="{ row }">{{ displaySummary(row) }}</template>
          </el-table-column>
          <el-table-column label="状态" width="96" align="center">
            <template slot-scope="{ row }">
              <el-tag :type="statusType(row)" size="mini">{{ statusText(row) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="112" align="center">
            <template slot-scope="{ row }">
              <span class="preview-actions">
                <el-button
                  type="text"
                  size="mini"
                  :disabled="row.status === 'running' || row.status === 'done'"
                  @click="openEdit(row)"
                >
                  编辑
                </el-button>
                <el-button
                  type="text"
                  size="mini"
                  :disabled="row.status === 'running' || row.status === 'done'"
                  @click="removeRow(row)"
                >
                  删除
                </el-button>
              </span>
            </template>
          </el-table-column>
          <el-table-column type="expand" width="28">
            <template slot-scope="{ row }">
              <div class="row-detail">
                <div v-if="row.errors && row.errors.length" class="row-errors">
                  <div v-for="(item, index) in row.errors" :key="'e' + index">错误：{{ item }}</div>
                </div>
                <div v-if="row.warnings && row.warnings.length" class="row-warnings">
                  <div v-for="(item, index) in row.warnings" :key="'w' + index">提示：{{ item }}</div>
                </div>
                <div v-if="row.status === 'failed'" class="row-errors">失败原因：{{ row.message }}</div>
                <div v-for="(item, index) in row.display || []" :key="'d' + index" class="row-field">
                  <span class="row-field-label">{{ item.label }}：</span>{{ item.text }}
                </div>
                <div v-if="!(row.display || []).length" class="row-field-empty">暂无已填写内容</div>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <!-- 第三步：导入结果 -->
      <div v-else class="import-result">
        <el-result
          :icon="failedRows.length ? 'warning' : 'success'"
          :title="'已导入 ' + result.success + ' 条'"
          :sub-title="result.fail ? '失败 ' + result.fail + ' 条，可查看原因后重试' : '全部导入成功'"
        />
        <el-table v-if="failedRows.length" :data="failedRows" size="mini" border max-height="220">
          <el-table-column prop="no" label="#" width="46" align="center" />
          <el-table-column label="填报人" width="110" show-overflow-tooltip>
            <template slot-scope="{ row }">{{ displaySubmitter(row) }}</template>
          </el-table-column>
          <el-table-column prop="title" label="需求标题" min-width="180" show-overflow-tooltip />
          <el-table-column prop="message" label="失败原因" min-width="240" show-overflow-tooltip />
        </el-table>
      </div>
    </div>

    <span slot="footer" class="import-footer">
      <el-button v-if="step === 0" size="small" @click="visible = false">取消</el-button>
      <template v-else-if="step === 1">
        <el-button size="small" :disabled="importing" @click="backToSource">上一步</el-button>
        <el-button
          type="primary"
          size="small"
          :loading="importing"
          :disabled="!checkedCount || previewing"
          @click="confirmImport"
        >
          确认导入{{ checkedCount ? '（' + checkedCount + ' 条）' : '' }}
        </el-button>
      </template>
      <template v-else>
        <el-button v-if="failedRows.length" size="small" @click="retryFailed">重试失败行</el-button>
        <el-button type="primary" size="small" @click="visible = false">关闭</el-button>
      </template>
    </span>

    <el-dialog
      :visible.sync="editVisible"
      title="编辑导入行"
      width="min(720px, 94vw)"
      top="5vh"
      append-to-body
      :close-on-click-modal="false"
      custom-class="demand-import-edit"
    >
      <div class="edit-body">
        <el-form v-if="editRow" label-width="84px" size="small">
          <el-form-item label="填报人">
            <el-input
              v-model="editRow.submitterRaw"
              placeholder="姓名或工号，留空默认为本人"
            />
            <div class="entry-note">保存后会重新校验该行；姓名重名时请填写工号。</div>
          </el-form-item>
        </el-form>
        <DemandEntryForm
          v-if="editRow"
          :key="'edit-' + editRow.key"
          ref="editForm"
          :fields="schema.fields || []"
          :value="editRow.values"
          :form-key="formKey"
        />
      </div>
      <span slot="footer">
        <el-button size="small" @click="editVisible = false">取消</el-button>
        <el-button type="primary" size="small" :loading="savingRow" @click="saveEdit">
          保存并重新校验
        </el-button>
      </span>
    </el-dialog>
  </el-dialog>
</template>

<script>
import * as api from '@/api/demand'
import { resolveXlsxBlob, exportStamp } from '@/utils/demand'
import DemandEntryForm from './DemandEntryForm.vue'

const SUBMITTER_ALIASES = ['填报人', '提交人', '填表人', '录入人', '姓名', '工号', '提交者', '员工姓名']
const CHOICE_TYPES = ['RADIO', 'SELECT', 'CHECKBOX', 'IMAGE_SELECT']
const MAX_ROWS = 200
const MAX_FILE = 2 * 1024 * 1024

function normalizeHeader(value) {
  return String(value == null ? '' : value)
    .replace(/^\uFEFF/, '')
    .replace(/[\s\u3000]/g, '')
    .replace(/[（）()【】[\]：:、,，.。\-—_/\\]/g, '')
    .toLowerCase()
}

function normalizeCell(value) {
  return String(value == null ? '' : value)
    .replace(/\uFEFF/g, '')
    .replace(/\u00A0|\u3000/g, ' ')
    .trim()
}

function parseDelimited(text) {
  const source = String(text == null ? '' : text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const firstLine = source.split('\n')[0] || ''
  const tabs = (firstLine.match(/\t/g) || []).length
  const commas = (firstLine.match(/,/g) || []).length
  const delimiter = tabs > 0 && tabs >= commas ? '\t' : ','
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        cell += ch
      }
      continue
    }
    if (ch === '"' && cell === '') {
      quoted = true
    } else if (ch === delimiter) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }
  row.push(cell)
  rows.push(row)
  return rows
}

function formatDate(date) {
  const pad = (n) => (n < 10 ? '0' + n : '' + n)
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  if (date.getHours() || date.getMinutes() || date.getSeconds()) {
    return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
  return day
}

export default {
  name: 'DemandImportDialog',
  components: { DemandEntryForm },
  data() {
    return {
      visible: false,
      loading: false,
      downloading: false,
      parsing: false,
      previewing: false,
      previewSeq: 0,
      importing: false,
      savingRow: false,
      formKey: '',
      formName: '',
      schema: { fields: [] },
      step: 0,
      pasteText: '',
      firstRowHeader: true,
      sourceLabel: '',
      dataMatrix: [],
      columns: [],
      rows: [],
      rowSeq: 0,
      mapOpen: [],
      editVisible: false,
      editRow: null,
      result: { success: 0, fail: 0 }
    }
  },
  computed: {
    selectableRows() {
      return this.rows.filter(
        (row) => row.valid && row.status !== 'done' && row.status !== 'running'
      )
    },
    allSelected() {
      return this.selectableRows.length > 0 && this.selectableRows.every((row) => row.checked)
    },
    someSelected() {
      return this.selectableRows.some((row) => row.checked) && !this.allSelected
    },
    checkedCount() {
      return this.rows.filter(
        (row) => row.checked && row.valid && row.status !== 'done' && row.status !== 'running'
      ).length
    },
    missingCount() {
      return this.rows.filter(
        (row) => row.status === 'pending' && !row.valid && this.hasMissing(row)
      ).length
    },
    invalidCount() {
      return this.rows.filter(
        (row) => row.status === 'pending' && !row.valid && !this.hasMissing(row)
      ).length
    },
    duplicateCount() {
      return this.rows.filter((row) => row.duplicate).length
    },
    failedRows() {
      return this.rows.filter((row) => row.status === 'failed')
    }
  },
  methods: {
    async open(formKey, formName) {
      this.previewSeq += 1
      this.previewing = false
      this.formKey = formKey
      this.formName = formName || ''
      this.visible = true
      this.loading = true
      this.step = 0
      this.pasteText = ''
      this.firstRowHeader = true
      this.sourceLabel = ''
      this.dataMatrix = []
      this.columns = []
      this.rows = []
      this.rowSeq = 0
      this.mapOpen = []
      this.result = { success: 0, fail: 0 }
      try {
        const response = await api.entrySchema(formKey)
        this.schema = response.data || { fields: [] }
        if (!this.formName) this.formName = this.schema.formName || ''
      } catch (e) {
        this.$message.error('批量录入初始化失败，请稍后重试')
      } finally {
        this.loading = false
      }
    },
    async downloadTemplate() {
      if (this.downloading) return
      this.downloading = true
      try {
        const response = await api.entryTemplate(this.formKey)
        const blob = await resolveXlsxBlob(response)
        this.download(blob, `需求录入模板-${this.formName || this.formKey}-${exportStamp()}`)
      } catch (e) {
        this.$message.error((e && e.message) || '模板下载失败，请稍后重试')
      } finally {
        this.downloading = false
      }
    },
    onFileChange(file) {
      if (!file || !file.raw) return
      const name = file.name || ''
      if (!/\.xlsx$/i.test(name)) {
        this.$message.warning('请上传 .xlsx 文件')
        return
      }
      if (file.size > MAX_FILE) {
        this.$message.warning('文件不能超过 2MB')
        return
      }
      this.readExcel(file.raw)
    },
    async readExcel(file) {
      this.parsing = true
      try {
        const loaded = await import(/* webpackChunkName: "exceljs" */ 'exceljs')
        const ExcelJS = loaded.default || loaded
        const workbook = new ExcelJS.Workbook()
        await workbook.xlsx.load(await file.arrayBuffer())
        const sheet = workbook.worksheets[0]
        if (!sheet) throw new Error('文件没有工作表')
        const matrix = []
        sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
          const values = []
          row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
            values[colNumber - 1] = this.cellText(cell.value)
          })
          for (let i = 0; i < values.length; i++) {
            if (values[i] === undefined) values[i] = ''
          }
          matrix[rowNumber - 1] = values
        })
        for (let i = 0; i < matrix.length; i++) {
          if (!matrix[i]) matrix[i] = []
        }
        this.sourceLabel = 'Excel 文件'
        this.useMatrix(matrix)
      } catch (e) {
        this.$message.error('Excel 解析失败：' + ((e && e.message) || '文件格式不正确'))
      } finally {
        this.parsing = false
      }
    },
    cellText(value) {
      if (value === null || value === undefined) return ''
      if (value instanceof Date) return formatDate(value)
      if (typeof value === 'object') {
        if (Array.isArray(value.richText)) return value.richText.map((item) => item.text || '').join('')
        if (value.result !== undefined && value.result !== null) return this.cellText(value.result)
        if (value.text !== undefined && value.text !== null) return String(value.text)
        return String(value)
      }
      return String(value)
    },
    onPaste(event) {
      const text = event.clipboardData && event.clipboardData.getData('text')
      if (!text) return
      this.pasteText = text
      this.$nextTick(() => this.parsePasted())
    },
    parsePasted() {
      const text = this.pasteText.trim()
      if (!text) {
        this.$message.warning('请先粘贴表格内容')
        return
      }
      const matrix = parseDelimited(this.pasteText).map((row) => row.map(normalizeCell))
      this.sourceLabel = '粘贴内容'
      this.useMatrix(matrix)
    },
    useMatrix(matrix) {
      const cleaned = (matrix || [])
        .map((row) => (row || []).map(normalizeCell))
        .filter((row) => row.some((cell) => cell !== ''))
      if (cleaned.length < 2) {
        this.$message.warning('没有解析到有效数据，请确认已包含表头和数据行')
        return
      }
      const headers = this.firstRowHeader ? cleaned[0] : cleaned[0].map((_, index) => '列' + (index + 1))
      const data = this.firstRowHeader ? cleaned.slice(1) : cleaned
      if (data.length > MAX_ROWS) {
        this.$message.warning(`单次最多导入 ${MAX_ROWS} 行，请分批处理`)
        return
      }
      const width = Math.max(headers.length, ...data.map((row) => row.length))
      const columns = []
      for (let index = 0; index < width; index++) {
        columns.push({
          index,
          header: headers[index] || '列' + (index + 1),
          target: '',
          sample: data[0] ? data[0][index] || '' : ''
        })
      }
      this.columns = columns
      this.dataMatrix = data
      this.autoMapColumns()
      this.buildRows()
      this.step = 1
      this.previewAll()
    },
    autoMapColumns() {
      const fields = (this.schema.fields || []).filter((field) => field.batchSupported)
      const used = {}
      let submitterTaken = false
      for (const column of this.columns) {
        const key = normalizeHeader(column.header)
        if (!key) continue
        if (!submitterTaken && SUBMITTER_ALIASES.indexOf(key) >= 0) {
          column.target = '__submitter__'
          submitterTaken = true
          continue
        }
        let field = fields.find((item) => !used[item.key] && normalizeHeader(item.label) === key)
        if (!field) {
          field = fields.find(
            (item) =>
              !used[item.key] &&
              key.length >= 2 &&
              (normalizeHeader(item.label).indexOf(key) >= 0 ||
                key.indexOf(normalizeHeader(item.label)) >= 0)
          )
        }
        if (field) {
          column.target = field.key
          used[field.key] = true
        }
      }
      const unmatched = this.columns.filter((column) => !column.target).length
      if (unmatched) this.mapOpen = ['map']
    },
    buildRows() {
      const submitterColumn = this.columns.find((column) => column.target === '__submitter__')
      const valueColumns = this.columns.filter(
        (column) => column.target && column.target !== '__submitter__'
      )
      const previous = new Map()
      for (const old of this.rows || []) if (old.raw) previous.set(old.raw, old)
      this.rows = this.dataMatrix.map((row, index) => {
        const old = previous.get(row)
        const done = !!(old && old.status === 'done')
        const values = {}
        for (const column of valueColumns) {
          const cell = normalizeCell(row[column.index])
          if (cell !== '') values[column.target] = cell
        }
        return {
          key: 'row-' + ++this.rowSeq,
          no: index + 1,
          raw: row,
          submitterRaw: submitterColumn ? normalizeCell(row[submitterColumn.index]) : '',
          values,
          submitterId: null,
          submitterName: '',
          title: '',
          display: [],
          errors: [],
          warnings: [],
          missing: [],
          valid: false,
          checked: false,
          duplicate: false,
          duplicateOf: null,
          status: done ? 'done' : 'pending',
          message: done ? old.message : '',
          requestNo: done ? old.requestNo : ''
        }
      })
    },
    applyMapping() {
      if (this.previewing) return
      const submitterColumns = this.columns.filter((column) => column.target === '__submitter__')
      if (submitterColumns.length > 1) {
        this.$message.warning('填报人列只能指定一个')
        return
      }
      const keys = this.columns
        .filter((column) => column.target && column.target !== '__submitter__')
        .map((column) => column.target)
      if (new Set(keys).size !== keys.length) {
        this.$message.warning('同一题目不能对应多个源列')
        return
      }
      this.buildRows()
      this.previewAll()
    },
    async previewAll() {
      if (!this.rows.length) return
      const seq = ++this.previewSeq
      this.previewing = true
      try {
        const response = await api.previewEntries(
          this.formKey,
          this.rows.map((row) => ({ submitter: row.submitterRaw || null, values: row.values }))
        )
        if (seq !== this.previewSeq) return
        const items = (response.data && response.data.rows) || []
        this.rows.forEach((row, index) => {
          if (items[index]) this.mergePreview(row, items[index])
        })
        this.applyDuplicates()
      } catch (e) {
        if (seq !== this.previewSeq) return
        this.$message.error('预览校验失败，请检查数据后重试')
      } finally {
        if (seq === this.previewSeq) this.previewing = false
      }
    },
    mergePreview(row, item) {
      row.submitterId = item.submitterId || null
      row.submitterName = item.submitterName || ''
      row.title = item.title || ''
      row.display = item.display || []
      row.errors = item.errors || []
      row.warnings = item.warnings || []
      row.missing = item.missing || []
      row.valid = item.valid !== false && !row.errors.length
      row.checked = row.valid && row.status !== 'done'
      row.status = row.status === 'done' ? 'done' : 'pending'
      row.message = ''
      row.duplicate = false
      row.duplicateOf = null
    },
    duplicateKey(row) {
      const fields = this.schema.fields || []
      const values = row.values || {}
      const parts = Object.keys(values)
        .sort()
        .map((key) => {
          const field = fields.find((item) => item.key === key)
          const value = values[key]
          if (
            field &&
            (field.type === 'CHECKBOX' || (field.type === 'IMAGE_SELECT' && field.multiple))
          ) {
            const options = field.options || []
            const text = String(value == null ? '' : value).trim()
            const single = Array.isArray(value)
              ? null
              : options.find(
                  (item) => String(item.label) === text || String(item.value) === text
                )
            const tokens = Array.isArray(value)
              ? value.map((item) => String(item))
              : single
              ? [text]
              : text
                  .split(/[,，、;；\n]/)
                  .map((item) => item.trim())
                  .filter(Boolean)
            const normalized = tokens
              .map((token) => {
                const option = options.find(
                  (item) => String(item.value) === token || String(item.label) === token
                )
                return option ? String(option.value) : token
              })
              .sort()
            return key + '=' + normalized.join(',')
          }
          if (Array.isArray(value) || (value && typeof value === 'object')) {
            return key + '=' + JSON.stringify(value)
          }
          return key + '=' + String(value == null ? '' : value).trim()
        })
      return JSON.stringify([row.submitterId || row.submitterRaw || '', parts])
    },
    applyDuplicates() {
      const seen = {}
      for (const row of this.rows) {
        const key = this.duplicateKey(row)
        if (seen[key]) {
          row.duplicate = true
          row.duplicateOf = seen[key]
          row.checked = false
          if (!row.warnings.some((item) => item.indexOf('重复') >= 0)) {
            row.warnings = row.warnings.concat([`与第 ${seen[key]} 行内容重复，已默认取消勾选`])
          }
        } else {
          if (row.duplicate) {
            // 原重复行被删除或修改后，恢复可导入状态并移除失效的重复提示。
            row.warnings = row.warnings.filter((item) => item.indexOf('重复') < 0)
            row.checked = row.valid && row.status !== 'done'
          }
          seen[key] = row.no
          row.duplicate = false
          row.duplicateOf = null
        }
      }
    },
    toggleAll(value) {
      this.selectableRows.forEach((row) => {
        row.checked = value
      })
    },
    async openEdit(row) {
      this.editRow = row
      this.editVisible = true
    },
    async saveEdit() {
      if (!this.editRow || this.savingRow) return
      const form = this.$refs.editForm
      if (!form) return
      if (form.hasUploading && form.hasUploading()) {
        this.$message.warning('附件正在上传，请稍候再保存')
        return
      }
      const nextValues = form.getValues()
      this.savingRow = true
      try {
        const response = await api.previewEntries(this.formKey, [
          { submitter: this.editRow.submitterRaw || null, values: nextValues }
        ])
        const item = response.data && response.data.rows && response.data.rows[0]
        if (!item) {
          this.$message.error('校验未返回结果，请重试')
          return
        }
        // 只有校验成功才写回行值，避免失败时未校验的新值进入导入。
        this.editRow.values = nextValues
        this.mergePreview(this.editRow, item)
        this.applyDuplicates()
        this.editVisible = false
      } catch (e) {
        // 错误提示由请求拦截器统一处理，保留编辑内容与行原值。
      } finally {
        this.savingRow = false
      }
    },
    removeRow(row) {
      const index = this.rows.indexOf(row)
      if (index >= 0) this.rows.splice(index, 1)
      // 同步移除源数据，避免重新应用列映射时被删除的行再次出现。
      if (row.raw) {
        const source = this.dataMatrix.indexOf(row.raw)
        if (source >= 0) this.dataMatrix.splice(source, 1)
      }
      this.applyDuplicates()
    },
    backToSource() {
      if (this.importing) return
      this.previewSeq += 1
      this.previewing = false
      this.step = 0
    },
    async confirmImport() {
      if (this.importing) return
      const targets = this.rows.filter(
        (row) => row.checked && row.valid && row.status !== 'done' && row.status !== 'running'
      )
      if (!targets.length) {
        this.$message.warning('请先勾选要导入的行')
        return
      }
      this.importing = true
      let success = 0
      let fail = 0
      for (const row of targets) {
        row.status = 'running'
        try {
          const response = await api.createEntry(
            this.formKey,
            {
              submitterId: row.submitterId || null,
              title: row.title || null,
              values: row.values,
              batch: true
            },
            { silent: true }
          )
          row.status = 'done'
          row.message = ''
          row.requestNo = (response.data && response.data.requestNo) || ''
          success++
        } catch (e) {
          row.status = 'failed'
          row.message = (e && (e.msg || e.message)) || '导入失败'
          fail++
        }
      }
      this.importing = false
      this.result = { success, fail }
      this.step = 2
      if (success) this.$emit('imported', success)
    },
    retryFailed() {
      this.rows.forEach((row) => {
        if (row.status === 'failed') {
          row.status = 'pending'
          row.checked = true
          row.message = ''
        } else if (row.status === 'done') {
          row.checked = false
        }
      })
      this.result = { success: 0, fail: 0 }
      this.step = 1
    },
    displaySubmitter(row) {
      return row.submitterName || row.submitterRaw || '本人'
    },
    displaySummary(row) {
      const parts = (row.display || [])
        .slice(0, 3)
        .map((item) => item.label + '：' + item.text)
      return parts.join('；') || '—'
    },
    hasMissing(row) {
      return !!(row && row.missing && row.missing.length)
    },
    statusType(row) {
      if (row.status === 'done') return 'success'
      if (row.status === 'failed') return 'danger'
      if (row.status === 'running') return 'warning'
      if (!row.valid) return this.hasMissing(row) ? 'warning' : 'danger'
      if (row.duplicate) return 'info'
      return ''
    },
    statusText(row) {
      if (row.status === 'done') return '已导入'
      if (row.status === 'failed') return '失败'
      if (row.status === 'running') return '导入中'
      if (!row.valid) return this.hasMissing(row) ? '待补充' : '待修正'
      if (!row.checked) return '未选中'
      return '待导入'
    },
    rowClass({ row }) {
      if (row.valid) return ''
      return this.hasMissing(row) ? 'row-missing' : 'row-invalid'
    },
    beforeClose(done) {
      if (this.importing) {
        this.$message.warning('正在导入，请等待完成')
        return
      }
      done()
    },
    onClosed() {
      this.previewSeq += 1
      this.previewing = false
      this.schema = { fields: [] }
      this.rows = []
      this.columns = []
      this.dataMatrix = []
      this.pasteText = ''
      this.step = 0
      this.result = { success: 0, fail: 0 }
      this.editRow = null
      this.editVisible = false
      this.formKey = ''
      this.formName = ''
    }
  }
}
</script>

<style scoped>
.import-body {
  max-height: 72vh;
  overflow-y: auto;
  padding-right: 4px;
}
.import-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 10px;
}
.import-form-name {
  font-weight: 600;
  color: #303133;
}
.import-form-tip {
  color: #909399;
  font-size: 12px;
}
.import-steps {
  margin-bottom: 14px;
}
.source-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.source-hint {
  color: #909399;
  font-size: 12px;
}
.source-paste {
  margin: 14px 0;
}
.source-label {
  font-size: 13px;
  color: #606266;
  margin-bottom: 6px;
}
.source-header-check {
  margin-left: 4px;
}
.preview-summary {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 12px;
  color: #606266;
  margin-bottom: 8px;
  flex-wrap: wrap;
}
.summary-invalid {
  color: #f56c6c;
}
.summary-warn {
  color: #e6a23c;
}
.summary-source {
  margin-left: auto;
  color: #909399;
}
.import-map {
  margin-bottom: 10px;
}
.map-actions {
  margin-top: 8px;
  text-align: right;
}
.row-detail {
  padding: 8px 16px;
  font-size: 12px;
  line-height: 20px;
}
.row-errors {
  color: #f56c6c;
}
.row-warnings {
  color: #e6a23c;
}
.row-field {
  color: #606266;
}
.row-field-label {
  color: #909399;
}
.row-field-empty {
  color: #c0c4cc;
}
.import-result {
  padding-top: 4px;
}
.edit-body {
  max-height: 64vh;
  overflow-y: auto;
  padding-right: 4px;
}
.entry-note {
  color: #909399;
  font-size: 12px;
  line-height: 18px;
  margin-top: 4px;
}
.import-footer {
  display: flex;
  justify-content: flex-end;
}
</style>

<style>
.demand-import-dialog .el-table .row-invalid td {
  background: #fef0f0;
}
.demand-import-dialog .el-table .row-missing td {
  background: #fdf6ec;
}
.demand-import-dialog .entry-preview-table td.el-table__cell,
.demand-import-dialog .entry-preview-table th.el-table__cell {
  vertical-align: middle;
}
.demand-import-dialog .entry-preview-table .preview-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  line-height: 23px;
}
.demand-import-dialog .entry-preview-table .preview-actions .el-button + .el-button {
  margin-left: 0;
}
.demand-import-dialog .entry-preview-table .el-button--text {
  padding: 0;
  border: 0;
  line-height: 23px;
  vertical-align: middle;
}
</style>
