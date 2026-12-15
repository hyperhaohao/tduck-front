<template>
  <section class="demand-page" v-loading="loading">
    <h1 class="demand-sr-title">{{ pending ? '待我处理' : '我的需求' }}</h1>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <template v-if="!selectedFormKey">
      <div class="demand-toolbar">
        <el-input
          v-model="formKeyword"
          class="toolbar-search"
          placeholder="搜索收集单"
          clearable
          prefix-icon="el-icon-search"
        />
      </div>
      <form-overview
        :items="filteredForms"
        :loading="formsLoading"
        :empty-text="emptyText"
        @select="selectForm"
      />
    </template>
    <template v-else>
      <el-button class="demand-back" type="text" icon="el-icon-back" @click="backToForms"
        >全部收集单</el-button
      >
      <h2 class="form-heading">{{ selectedFormName }}</h2>
      <el-radio-group
        v-if="pending"
        v-model="viewTab"
        size="small"
        class="demand-status-tabs"
        @change="viewChanged"
        ><el-radio-button label="pending">待处理</el-radio-button
        ><el-radio-button label="handled">已处理</el-radio-button
        ><el-radio-button label="all">全部</el-radio-button></el-radio-group
      >
      <div class="demand-toolbar" :class="{ 'is-filter-open': mobileFiltersOpen }">
        <div class="demand-toolbar-search">
          <el-input
            v-model="query.keyword"
            class="toolbar-search"
            placeholder="搜索标题、编号或收集单"
            clearable
            @keyup.enter.native="search"
          />
          <el-button
            class="demand-mobile-only toolbar-search-submit"
            type="primary"
            icon="el-icon-search"
            @click="search"
            >搜索</el-button
          >
        </div>
        <div class="demand-filter-panel">
          <el-select
            v-if="!selectedFormCollectOnly"
            v-model="query.decision"
            class="toolbar-select"
            clearable
            placeholder="采纳结果"
            ><el-option v-for="(label, key) in decisions" :key="key" :label="label" :value="key" /></el-select
          ><el-select
            v-if="!selectedFormCollectOnly"
            v-model="query.progress"
            class="toolbar-select"
            clearable
            placeholder="实施进度"
            ><el-option
              v-for="(label, key) in implementationProgresses"
              :key="key"
              :label="label"
              :value="key" /></el-select
          ><el-select
            v-if="
              !selectedFormCollectOnly &&
              (selectedFormManage || selectedFormHandle || isGlobalAdmin)
            "
            v-model="query.dueStatus"
            class="toolbar-select"
            clearable
            placeholder="处理时限"
            ><el-option label="正常" value="NORMAL" /><el-option label="临期" value="DUE_SOON" /><el-option
              label="超期"
              value="OVERDUE" /><el-option label="未设置" value="NONE" /></el-select
          ><el-date-picker
            v-model="submitRange"
            class="toolbar-date"
            type="daterange"
            value-format="yyyy-MM-dd"
            range-separator="至"
            start-placeholder="提报开始"
            end-placeholder="提报结束"
            unlink-panels
          />
          <div class="demand-filter-panel-actions">
            <el-button class="demand-mobile-only" @click="resetFilters">重置</el-button>
            <el-button class="demand-mobile-only" type="primary" @click="applyFilters">应用</el-button>
          </div>
          <el-button class="demand-desktop-only" type="primary" icon="el-icon-search" @click="search"
            >查询</el-button
          >
          <el-button class="demand-desktop-only" @click="reset">重置</el-button>
        </div>
        <div class="demand-toolbar-actions">
          <el-button
            class="demand-mobile-only demand-filter-toggle"
            :class="{ 'is-open': mobileFiltersOpen }"
            icon="el-icon-s-operation"
            :aria-expanded="mobileFiltersOpen ? 'true' : 'false'"
            @click="mobileFiltersOpen = !mobileFiltersOpen"
            >筛选<span v-if="activeFilterCount" class="demand-filter-count">{{
              activeFilterCount
            }}</span></el-button
          >
          <el-button
            icon="el-icon-download"
            aria-label="导出 Excel"
            :loading="exporting"
            @click="exportExcel"
            >{{ mobile ? '导出' : '导出 Excel' }}</el-button
          >
          <template v-if="selectedFormManage">
            <el-button class="demand-desktop-only" icon="el-icon-plus" @click="openEntry"
              >录入</el-button
            >
            <el-button class="demand-desktop-only" icon="el-icon-upload2" @click="openImport"
              >批量导入</el-button
            >
            <el-dropdown
              class="demand-mobile-only demand-toolbar-more"
              trigger="click"
              @command="handleMobileMore"
            >
              <el-button icon="el-icon-more" circle aria-label="更多操作" />
              <el-dropdown-menu slot="dropdown">
                <el-dropdown-item command="entry" icon="el-icon-plus">录入</el-dropdown-item>
                <el-dropdown-item command="import" icon="el-icon-upload2"
                  >批量导入</el-dropdown-item
                >
              </el-dropdown-menu>
            </el-dropdown>
          </template>
        </div>
      </div>
      <div v-if="batchEnabled && selectedRows.length" class="demand-batch-bar">
        <span class="demand-muted">已选 {{ selectedRows.length }} 条</span>
        <el-button v-if="batchCanManage" size="small" @click="openBatchAssign">批量分派</el-button>
        <el-button v-if="batchCanManage" size="small" @click="batchUrge">批量催办</el-button>
        <el-button v-if="batchCanManage" size="small" @click="batchPublish">批量公示</el-button>
        <el-button v-if="batchCanManage" size="small" @click="batchSkip">批量跳过公示</el-button>
        <el-button type="primary" size="small" @click="openBatchOutcome">批量更新结果</el-button>
        <el-button type="text" size="small" @click="clearSelection">取消选择</el-button>
      </div>
      <el-table
        ref="table"
        class="demand-list-desktop demand-table-compact"
        :data="rows"
        empty-text="暂无需求"
        @row-click="rowClick"
        @selection-change="selectionChanged"
      >
        <el-table-column v-if="batchEnabled" type="selection" width="34" :selectable="selectable" />
        <el-table-column :label="titleColumnLabel" :width="roomy ? 360 : null" min-width="120"
          ><template slot-scope="s"
            ><div class="request-title" :title="rowTitleTip(s.row)">
              <span class="request-summary">{{ rowSummary(s.row) }}</span>
              <el-tag v-if="showRowUnread(s.row)" type="danger" size="mini">未读</el-tag>
              <template v-if="s.row.collectOnly">
                <el-tag type="info" size="mini">只收集</el-tag>
              </template>
              <template v-else>
                <el-tag v-if="s.row.approvalStatus === 'PENDING'" type="warning" size="mini">待审批</el-tag>
                <el-tag v-else-if="s.row.approvalStatus === 'REJECTED'" type="danger" size="mini">已驳回</el-tag>
                <el-tag v-else-if="s.row.publicationPublished" type="success" size="mini">已公示</el-tag>
                <el-tag v-else-if="s.row.publicationArchived" type="info" size="mini">已归档</el-tag>
                <el-tag v-else-if="s.row.publicationSkipped" type="info" size="mini">不公示</el-tag>
                <el-tag v-else-if="pending && s.row.decision !== 'REJECTED' && s.row.progress !== 'COMPLETED'" type="warning" size="mini">待公示</el-tag>
                <el-tag v-if="s.row.followupPending" type="warning" size="mini">追问</el-tag>
                <el-tag v-if="s.row.extensionPending" type="info" size="mini">延期待审</el-tag>
                <el-tag v-if="s.row.dueStatus === 'OVERDUE'" type="danger" size="mini">超期</el-tag>
                <el-tag v-else-if="s.row.dueStatus === 'DUE_SOON'" type="warning" size="mini">临期</el-tag>
              </template>
            </div>
            <small class="demand-muted request-meta" :title="meta(s.row)">{{ meta(s.row) }}</small>
            <small
              v-if="s.row.approvalStatus === 'PENDING'"
              class="approval-hint"
              :title="approvalHint(s.row)"
              >{{ approvalHint(s.row) }}</small
            ></template
          ></el-table-column
        >
        <el-table-column
          v-for="col in columns"
          v-if="col.key !== 'title'"
          :key="col.key"
          :prop="columnProp(col.key)"
          :label="col.label"
          :width="columnWidth(col.key)"
          :min-width="col.type === 'FIELD' ? 120 : null"
          :class-name="['decision', 'progress', 'submitterName', 'handlerName'].includes(col.key) ? 'nowrap-cell' : null"
          show-overflow-tooltip
          ><template slot-scope="s"
            ><template v-if="col.type === 'FIELD'">{{ fieldValue(s.row, col.key) }}</template
            ><template v-else-if="col.key === 'dueAt'"
              ><span v-if="s.row.dueAt">{{ date(s.row.dueAt) }}</span
              ><span v-else class="demand-muted">—</span>
              <el-tag
                v-if="s.row.dueStatus === 'OVERDUE'"
                type="danger"
                size="mini"
                style="margin-left: 4px"
                >超期</el-tag
              ><el-tag
                v-else-if="s.row.dueStatus === 'DUE_SOON'"
                type="warning"
                size="mini"
                style="margin-left: 4px"
                >临期</el-tag
              ></template
            ><template v-else-if="col.key === 'decision'"
              ><el-tag v-if="s.row.collectOnly" type="info" size="small">只收集</el-tag
              ><el-tag v-else-if="s.row.approvalStatus === 'REJECTED'" type="danger" size="small"
                >已驳回</el-tag
              ><el-tag v-else :type="tag(s.row.decision)" size="small">{{
                decisions[s.row.decision]
              }}</el-tag></template
            ><template v-else-if="col.key === 'progress'">{{
              s.row.collectOnly ? '—' : progresses[s.row.progress]
            }}</template
            ><template v-else-if="col.key === 'createTime'">{{ date(s.row.createTime) }}</template
            ><template v-else-if="col.key === 'replyTime'">{{ date(s.row.replyTime) }}</template
            ><template v-else-if="col.key === 'department'">{{ s.row.departmentText }}</template
            ><template v-else>{{ s.row[col.key] }}</template></template
          ></el-table-column
        >
        <el-table-column v-if="wide" label="操作" width="64"
          ><template slot-scope="s"
            ><el-button type="text" @click.stop="open(s.row)">查看</el-button></template
          ></el-table-column
        >
        <el-table-column v-if="roomy" :min-width="1" />
      </el-table>
      <div class="demand-list-mobile">
        <article
          v-for="row in rows"
          :key="row.id"
          class="demand-card demand-card-compact demand-card-clickable"
          @click="open(row)"
        >
          <div class="demand-card-body">
            <div class="demand-card-title-row">
              <h3 class="demand-card-title">{{ rowSummary(row) }}</h3>
              <el-tag v-if="showRowUnread(row)" type="danger" size="mini">未读</el-tag>
            </div>
            <p class="demand-card-kicker">{{ row.requestNo }}</p>
            <p class="demand-card-line">{{ plain(row.formName) }} · {{ row.approvalStatus === 'PENDING' ? approvalHint(row) : row.handlerName || '待分派' }}</p>
            <p class="demand-card-time">
              提报 {{ date(row.createTime) }}<span v-if="row.replyTime"> · 回复 {{ date(row.replyTime) }}</span>
            </p>
            <div class="demand-tags demand-card-tags">
              <template v-if="row.collectOnly">
                <el-tag type="info" size="small">只收集</el-tag>
              </template>
              <template v-else>
                <el-tag v-if="row.approvalStatus === 'PENDING'" type="warning" size="small">待审批</el-tag>
                <el-tag v-else-if="row.approvalStatus === 'REJECTED'" type="danger" size="small">已驳回</el-tag>
                <el-tag v-if="row.approvalStatus !== 'REJECTED'" :type="tag(row.decision)" size="small">{{
                  decisions[row.decision]
                }}</el-tag
                ><el-tag v-if="row.progress !== 'NONE'" type="info" size="small">{{ progresses[row.progress] }}</el-tag
                ><el-tag v-if="row.publicationPublished" type="success" size="small">已公示</el-tag
                ><el-tag v-else-if="row.publicationArchived" type="info" size="small">已归档</el-tag
                ><el-tag v-else-if="row.publicationSkipped" type="info" size="small">不公示</el-tag>
                <el-tag v-if="row.followupPending" type="warning" size="small">追问</el-tag>
                <el-tag v-if="row.extensionPending" type="info" size="small">延期待审</el-tag>
                <el-tag v-if="row.dueStatus === 'OVERDUE'" type="danger" size="small">超期</el-tag>
                <el-tag v-else-if="row.dueStatus === 'DUE_SOON'" type="warning" size="small">临期</el-tag>
              </template>
            </div>
          </div>
          <div class="demand-card-actions">
            <div class="demand-card-actions-main">
              <el-button size="mini" class="demand-card-action is-primary" @click.stop="open(row)"
                >查看</el-button
              >
            </div>
          </div>
        </article>
        <el-empty v-if="!rows.length && !loading" :description="emptyText" />
      </div>
      <el-pagination
        :current-page.sync="query.page"
        :page-size="query.size"
        :total="total"
        layout="total, prev, pager, next"
        :pager-count="5"
        @current-change="load"
      />
      <el-dialog
        title="批量分派"
        :visible.sync="batchAssignVisible"
        :width="dialogWidth"
        :close-on-click-modal="false"
      >
        <p class="demand-muted">已选 {{ selectedRows.length }} 条需求，将统一分派给：</p>
        <el-select v-model="batchHandlerId" filterable clearable placeholder="选择已授权经办人" style="width: 100%">
          <el-option v-for="member in batchHandlers" :key="member.userId" :label="member.name" :value="member.userId" />
        </el-select>
        <el-date-picker
          v-model="batchDueAt"
          type="datetime"
          value-format="yyyy-MM-dd HH:mm:ss"
          placeholder="处理时限（选填，统一应用）"
          :disabled="!batchHandlerId"
          style="width: 100%; margin-top: 10px"
        />
        <div v-if="batchHandlerId" style="display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px">
          <el-button v-for="days in [1, 3, 7]" :key="days" size="mini" @click="batchDueAt = daysFromNow(days)"
            >+{{ days }}天</el-button
          >
          <el-button size="mini" @click="batchDueAt = ''">清除时限</el-button>
        </div>
        <p v-if="batchHandlerId" class="demand-muted" style="margin-top: 6px">
          <template v-if="selectedFormHandleDays"
            >已按收集单默认处理天数（{{ selectedFormHandleDays }} 天）预填，可修改或清除；</template
          >未填写处理时限将清除所选需求原有的时限。
        </p>
        <span slot="footer"
          ><el-button @click="batchAssignVisible = false">取消</el-button
          ><el-button type="primary" :loading="batchBusy" @click="saveBatchAssign">确认分派</el-button></span
        >
      </el-dialog>
      <el-dialog
        title="批量更新结果"
        :visible.sync="batchOutcomeVisible"
        :width="dialogWidth"
        :close-on-click-modal="false"
      >
        <p class="demand-muted">将同一采纳结果与实施进度应用到已选 {{ selectedRows.length }} 条需求。</p>
        <el-form label-position="top"
          ><el-form-item label="采纳结果" required
            ><el-select v-model="batchOutcome.decision" style="width: 100%" @change="batchDecisionChanged"
              ><el-option v-for="(label, key) in outcomeDecisions" :key="key" :label="label" :value="key" /></el-select></el-form-item
          ><el-form-item label="采纳结果说明" required
            ><el-input v-model="batchOutcome.reason" type="textarea" :rows="3" maxlength="10000" /></el-form-item
          ><el-form-item v-if="batchOutcome.decision === 'ACCEPTED'" label="实施进度" required
            ><el-select v-model="batchOutcome.progress" style="width: 100%"
              ><el-option
                v-for="(label, key) in implementationProgresses"
                :key="key"
                :label="label"
                :value="key" /></el-select></el-form-item
          ><el-form-item
            v-if="batchOutcome.decision === 'ACCEPTED' && batchOutcome.progress === 'COMPLETED'"
            label="完成说明"
            required
            ><el-input v-model="batchOutcome.completion" type="textarea" :rows="3" maxlength="10000" /></el-form-item
        ></el-form>
        <span slot="footer"
          ><el-button @click="batchOutcomeVisible = false">取消</el-button
          ><el-button type="primary" :loading="batchBusy" @click="saveBatchOutcome">确认更新</el-button></span
        >
      </el-dialog>
      <el-dialog title="批量处理结果" :visible.sync="batchResultVisible" :width="dialogWidth">
        <p>
          成功 {{ batchResult.success }} 条<span v-if="batchResult.skipped">，跳过 {{ batchResult.skipped }} 条</span
          ><span v-if="batchResult.failed">，失败 {{ batchResult.failed }} 条</span>
        </p>
        <ul v-if="batchResult.items.length" class="batch-failures">
          <li v-for="(item, index) in batchResult.items" :key="index">
            <strong>{{ item.title }}</strong
            >：{{ item.msg }}
          </li>
        </ul>
        <span slot="footer"
          ><el-button type="primary" @click="batchResultVisible = false">知道了</el-button></span
        >
      </el-dialog>
    </template>
    <demand-entry-dialog ref="entry" @created="afterUpdate" @view="openEntryDetail" />
    <demand-import-dialog ref="importDialog" @imported="afterImport" />
    <demand-detail ref="detail" @updated="afterUpdate" @read="readRow" />
  </section>
</template>
<script>
import {
  listRequests,
  requestSummary,
  exportRequests,
  assign,
  urgeRequest,
  outcome,
  handlers as listHandlers,
  autoPublish,
  skipPublication,
  formInfo
} from '@/api/demand'
import {
  decisions,
  progresses,
  implementationProgresses,
  outcomeDecisions,
  demandState
} from '@/utils/demand'
import DemandDetail from './components/DemandDetail'
import DemandEntryDialog from './components/DemandEntryDialog'
import DemandImportDialog from './components/DemandImportDialog'
import FormOverview from './components/FormOverview'
import exportMixin from './exportMixin'
const DEFAULT_COLUMNS = [
  { key: 'title', label: '需求', type: 'SYSTEM', sort: 0 },
  { key: 'submitterName', label: '填报者', type: 'SYSTEM', sort: 1 },
  { key: 'handlerName', label: '经办人', type: 'SYSTEM', sort: 2 },
  { key: 'decision', label: '采纳结果', type: 'SYSTEM', sort: 3 },
  { key: 'progress', label: '实施进度', type: 'SYSTEM', sort: 4 },
  { key: 'createTime', label: '提报时间', type: 'SYSTEM', sort: 5 },
  { key: 'replyTime', label: '回复时间', type: 'SYSTEM', sort: 6 }
]
const defaultColumns = () => DEFAULT_COLUMNS.map((item) => ({ ...item }))
export default {
  name: 'DemandRequests',
  components: { DemandDetail, DemandEntryDialog, DemandImportDialog, FormOverview },
  mixins: [exportMixin],
  data() {
    return {
      rows: [],
      total: 0,
      loading: false,
      error: '',
      decisions,
      progresses,
      implementationProgresses,
      outcomeDecisions,
      scope: this.$route.path.endsWith('/pending') ? 'pending' : 'mine',
      viewTab: 'pending',
      formSummaries: [],
      formKeyword: '',
      formsLoading: false,
      selectedFormKey: '',
      selectedFormName: '',
      selectedFormManage: false,
      selectedFormHandle: false,
      selectedFormHandleDays: null,
      selectedFormCollectOnly: false,
      submitRange: [],
      columns: [],
      columnCache: {},
      query: { keyword: '', decision: '', progress: '', handlerId: '', dueStatus: '', formKey: '', page: 1, size: 20 },
      mobile: window.innerWidth < 768,
      mobileFiltersOpen: false,
      wide: window.innerWidth >= 1200,
      roomy: window.innerWidth >= 1440,
      selectedRows: [],
      batchBusy: false,
      batchAssignVisible: false,
      batchHandlerId: '',
      batchDueAt: '',
      batchHandlers: [],
      batchOutcomeVisible: false,
      batchOutcome: { decision: 'ACCEPTED', progress: 'PLANNED', reason: '', completion: '' },
      batchResultVisible: false,
      batchResult: { label: '', success: 0, skipped: 0, failed: 0, items: [] }
    }
  },
  computed: {
    titleColumnLabel() {
      const column = this.columns.find((col) => col.key === 'title')
      return (column && column.label) || '需求'
    },
    pending() {
      return this.$route.path.endsWith('/pending')
    },
    listScope() {
      // 待我处理统一按“与我相关”取数：待办与待审批、加上我经办/审批/操作过的需求。
      return this.pending ? 'involved' : this.scope
    },
    viewParam() {
      // 待处理/已处理为 involved 的两个子集，「全部」不传 view。
      if (!this.pending) return ''
      return this.viewTab === 'all' ? '' : this.viewTab
    },
    emptyText() {
      if (this.pending) {
        if (this.viewTab === 'handled') return '暂无已处理记录'
        if (this.viewTab === 'all') return '暂无与我相关的需求'
        return '暂无待处理需求'
      }
      return '暂无需求'
    },
    filteredForms() {
      const keyword = this.formKeyword.trim()
      if (!keyword) return this.formSummaries
      return this.formSummaries.filter((form) => this.plain(form.formName).includes(keyword))
    },
    batchCanManage() {
      return this.selectedFormManage || demandState.global
    },
    isGlobalAdmin() {
      return !!demandState.global
    },
    batchEnabled() {
      return (
        this.pending &&
        this.viewTab === 'pending' &&
        !!this.selectedFormKey &&
        !this.selectedFormCollectOnly &&
        (this.selectedFormManage || this.selectedFormHandle || demandState.global)
      )
    },
    dialogWidth() {
      return this.mobile ? '94%' : '520px'
    },
    activeFilterCount() {
      let count = 0
      if (this.query.decision) count++
      if (this.query.progress) count++
      if (this.query.dueStatus) count++
      if (this.submitRange && this.submitRange.length) count++
      return count
    }
  },
  async created() {
    await this.loadView()
    if (this.$route.query.id) this.$refs.detail.open(this.$route.query.id)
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
      this.wide = window.innerWidth >= 1200
      this.roomy = window.innerWidth >= 1440
    },
    async loadView() {
      if (this.selectedFormKey) await this.load()
      else await this.loadForms()
    },
    async loadForms() {
      this.formsLoading = true
      this.error = ''
      try {
        this.formSummaries = (await requestSummary({ scope: this.listScope })).data || []
      } catch (e) {
        this.error = e.msg || '收集单加载失败，请重试。'
      } finally {
        this.formsLoading = false
      }
    },
    async load() {
      this.loading = true
      this.error = ''
      try {
        const r = await listRequests({
          ...this.query,
          submitStart: this.submitRange[0] || '',
          submitEnd: this.submitRange[1] || '',
          scope: this.listScope,
          view: this.viewParam
        })
        this.rows = r.data.rows
        this.total = r.data.total
        this.selectedRows = []
        this.$nextTick(() => {
          if (this.$refs.table) this.$refs.table.clearSelection()
        })
        this.fetchColumns()
      } catch (e) {
        this.error = e.msg || '需求加载失败，请重试。'
      } finally {
        this.loading = false
      }
    },
    selectForm(item) {
      this.selectedFormKey = item.formKey
      this.selectedFormName = this.plain(item.formName)
      this.selectedFormManage = !!item.canManage || demandState.global
      this.selectedFormHandle = !!item.canHandle || demandState.global
      this.selectedFormHandleDays =
        item.handleDays === null || item.handleDays === undefined ? null : Number(item.handleDays)
      this.selectedFormCollectOnly = !!item.collectOnly
      this.viewTab = this.initialViewTab(item)
      this.resetQuery()
      this.query.formKey = item.formKey
      this.load()
    },
    initialViewTab(item) {
      if (!this.pending) return 'pending'
      const pendingCount = Math.max(0, Number(item.pending) || 0)
      const unreadCount = Math.max(0, Number(item.unread) || 0)
      // 未读统计包含已处理需求的新更新；没有待办时直接落到「已处理」，避免进入空的「待处理」。
      return pendingCount === 0 && unreadCount > 0 ? 'handled' : 'pending'
    },
    showRowUnread(row) {
      if (!row || !row.unread) return false
      if (!this.pending) return true
      // 待处理页签保持只收集未读提示；已处理/全部页签展示所有未读更新。
      return this.viewTab !== 'pending' || !!row.collectOnly
    },
    backToForms() {
      this.selectedFormKey = ''
      this.selectedFormName = ''
      this.selectedFormManage = false
      this.selectedFormHandle = false
      this.selectedFormHandleDays = null
      this.selectedFormCollectOnly = false
      this.columns = []
      this.resetQuery()
      this.resetBatch()
      this.loadForms()
    },
    resetQuery() {
      this.query.keyword = ''
      this.query.decision = ''
      this.query.progress = ''
      this.query.handlerId = ''
      this.query.dueStatus = ''
      this.query.formKey = ''
      this.query.page = 1
      this.submitRange = []
      this.resetBatch()
    },
    viewChanged() {
      this.query.page = 1
      this.resetBatch()
      this.load()
    },
    async fetchColumns() {
      if (!this.selectedFormKey) return
      if (this.columnCache[this.selectedFormKey]) {
        this.columns = this.columnCache[this.selectedFormKey]
        return
      }
      try {
        // 填报者/经办人无列配置管理权限，改读对本人可见的表单元数据（info 含 columnConfig）。
        const res = await formInfo(this.selectedFormKey, { silent: true })
        const configured = (res && res.data && res.data.columnConfig) || []
        const columns = configured.length ? configured : defaultColumns()
        this.columnCache[this.selectedFormKey] = columns
        this.columns = columns
      } catch (e) {
        this.columns = defaultColumns()
      }
    },
    columnProp(key) {
      return ['department', 'createTime', 'replyTime'].includes(key) ? null : key
    },
    columnWidth(key) {
      if (key === 'submitterName') return this.pending ? 72 : 82
      if (key === 'handlerName') return 82
      if (key === 'dueAt') return 150
      if (key === 'decision') return 76
      if (key === 'progress') return 72
      if (key === 'createTime') return 116
      if (key === 'replyTime') return 116
      if (key === 'requestNo') return 170
      if (key === 'department') return 150
      return null
    },
    fieldValue(row, key) {
      const values = row.fieldValues || {}
      return values[key] || ''
    },
    afterUpdate() {
      if (this.selectedFormKey) this.load()
      else this.loadForms()
    },
    search() {
      this.query.page = 1
      this.load()
    },
    applyFilters() {
      this.mobileFiltersOpen = false
      this.search()
    },
    resetFilters() {
      this.mobileFiltersOpen = false
      this.reset()
    },
    handleMobileMore(command) {
      if (command === 'entry') this.openEntry()
      if (command === 'import') this.openImport()
    },
    reset() {
      this.submitRange = []
      Object.assign(this.query, { keyword: '', decision: '', progress: '', handlerId: '', dueStatus: '', page: 1 })
      this.load()
    },
    readRow(id) {
      const row = this.rows.find((r) => r.id === id)
      if (row) row.unread = false
      if (this.selectedFormCollectOnly) {
        this.load()
        this.loadForms()
      }
    },
    open(row) {
      this.$refs.detail.open(row.id)
    },
    openEntry() {
      if (!this.selectedFormKey || !this.selectedFormManage) return
      this.$refs.entry.open(this.selectedFormKey, this.selectedFormName)
    },
    openImport() {
      if (!this.selectedFormKey || !this.selectedFormManage) return
      this.$refs.importDialog.open(this.selectedFormKey, this.selectedFormName)
    },
    openEntryDetail(id) {
      this.afterUpdate()
      if (id) this.$refs.detail.open(id)
    },
    afterImport() {
      this.afterUpdate()
    },
    rowClick(row, column) {
      if (column && column.type === 'selection') return
      this.open(row)
    },
    selectionChanged(rows) {
      this.selectedRows = rows
    },
    selectable(row) {
      // 审批中的需求在详情处理，不参与批量分派、公示与结果。
      return row.approvalStatus !== 'PENDING'
    },
    clearSelection() {
      if (this.$refs.table) this.$refs.table.clearSelection()
      this.selectedRows = []
    },
    resetBatch() {
      this.selectedRows = []
      this.batchHandlerId = ''
      this.batchDueAt = ''
      this.batchHandlers = []
      this.batchAssignVisible = false
      this.batchOutcomeVisible = false
      this.batchResultVisible = false
      this.$nextTick(() => {
        if (this.$refs.table) this.$refs.table.clearSelection()
      })
    },
    meta(row) {
      return `${row.requestNo || ''} · ${this.plain(row.formName)}`
    },
    rowSummary(row) {
      return (row && (row.overview || row.title)) || ''
    },
    rowTitleTip(row) {
      const parts = [row && row.overview, row && row.title].filter(Boolean)
      return parts.length > 1 && parts[0] !== parts[1] ? parts.join(' · ') : parts[0] || ''
    },
    approvalHint(row) {
      const step = `第${row.approvalStep || 1}级`
      const names = this.approverNames(row)
      return `${step}${row.approvalDeptName ? ' · ' + row.approvalDeptName : ''}${
        names ? `（${names}）` : ''
      }`
    },
    approverNames(row) {
      return (row.approvalApprovers || []).join('、')
    },
    exportExcel() {
      const prefix = this.pending
        ? this.viewTab === 'handled'
          ? '我处理过的'
          : this.viewTab === 'all'
            ? '我参与的'
            : '待我处理的'
        : '我的需求'
      return this.saveExport(
        () =>
          exportRequests({
            scope: this.listScope,
            view: this.viewParam,
            keyword: this.query.keyword,
            decision: this.query.decision,
            progress: this.query.progress,
            formKey: this.query.formKey,
            handlerId: this.query.handlerId,
            dueStatus: this.query.dueStatus,
            submitStart: this.submitRange[0] || '',
            submitEnd: this.submitRange[1] || ''
          }),
        prefix
      )
    },
    async openBatchAssign() {
      if (!this.selectedRows.length) return this.$message.warning('请先选择需求')
      try {
        this.batchHandlers = (await listHandlers(this.selectedFormKey)).data || []
      } catch (e) {
        return
      }
      this.batchHandlerId = ''
      // 未指定时按收集单默认处理天数预填，与详情分派保持一致；可手动修改或清除。
      this.batchDueAt = this.selectedFormHandleDays ? this.daysFromNow(this.selectedFormHandleDays) : ''
      this.batchAssignVisible = true
    },
    daysFromNow(days) {
      const value = new Date(Date.now() + Number(days) * 86400000)
      const p = (n) => (n < 10 ? '0' : '') + n
      return `${value.getFullYear()}-${p(value.getMonth() + 1)}-${p(value.getDate())} ${p(
        value.getHours()
      )}:${p(value.getMinutes())}:00`
    },
    async saveBatchAssign() {
      if (!this.batchHandlerId) return this.$message.warning('请选择经办人')
      const rows = [...this.selectedRows]
      this.batchAssignVisible = false
      await this.runBatch('批量分派', rows, (row) =>
        assign(
          row.id,
          {
            handlerId: this.batchHandlerId,
            dueAt: this.batchDueAt || null,
            revision: row.revision
          },
          { silent: true }
        )
      )
      this.clearSelection()
    },
    async batchUrge() {
      const rows = [...this.selectedRows].filter(
        (row) => row.handlerName && row.decision === 'PENDING'
      )
      if (!rows.length) return this.$message.info('所选需求暂无可催办的经办人')
      try {
        await this.$confirm(
          `将向所选 ${rows.length} 条需求的经办人发送催办提醒；今日已催办过的需求会失败并跳过。`,
          '批量催办',
          { type: 'warning' }
        )
      } catch (e) {
        return
      }
      await this.runBatch('批量催办', rows, (row) =>
        urgeRequest(row.id, { message: '' }, { silent: true })
      )
      this.clearSelection()
    },
    openBatchOutcome() {
      if (!this.selectedRows.length) return this.$message.warning('请先选择需求')
      this.batchOutcome = { decision: 'ACCEPTED', progress: 'PLANNED', reason: '', completion: '' }
      this.batchOutcomeVisible = true
    },
    batchDecisionChanged(value) {
      this.batchOutcome.progress = value === 'ACCEPTED' ? 'PLANNED' : 'NONE'
      if (value !== 'ACCEPTED') this.batchOutcome.completion = ''
    },
    async saveBatchOutcome() {
      const form = this.batchOutcome
      if (!form.decision) return this.$message.warning('请选择采纳结果')
      if (!form.reason.trim()) return this.$message.warning('请填写采纳结果说明')
      if (form.decision === 'ACCEPTED' && !form.progress) return this.$message.warning('请选择实施进度')
      if (form.decision === 'ACCEPTED' && form.progress === 'COMPLETED' && !form.completion.trim())
        return this.$message.warning('请填写完成说明')
      const rows = [...this.selectedRows]
      this.batchOutcomeVisible = false
      await this.runBatch('批量更新结果', rows, (row) =>
        outcome(
          row.id,
          {
            decision: form.decision,
            progress: form.decision === 'ACCEPTED' ? form.progress : 'NONE',
            reason: form.reason,
            completion: form.decision === 'ACCEPTED' ? form.completion : '',
            revision: row.revision
          },
          { silent: true }
        )
      )
      this.clearSelection()
    },
    async batchPublish() {
      const selected = [...this.selectedRows]
      const rows = selected.filter(
        (row) => !row.publicationPublished && !row.publicationArchived
      )
      const preSkipped = selected.length - rows.length
      if (!rows.length) return this.$message.info('所选需求均已公示或归档')
      try {
        await this.$confirm(
          `将公开所选 ${rows.length} 条需求的完整工单（包含填报内容、附件与公开进展）；已公示或已归档的 ${preSkipped} 条将跳过。是否继续？`,
          '批量公示',
          { type: 'warning' }
        )
      } catch (e) {
        return
      }
      await this.runBatch(
        '批量公示',
        rows,
        (row) => autoPublish(row.id, { revision: row.revision }, { silent: true }),
        preSkipped
      )
      this.clearSelection()
    },
    async batchSkip() {
      const selected = [...this.selectedRows]
      const rows = selected.filter((row) => !row.publicationPublished && !row.publicationSkipped)
      const preSkipped = selected.length - rows.length
      if (!rows.length) return this.$message.info('所选需求均已公示或已跳过')
      try {
        await this.$confirm(
          `将 ${rows.length} 条需求标记为不公示并移出待办，已公示或已跳过的 ${preSkipped} 条将跳过。是否继续？`,
          '批量跳过公示',
          { type: 'warning' }
        )
      } catch (e) {
        return
      }
      await this.runBatch(
        '批量跳过公示',
        rows,
        (row) => skipPublication(row.id, { revision: row.revision }, { silent: true }),
        preSkipped
      )
      this.clearSelection()
    },
    async runBatch(label, rows, action, preSkipped = 0) {
      this.batchBusy = true
      let success = 0
      let skipped = preSkipped
      let failed = 0
      let expired = false
      const items = []
      try {
        for (const row of rows) {
          try {
            const result = await action(row)
            const data = result && result.data
            if (data && (data.unchanged === true || data.changed === false)) skipped++
            else success++
          } catch (e) {
            if (e && e.code === 401) {
              expired = true
              break
            }
            failed++
            items.push({ title: row.title, msg: (e && e.msg) || '操作失败' })
          }
        }
      } finally {
        this.batchBusy = false
      }
      await this.load()
      window.dispatchEvent(new Event('demand-updated'))
      if (expired) return this.$message.error('登录已过期，请重新登录后继续')
      if (failed) {
        this.batchResult = { label, success, skipped, failed, items }
        this.batchResultVisible = true
      } else {
        this.$message.success(
          `${label}完成：成功 ${success} 条${skipped ? `，跳过 ${skipped} 条` : ''}`
        )
      }
    },
    plain(v) {
      return new DOMParser().parseFromString(v || '', 'text/html').body.textContent || ''
    },
    date(v) {
      return v ? String(v).replace('T', ' ').substring(0, 16) : ''
    },
    tag(v) {
      return v === 'ACCEPTED' ? 'success' : v === 'REJECTED' ? 'info' : 'warning'
    }
  }
}
</script>
<style scoped>
.request-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  font-weight: 500;
  margin-bottom: 6px;
  overflow-wrap: anywhere;
}
.request-summary {
  min-width: 0;
  overflow-wrap: anywhere;
}
.demand-back {
  padding: 0;
  margin-top: 16px;
}
.form-heading {
  margin: 8px 0 0;
  font-size: 18px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
/* 与需求台账标题下 el-tabs 的可见留白保持一致，避免切换按钮紧贴标题。 */
.form-heading + .demand-status-tabs {
  margin-top: 14px;
}
.demand-batch-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 14px;
  margin: 0 0 12px;
  background: #f7f8fa;
  border: 1px solid #ebeef5;
  border-radius: 10px;
}
.demand-batch-bar .el-button {
  margin: 0;
}
.batch-failures {
  padding-left: 20px;
  line-height: 1.9;
  max-height: 220px;
  overflow: auto;
}
@media (max-width: 767px) {
  .demand-batch-bar {
    display: none;
  }
}
</style>
