<template>
  <section class="demand-page" v-loading="loading">
    <h1 class="demand-sr-title">需求台账</h1>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <template v-if="!selectedFormKey">
      <div class="demand-toolbar">
        <el-input
          v-model="formKeyword"
          class="toolbar-search"
          placeholder="搜索收集单"
          clearable
          prefix-icon="el-icon-search"
        /><el-button
          v-if="canLedger"
          icon="el-icon-download"
          :loading="reqExporting"
          @click="exportAllRequirements"
          >导出全部需求</el-button
        >
      </div>
      <form-overview
        :items="filteredForms"
        :loading="loading || reqFormsLoading"
        :action-text="canLedger ? '查看' : '查看公示'"
        :total-label="canLedger ? '需求' : '公示'"
        extra-label="公示"
        :show-pending="canManageLedger"
        empty-text="暂无收集单"
        @select="selectCollection"
      />
    </template>
    <template v-else>
      <el-button class="demand-back" type="text" icon="el-icon-back" @click="backToForms"
        >全部收集单</el-button
      >
      <h2 class="form-heading">{{ selectedFormName }}</h2>
      <el-tabs v-model="detailTab" class="ledger-tabs">
        <el-tab-pane label="已公示" name="publications">
          <div v-if="detailTab === 'publications'">
          <div class="demand-toolbar" :class="{ 'is-filter-open': pubFiltersOpen }">
            <div class="demand-toolbar-search">
              <el-input
                v-model="keyword"
                class="toolbar-search"
                placeholder="搜索需求标题或编号"
                clearable
                prefix-icon="el-icon-search"
              />
            </div>
            <div class="demand-filter-panel">
              <el-date-picker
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
                <el-button class="demand-mobile-only" @click="resetPublicationFilters"
                  >重置</el-button
                >
                <el-button class="demand-mobile-only" type="primary" @click="applyPublicationFilters"
                  >应用</el-button
                >
              </div>
            </div>
            <div class="demand-toolbar-actions">
              <el-button
                class="demand-mobile-only demand-filter-toggle"
                :class="{ 'is-open': pubFiltersOpen }"
                icon="el-icon-s-operation"
                :aria-expanded="pubFiltersOpen ? 'true' : 'false'"
                @click="pubFiltersOpen = !pubFiltersOpen"
                >筛选<span v-if="pubFilterCount" class="demand-filter-count">{{
                  pubFilterCount
                }}</span></el-button
              >
              <el-button
                icon="el-icon-download"
                aria-label="导出 Excel"
                :loading="exporting"
                @click="exportExcel"
                >{{ mobile ? '导出' : '导出 Excel' }}</el-button
              >
              <el-dropdown
                v-if="selectedCanManage"
                class="demand-mobile-only demand-toolbar-more"
                trigger="click"
                @command="handlePublicationMore"
              >
                <el-button icon="el-icon-more" circle aria-label="更多操作" />
                <el-dropdown-menu slot="dropdown">
                  <el-dropdown-item command="archive" icon="el-icon-box"
                    >归档本收集单</el-dropdown-item
                  >
                  <el-dropdown-item v-if="isGlobal" command="delete" icon="el-icon-delete"
                    >删除本收集单</el-dropdown-item
                  >
                </el-dropdown-menu>
              </el-dropdown>
            </div>
          </div>
          <div v-if="selectedCanManage" class="publication-manage">
            <el-switch v-model="showArchived" active-text="显示已归档" />
            <el-button
              class="demand-desktop-only"
              size="small"
              :loading="managing"
              @click="archiveSelected"
              >归档本收集单</el-button
            >
            <el-button
              v-if="isGlobal"
              class="demand-desktop-only"
              size="small"
              type="danger"
              plain
              :loading="managing"
              @click="deleteSelected"
              >删除本收集单</el-button
            >
          </div>
          <el-table
            class="demand-list-desktop demand-table-compact"
            :data="filtered"
            empty-text="暂无已发布公示"
            @row-click="open"
          >
            <el-table-column label="需求" :width="roomy ? 360 : null" min-width="140"
              ><template slot-scope="s"
                ><div class="request-title" :title="rowTitleTip(s.row)">
                  <span class="request-summary">{{ rowSummary(s.row) }}</span>
                  <el-tag v-if="s.row.unread" type="danger" size="mini">未读</el-tag>
                  <el-tag v-if="s.row.archived" type="info" size="mini">已归档</el-tag>
                  <el-tag v-if="s.row.mode === 'BRIEF'" size="mini" effect="plain">简要</el-tag>
                </div>
                <small class="demand-muted request-meta" :title="meta(s.row)">{{
                  meta(s.row)
                }}</small></template
              ></el-table-column
            ><el-table-column
              prop="submitterName"
              label="填报者"
              width="72"
              class-name="nowrap-cell"
            /><el-table-column
              prop="handlerName"
              label="经办人"
              width="82"
              class-name="nowrap-cell"
            /><el-table-column label="采纳结果" width="76"
              ><template slot-scope="s"
                ><el-tag size="small">{{ decisionText(s.row) }}</el-tag></template
              ></el-table-column
            ><el-table-column label="实施进度" width="72"
              ><template slot-scope="s">{{ progressText(s.row) }}</template></el-table-column
            ><el-table-column label="提报时间" width="116"
              ><template slot-scope="s">{{ date(s.row.createTime) }}</template></el-table-column
            ><el-table-column label="更新时间" width="116"
              ><template slot-scope="s">{{ date(s.row.updateTime) }}</template></el-table-column
            ><el-table-column v-if="wide" label="操作" width="72"
              ><template slot-scope="s"
                ><el-button type="text" @click.stop="open(s.row)">{{
                  actionText(s.row)
                }}</el-button></template
              ></el-table-column
            ><el-table-column v-if="roomy" :min-width="1" />
          </el-table>
          <div class="demand-list-mobile">
            <article
              v-for="row in filtered"
              :key="row.id"
              class="demand-card demand-card-compact demand-card-clickable"
              @click="open(row)"
            >
              <div class="demand-card-body">
                <div class="demand-card-title-row">
                  <h3 class="demand-card-title">{{ rowSummary(row) }}</h3>
                  <el-tag v-if="row.unread" type="danger" size="mini">未读</el-tag>
                  <el-tag v-if="row.archived" type="info" size="mini">已归档</el-tag>
                  <el-tag v-if="row.mode === 'BRIEF'" size="mini" effect="plain">简要</el-tag>
                </div>
                <p class="demand-card-kicker">{{ row.requestNo }}</p>
                <p class="demand-card-line">
                  {{ row.submitterName }} · {{ row.handlerName || '待分派' }}
                </p>
                <p class="demand-card-time">
                  提报 {{ date(row.createTime) }} · 更新 {{ date(row.updateTime) }}
                </p>
                <div class="demand-tags demand-card-tags">
                  <el-tag size="small">{{ decisionText(row) }}</el-tag
                  ><el-tag v-if="row.progress && row.progress !== 'NONE'" type="info" size="small">{{
                    progressText(row)
                  }}</el-tag>
                </div>
              </div>
              <div class="demand-card-actions">
                <div class="demand-card-actions-main">
                  <el-button size="mini" class="demand-card-action is-primary" @click.stop="open(row)"
                    >{{ actionText(row) }}</el-button
                  >
                </div>
              </div>
            </article>
            <el-empty v-if="!loading && !filtered.length" description="暂无已发布公示" />
          </div>
          </div>
      </el-tab-pane>
            <el-tab-pane v-if="canLedger" label="全部需求" name="requirements">
          <div v-if="detailTab === 'requirements'">
          <el-radio-group
            v-model="reqStatus"
            size="small"
            class="demand-status-tabs"
            @change="searchRequirements"
            ><el-radio-button label="all">全部</el-radio-button
            ><el-radio-button label="open">未完结</el-radio-button
            ><el-radio-button label="closed">已完结</el-radio-button></el-radio-group
          >
          <div class="demand-toolbar" :class="{ 'is-filter-open': reqFiltersOpen }">
            <div class="demand-toolbar-search">
              <el-input
                v-model="reqKeyword"
                class="toolbar-search"
                placeholder="搜索需求"
                clearable
                prefix-icon="el-icon-search"
                @keyup.enter.native="searchRequirements"
              />
              <el-button
                class="demand-mobile-only toolbar-search-submit"
                type="primary"
                icon="el-icon-search"
                @click="searchRequirements"
                >搜索</el-button
              >
            </div>
            <div class="demand-filter-panel">
              <el-select
                v-if="!selectedFormCollectOnly"
                v-model="reqDecision"
                class="toolbar-select"
                clearable
                placeholder="采纳结果"
                @change="searchRequirements"
                ><el-option v-for="(label, key) in decisions" :key="key" :label="label" :value="key" /></el-select
              ><el-select
                v-if="!selectedFormCollectOnly"
                v-model="reqProgress"
                class="toolbar-select"
                clearable
                placeholder="实施进度"
                @change="searchRequirements"
                ><el-option
                  v-for="(label, key) in implementationProgresses"
                  :key="key"
                  :label="label"
                  :value="key" /></el-select
              ><el-select
                v-if="selectedFormDue"
                v-model="reqDueStatus"
                class="toolbar-select"
                clearable
                placeholder="处理时限"
                @change="searchRequirements"
                ><el-option label="正常" value="NORMAL" /><el-option label="临期" value="DUE_SOON" /><el-option
                  label="超期"
                  value="OVERDUE" /><el-option label="未设置" value="NONE" /></el-select
              ><el-date-picker
                v-model="reqRange"
                class="toolbar-date"
                type="daterange"
                value-format="yyyy-MM-dd"
                range-separator="至"
                start-placeholder="提报开始"
                end-placeholder="提报结束"
                unlink-panels
              />
              <div class="demand-filter-panel-actions">
                <el-button class="demand-mobile-only" @click="resetReqFilters">重置</el-button>
                <el-button class="demand-mobile-only" type="primary" @click="applyReqFilters"
                  >应用</el-button
                >
              </div>
              <el-button
                class="demand-desktop-only"
                type="primary"
                icon="el-icon-search"
                @click="searchRequirements"
                >查询</el-button
              >
              <el-button class="demand-desktop-only" @click="resetRequirements">重置</el-button>
            </div>
            <div class="demand-toolbar-actions">
              <el-button
                class="demand-mobile-only demand-filter-toggle"
                :class="{ 'is-open': reqFiltersOpen }"
                icon="el-icon-s-operation"
                :aria-expanded="reqFiltersOpen ? 'true' : 'false'"
                @click="reqFiltersOpen = !reqFiltersOpen"
                >筛选<span v-if="reqFilterCount" class="demand-filter-count">{{
                  reqFilterCount
                }}</span></el-button
              >
              <el-button
                icon="el-icon-download"
                aria-label="导出本收集单"
                :loading="reqExporting"
                @click="exportRequirements"
                >{{ mobile ? '导出' : '导出本收集单' }}</el-button
              >
              <template v-if="selectedFormManage">
                <el-button class="demand-desktop-only" icon="el-icon-plus" @click="openReqEntry"
                  >录入</el-button
                >
                <el-button class="demand-desktop-only" icon="el-icon-upload2" @click="openReqImport"
                  >批量导入</el-button
                >
                <el-button
                  class="demand-desktop-only"
                  icon="el-icon-setting"
                  @click="openReqColumns"
                  >显示列设置</el-button
                >
                <el-dropdown
                  class="demand-mobile-only demand-toolbar-more"
                  trigger="click"
                  @command="handleReqMore"
                >
                  <el-button icon="el-icon-more" circle aria-label="更多操作" />
                  <el-dropdown-menu slot="dropdown">
                    <el-dropdown-item command="entry" icon="el-icon-plus">录入</el-dropdown-item>
                    <el-dropdown-item command="import" icon="el-icon-upload2"
                      >批量导入</el-dropdown-item
                    >
                    <el-dropdown-item command="columns" icon="el-icon-setting"
                      >显示列设置</el-dropdown-item
                    >
                  </el-dropdown-menu>
                </el-dropdown>
              </template>
            </div>
          </div>
          <el-table
            v-loading="reqLoading"
            class="demand-list-desktop demand-table-compact"
            :data="reqRows"
            empty-text="暂无需求"
            @row-click="openRequirement"
          >
            <el-table-column :label="reqTitleLabel" :width="roomy ? 340 : null" min-width="150"
              ><template slot-scope="s"
                ><div class="request-title" :title="rowTitleTip(s.row)">
                  <span class="request-summary">{{ rowSummary(s.row) }}</span>
                  <el-tag v-if="s.row.collectOnly && s.row.unread" type="danger" size="mini">未读</el-tag>
                  <template v-if="s.row.collectOnly"
                    ><el-tag type="info" size="mini">只收集</el-tag></template
                  >
                  <template v-else
                    ><el-tag v-if="s.row.approvalStatus === 'PENDING'" type="warning" size="mini"
                      >待审批</el-tag
                    ><el-tag v-else-if="s.row.approvalStatus === 'REJECTED'" type="danger" size="mini"
                      >已驳回</el-tag
                    ><el-tag v-else-if="s.row.publicationPublished" type="success" size="mini"
                      >已公示</el-tag
                    ><el-tag v-else-if="s.row.publicationArchived" type="info" size="mini"
                      >已归档</el-tag
                    ><el-tag v-else-if="s.row.publicationSkipped" type="info" size="mini"
                      >不公示</el-tag
                    ><el-tag
                      v-else-if="s.row.decision !== 'REJECTED' && s.row.progress !== 'COMPLETED'"
                      type="warning"
                      size="mini"
                      >待公示</el-tag
                    ><el-tag v-if="s.row.followupPending" type="warning" size="mini">追问</el-tag
                    ><el-tag v-if="s.row.extensionPending" type="info" size="mini">延期待审</el-tag
                    ><el-tag v-if="s.row.dueStatus === 'OVERDUE'" type="danger" size="mini">超期</el-tag
                    ><el-tag v-else-if="s.row.dueStatus === 'DUE_SOON'" type="warning" size="mini"
                      >临期</el-tag
                    ></template
                  >
                </div>
                <small class="demand-muted request-meta">{{ s.row.requestNo }}</small></template
              ></el-table-column
            >
            <el-table-column
              v-for="col in reqColumns"
              v-if="col.key !== 'title'"
              :key="col.key"
              :prop="reqColumnProp(col.key)"
              :label="col.label"
              :width="reqColumnWidth(col.key)"
              :min-width="col.type === 'FIELD' ? 120 : null"
              :class-name="['decision', 'progress', 'submitterName', 'handlerName'].includes(col.key) ? 'nowrap-cell' : null"
              show-overflow-tooltip
              ><template slot-scope="s"
                ><template v-if="col.type === 'FIELD'">{{ reqFieldValue(s.row, col.key) }}</template
                ><template v-else-if="col.key === 'dueAt'"
                  ><span v-if="s.row.dueAt">{{ date(s.row.dueAt) }}</span
                  ><span v-else class="demand-muted">—</span
                  ><el-tag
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
                  ><el-tag v-else :type="decisionTag(s.row.decision)" size="small">{{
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
            <el-table-column label="操作" width="110"
              ><template slot-scope="s"
                ><el-button type="text" @click.stop="openRequirement(s.row)">查看</el-button
                ><el-button
                  v-if="s.row.canManage && isGlobal"
                  type="text"
                  class="danger-text"
                  @click.stop="deleteRequirement(s.row)"
                  >删除</el-button
                ></template
              ></el-table-column
            >
            <el-table-column v-if="roomy" :min-width="1" />
          </el-table>
          <div class="demand-list-mobile">
            <article
              v-for="row in reqRows"
              :key="row.id"
              class="demand-card demand-card-compact demand-card-clickable"
              @click="openRequirement(row)"
            >
              <div class="demand-card-body">
                <div class="demand-card-title-row">
                  <h3 class="demand-card-title">{{ rowSummary(row) }}</h3>
                  <el-tag v-if="row.collectOnly && row.unread" type="danger" size="mini">未读</el-tag>
                  <el-tag v-if="row.collectOnly" type="info" size="mini">只收集</el-tag>
                  <el-tag v-else-if="row.approvalStatus === 'PENDING'" type="warning" size="mini"
                    >待审批</el-tag
                  >
                  <el-tag v-else-if="row.approvalStatus === 'REJECTED'" type="danger" size="mini"
                    >已驳回</el-tag
                  >
                  <el-tag v-else-if="row.publicationPublished" type="success" size="mini"
                    >已公示</el-tag
                  >
                  <el-tag v-if="row.followupPending" type="warning" size="mini">追问</el-tag>
                </div>
                <p class="demand-card-kicker">{{ row.requestNo }}</p>
                <p class="demand-card-line">{{ plain(row.formName) }} · {{ row.submitterName }}</p>
                <p class="demand-card-line">
                  {{ row.departmentText || '—' }} · {{ row.handlerName || '待分派' }}
                </p>
                <p class="demand-card-time">提报 {{ date(row.createTime) }}</p>
                <div class="demand-tags demand-card-tags">
                  <el-tag size="small">{{
                    row.collectOnly
                      ? '只收集'
                      : row.approvalStatus === 'REJECTED'
                        ? '已驳回'
                        : decisions[row.decision]
                  }}</el-tag>
                  <el-tag v-if="row.dueStatus === 'OVERDUE'" type="danger" size="small">超期</el-tag>
                  <el-tag v-else-if="row.dueStatus === 'DUE_SOON'" type="warning" size="small"
                    >临期</el-tag
                  >
                </div>
              </div>
              <div class="demand-card-actions">
                <div class="demand-card-actions-main">
                  <el-button
                    size="mini"
                    class="demand-card-action is-primary"
                    @click.stop="openRequirement(row)"
                    >查看</el-button
                  >
                  <el-button
                    v-if="row.canManage && isGlobal"
                    size="mini"
                    type="text"
                    class="danger-text"
                    @click.stop="deleteRequirement(row)"
                    >删除</el-button
                  >
                </div>
              </div>
            </article>
            <el-empty v-if="!reqLoading && !reqRows.length" description="暂无需求" />
          </div>
          <el-pagination
            v-if="reqTotal > reqSize"
            class="ledger-pagination"
            background
            layout="prev, pager, next"
            :current-page="reqPage"
            :page-size="reqSize"
            :total="reqTotal"
            @current-change="changeReqPage"
          />
          </div>
      </el-tab-pane>
      </el-tabs>
    </template>
    <el-drawer
      :visible.sync="visible"
      title="简要公示"
      :size="mobile ? '100%' : '680px'"
      custom-class="demand-detail-drawer"
      ><div v-if="detail">
        <el-alert
          v-if="detail.archived"
          title="该公示已归档，员工端不再展示；可恢复后重新公开。"
          type="info"
          :closable="false"
        />
        <h2>{{ detail.title }}</h2>
        <p v-if="detail.formName" class="demand-muted">收集单：{{ plain(detail.formName) }}</p>
        <p class="demand-preline">{{ detail.summary }}</p>
        <el-divider />
        <p class="demand-preline publication-content">{{ detail.content }}</p>
        <div v-if="detail.canManage" class="publication-actions">
          <el-button :loading="managing" @click="toggleArchive">{{
            detail.archived ? '恢复公示' : '归档公示'
          }}</el-button>
          <el-button
            v-if="isGlobal"
            type="danger"
            plain
            :loading="managing"
            @click="removePublication"
            >删除公示</el-button
          >
        </div>
      </div></el-drawer
    >
    <demand-detail
      ref="ticketDetail"
      @updated="refreshAfterDetail"
      @read="onRequirementRead"
    />
    <demand-entry-dialog ref="reqEntry" @created="afterReqEntry" @view="afterReqEntry" />
    <demand-import-dialog ref="reqImport" @imported="afterReqImport" />
    <demand-column-config ref="reqColumns" @saved="afterReqColumnSaved" />
  </section>
</template>
<script>
import {
  publications,
  publicationDetail,
  markRead,
  exportPublications,
  archivePublication,
  deletePublication,
  listRequests,
  requestSummary,
  listForms,
  exportRequests,
  formInfo,
  deleteRequest
} from '@/api/demand'
import {
  decisions,
  progresses,
  implementationProgresses,
  demandState,
  refreshDemand
} from '@/utils/demand'
import FormOverview from './components/FormOverview'
import DemandDetail from './components/DemandDetail'
import DemandEntryDialog from './components/DemandEntryDialog'
import DemandImportDialog from './components/DemandImportDialog'
import DemandColumnConfig from './components/DemandColumnConfig'
import exportMixin from './exportMixin'
const DEFAULT_REQ_COLUMNS = [
  { key: 'title', label: '需求', type: 'SYSTEM', sort: 0 },
  { key: 'submitterName', label: '填报者', type: 'SYSTEM', sort: 1 },
  { key: 'handlerName', label: '经办人', type: 'SYSTEM', sort: 2 },
  { key: 'decision', label: '采纳结果', type: 'SYSTEM', sort: 3 },
  { key: 'progress', label: '实施进度', type: 'SYSTEM', sort: 4 },
  { key: 'createTime', label: '提报时间', type: 'SYSTEM', sort: 5 },
  { key: 'replyTime', label: '回复时间', type: 'SYSTEM', sort: 6 }
]
const defaultReqColumns = () => DEFAULT_REQ_COLUMNS.map((item) => ({ ...item }))
export default {
  name: 'DemandPublications',
  components: {
    FormOverview,
    DemandDetail,
    DemandEntryDialog,
    DemandImportDialog,
    DemandColumnConfig
  },
  mixins: [exportMixin],
  data() {
    return {
      detailTab: 'publications',
      rows: [],
      keyword: '',
      submitRange: [],
      formKeyword: '',
      loading: false,
      error: '',
      visible: false,
      detail: null,
      mobile: window.innerWidth < 768,
      pubFiltersOpen: false,
      reqFiltersOpen: false,
      wide: window.innerWidth >= 1200,
      roomy: window.innerWidth >= 1440,
      showArchived: false,
      managing: false,
      decisions,
      progresses,
      implementationProgresses,
      selectedFormKey: '',
      selectedFormName: '',
      selectedFormManage: false,
      selectedFormHandle: false,
      selectedFormCollectOnly: false,
      reqRows: [],
      reqTotal: 0,
      reqPage: 1,
      reqSize: 20,
      reqLoading: false,
      reqKeyword: '',
      reqStatus: 'all',
      reqDecision: '',
      reqProgress: '',
      reqDueStatus: '',
      reqRange: [],
      reqForms: [],
      allForms: [],
      reqFormsLoading: false,
      reqColumns: [],
      reqColumnCache: {},
      reqExporting: false,
      reqDeleting: false
    }
  },
  computed: {
    reqTitleLabel() {
      const column = this.reqColumns.find((col) => col.key === 'title')
      return (column && column.label) || '需求'
    },
    canLedger() {
      return !!demandState.ledger
    },
    canManageLedger() {
      return !!demandState.manage || !!demandState.global
    },
    isGlobal() {
      return !!demandState.global
    },
    selectedCanManage() {
      return (
        this.selectedFormManage ||
        this.rows.some((row) => row.formKey === this.selectedFormKey && row.canManage)
      )
    },
    publicationForms() {
      const groups = new Map()
      this.rows
        .filter((row) => !row.archived)
        .forEach((row) => {
          const key = row.formKey || ''
          const group = groups.get(key) || {
            formKey: key,
            formName: row.formName || '未命名收集单',
            pubTotal: 0,
            pubUnread: 0,
            lastUpdate: ''
          }
          group.pubTotal += 1
          if (row.unread) group.pubUnread += 1
          if (row.updateTime && String(row.updateTime) > String(group.lastUpdate))
            group.lastUpdate = row.updateTime
          groups.set(key, group)
        })
      return groups
    },
    collectionCards() {
      const map = new Map()
      const ensure = (key, name) => {
        if (!map.has(key)) {
          map.set(key, {
            formKey: key,
            formName: name || '未命名收集单',
            pubTotal: 0,
            pubUnread: 0,
            demandTotal: 0,
            demandUnread: 0,
            demandPending: 0,
            canManage: false,
            canHandle: false,
            collectOnly: false,
            lastUpdate: ''
          })
        }
        return map.get(key)
      }
      this.publicationForms.forEach((group) => {
        const card = ensure(group.formKey, group.formName)
        card.pubTotal = group.pubTotal
        card.pubUnread = group.pubUnread
        if (String(group.lastUpdate) > String(card.lastUpdate)) card.lastUpdate = group.lastUpdate
      })
      if (this.canLedger) {
        this.reqForms.forEach((form) => {
          const card = ensure(form.formKey, form.formName)
          card.demandTotal = Number(form.total) || 0
          card.demandUnread = Number(form.unread) || 0
          card.demandPending = Number(form.pending) || 0
          card.canManage = !!form.canManage
          card.canHandle = !!form.canHandle
          card.collectOnly = !!form.collectOnly
          if (String(form.lastUpdate) > String(card.lastUpdate)) card.lastUpdate = form.lastUpdate
        })
        this.allForms.forEach((form) => {
          const card = map.get(form.formKey)
          if (card) {
            card.canManage = card.canManage || !!form.canManage
            card.canHandle = card.canHandle || !!form.canHandle
            card.collectOnly = card.collectOnly || !!form.collectOnly
          } else if (form.canManage) {
            const created = ensure(form.formKey, form.formName)
            created.canManage = true
            created.canHandle = !!form.canHandle
            created.collectOnly = !!form.collectOnly
          }
        })
      }
      return Array.from(map.values())
        .filter((card) => card.pubTotal > 0 || card.demandTotal > 0 || card.canManage)
        .map((card) => ({
          ...card,
          total: this.canLedger ? card.demandTotal : card.pubTotal,
          unread: this.canLedger ? card.demandUnread : card.pubUnread,
          pending: this.canLedger ? card.demandPending : 0,
          extraTotal: this.canLedger ? card.pubTotal : 0
        }))
        .sort((a, b) => String(b.lastUpdate).localeCompare(String(a.lastUpdate)))
    },
    filteredForms() {
      const keyword = this.formKeyword.trim()
      if (!keyword) return this.collectionCards
      return this.collectionCards.filter((form) => this.plain(form.formName).includes(keyword))
    },
    filtered() {
      const start = this.submitRange[0]
      const end = this.submitRange[1]
      const keyword = this.keyword.trim()
      return this.rows.filter((r) => {
        const day = String(r.createTime || '').substring(0, 10)
        return (
          r.formKey === this.selectedFormKey &&
          (this.showArchived || !r.archived) &&
          (!keyword ||
            String(r.title || '').includes(keyword) ||
            String(r.overview || '').includes(keyword) ||
            String(r.requestNo || '').includes(keyword)) &&
          (!start || day >= start) &&
          (!end || day <= end)
        )
      })
    },
    selectedFormDue() {
      return this.selectedFormHandle || this.selectedFormManage || !!demandState.global
    },
    pubFilterCount() {
      return this.submitRange && this.submitRange.length ? 1 : 0
    },
    reqFilterCount() {
      let count = 0
      if (this.reqDecision) count++
      if (this.reqProgress) count++
      if (this.reqDueStatus) count++
      if (this.reqRange && this.reqRange.length) count++
      return count
    }
  },
  watch: {
    detailTab(value) {
      if (value === 'requirements') this.loadRequirementView()
      this.syncRoute()
    }
  },
  async created() {
    try {
      await refreshDemand()
    } catch (e) {
      /* 能力接口不可用时按无查看授权展示已公示 */
    }
    await this.load()
    if (this.canLedger) await this.loadReqForms()
    if (this.canManageLedger) await this.loadAllForms()
    await this.openRouteTarget()
    window.addEventListener('resize', this.resize)
  },
  async mounted() {
    if (this.$route.query.id) {
      try {
        await this.openById(this.$route.query.id)
      } catch (e) {
        this.error = e.msg || '公示不存在或已归档。'
      }
    }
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
    async load() {
      this.loading = true
      try {
        this.rows = (await publications(true)).data || []
      } catch (e) {
        this.error = e.msg || '无法加载公示，请重试。'
      } finally {
        this.loading = false
      }
    },
    refreshAfterDetail() {
      this.load()
      if (this.canLedger) this.loadReqForms()
      if (this.selectedFormKey && this.detailTab === 'requirements') this.loadRequirements()
    },
    loadRequirementView() {
      if (this.selectedFormKey) this.loadRequirements()
    },
    async loadReqForms() {
      if (!this.canLedger) return
      this.reqFormsLoading = true
      this.error = ''
      try {
        this.reqForms = (await requestSummary({ scope: 'ledger' })).data || []
      } catch (e) {
        this.error = e.msg || '需求台账加载失败，请重试。'
        this.reqForms = []
      } finally {
        this.reqFormsLoading = false
      }
    },
    async loadAllForms() {
      if (!this.canManageLedger) return
      try {
        this.allForms = (await listForms()).data || []
      } catch (e) {
        this.allForms = []
      }
    },
    async loadRequirements() {
      if (!this.canLedger || !this.selectedFormKey) return
      this.reqLoading = true
      this.error = ''
      try {
        const page = await listRequests({
          scope: 'ledger',
          status: this.reqStatus,
          keyword: this.reqKeyword,
          decision: this.reqDecision,
          progress: this.reqProgress,
          dueStatus: this.reqDueStatus,
          formKey: this.selectedFormKey,
          submitStart: this.reqRange[0] || '',
          submitEnd: this.reqRange[1] || '',
          page: this.reqPage,
          size: this.reqSize
        })
        this.reqRows = (page.data && page.data.rows) || []
        this.reqTotal = (page.data && page.data.total) || 0
        this.fetchReqColumns()
      } catch (e) {
        this.error = e.msg || '需求台账加载失败，请重试。'
        this.reqRows = []
        this.reqTotal = 0
      } finally {
        this.reqLoading = false
      }
    },
    selectCollection(item, preferredTab) {
      if (!item || !item.formKey) return
      this.selectedFormKey = item.formKey
      this.selectedFormName = this.plain(item.formName)
      this.selectedFormManage = !!item.canManage || !!demandState.global
      this.selectedFormHandle = !!item.canHandle || !!demandState.global
      this.selectedFormCollectOnly = !!item.collectOnly
      this.keyword = ''
      this.submitRange = []
      this.showArchived = false
      this.reqColumns = []
      this.resetReqQuery()
      const wanted = preferredTab || this.$route.query.tab
      const resolved =
        wanted ||
        (this.canLedger && (item.demandTotal > 0 || item.pubTotal === 0)
          ? 'requirements'
          : 'publications')
      const previousTab = this.detailTab
      this.detailTab =
        this.canLedger && resolved !== 'publications' ? 'requirements' : 'publications'
      this.syncRoute()
      if (this.detailTab === 'requirements' && previousTab === 'requirements')
        this.loadRequirements()
    },
    backToForms() {
      this.selectedFormKey = ''
      this.selectedFormName = ''
      this.selectedFormManage = false
      this.selectedFormHandle = false
      this.selectedFormCollectOnly = false
      this.reqColumns = []
      this.keyword = ''
      this.submitRange = []
      this.showArchived = false
      this.resetReqQuery()
      this.detailTab = 'publications'
      this.syncRoute()
      if (this.canLedger) this.loadReqForms()
    },
    syncRoute() {
      const query = { ...this.$route.query }
      delete query.id
      if (this.selectedFormKey) {
        query.form = this.selectedFormKey
        query.tab = this.detailTab
      } else {
        delete query.form
        delete query.tab
      }
      this.$router.replace({ path: this.$route.path, query }).catch(() => {})
    },
    resetReqQuery() {
      this.reqKeyword = ''
      this.reqDecision = ''
      this.reqProgress = ''
      this.reqDueStatus = ''
      this.reqRange = []
      this.reqStatus = 'all'
      this.reqPage = 1
    },
    resetRequirements() {
      this.resetReqQuery()
      this.loadRequirements()
    },
    applyPublicationFilters() {
      this.pubFiltersOpen = false
    },
    resetPublicationFilters() {
      this.keyword = ''
      this.submitRange = []
      this.pubFiltersOpen = false
    },
    handlePublicationMore(command) {
      if (command === 'archive') this.archiveSelected()
      if (command === 'delete') this.deleteSelected()
    },
    applyReqFilters() {
      this.reqFiltersOpen = false
      this.searchRequirements()
    },
    resetReqFilters() {
      this.reqFiltersOpen = false
      this.resetRequirements()
    },
    handleReqMore(command) {
      if (command === 'entry') this.openReqEntry()
      if (command === 'import') this.openReqImport()
      if (command === 'columns') this.openReqColumns()
    },
    searchRequirements() {
      this.reqPage = 1
      this.loadRequirements()
    },
    changeReqPage(page) {
      this.reqPage = page
      this.loadRequirements()
    },
    async fetchReqColumns() {
      if (!this.selectedFormKey) return
      if (this.reqColumnCache[this.selectedFormKey]) {
        this.reqColumns = this.reqColumnCache[this.selectedFormKey]
        return
      }
      try {
        // 经办与查看授权用户没有列配置管理权限，改读对本人可见的表单元数据。
        const res = await formInfo(this.selectedFormKey, { silent: true })
        const configured = (res && res.data && res.data.columnConfig) || []
        const columns = configured.length ? configured : defaultReqColumns()
        this.reqColumnCache[this.selectedFormKey] = columns
        this.reqColumns = columns
      } catch (e) {
        this.reqColumns = defaultReqColumns()
      }
    },
    reqColumnProp(key) {
      return ['department', 'createTime', 'replyTime'].includes(key) ? null : key
    },
    reqColumnWidth(key) {
      if (key === 'submitterName' || key === 'handlerName') return 82
      if (key === 'dueAt') return 150
      if (key === 'decision') return 76
      if (key === 'progress') return 72
      if (key === 'createTime' || key === 'replyTime') return 116
      if (key === 'requestNo') return 170
      if (key === 'department') return 150
      return null
    },
    reqFieldValue(row, key) {
      const values = row.fieldValues || {}
      return values[key] || ''
    },
    openRequirement(row) {
      if (this.$refs.ticketDetail) this.$refs.ticketDetail.open(row.id)
    },
    onRequirementRead(id) {
      const row = this.reqRows.find((item) => item.id === id)
      if (row) row.unread = false
    },
    async deleteRequirement(row) {
      if (!row.canManage || !this.isGlobal) return
      try {
        await this.$confirm(
          `删除后，需求「${row.title}」的消息、已读和公示将不可恢复；原答卷仍保留在原表单数据中。确认删除？`,
          '删除需求',
          { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' }
        )
      } catch (e) {
        return
      }
      this.reqDeleting = true
      try {
        await deleteRequest(row.id, { revision: row.revision })
        this.$message.success('需求已删除')
        await this.loadRequirements()
        await this.loadReqForms()
        window.dispatchEvent(new Event('demand-updated'))
      } catch (e) {
        if (e && e.code === 409) await this.loadRequirements()
      } finally {
        this.reqDeleting = false
      }
    },
    openReqEntry() {
      if (!this.selectedFormKey || !this.selectedFormManage) return
      this.$refs.reqEntry.open(this.selectedFormKey, this.selectedFormName)
    },
    openReqImport() {
      if (!this.selectedFormKey || !this.selectedFormManage) return
      this.$refs.reqImport.open(this.selectedFormKey, this.selectedFormName)
    },
    openReqColumns() {
      if (!this.selectedFormManage) return
      if (this.$refs.reqColumns) this.$refs.reqColumns.open(this.selectedFormKey, this.selectedFormName)
    },
    afterReqEntry(id) {
      this.loadRequirements()
      this.loadReqForms()
      if (id && this.$refs.ticketDetail) this.$refs.ticketDetail.open(id)
    },
    afterReqImport() {
      this.loadRequirements()
      this.loadReqForms()
    },
    afterReqColumnSaved() {
      this.$delete(this.reqColumnCache, this.selectedFormKey)
      this.fetchReqColumns()
      this.loadRequirements()
    },
    async openRouteTarget() {
      const formKey = String(this.$route.query.form || '')
      if (!formKey) return
      const tab = String(this.$route.query.tab || '')
      const card = this.collectionCards.find((item) => item.formKey === formKey)
      if (!card) {
        if (!this.canLedger) return
        this.selectCollection(
          { formKey, formName: '', canManage: false, canHandle: false, collectOnly: false },
          tab || 'requirements'
        )
        return
      }
      this.selectCollection(card, tab)
    },
    exportRequirements() {
      return this.doExportRequirements(this.selectedFormKey, '需求台账')
    },
    exportAllRequirements() {
      return this.doExportRequirements('', '需求台账全部')
    },
    doExportRequirements(formKey, name) {
      if (this.reqExporting) return
      this.reqExporting = true
      this.saveExport(
        () =>
          exportRequests({
            scope: 'ledger',
            status: this.reqStatus,
            keyword: this.reqKeyword,
            decision: this.reqDecision,
            progress: this.reqProgress,
            dueStatus: this.reqDueStatus,
            formKey,
            submitStart: this.reqRange[0] || '',
            submitEnd: this.reqRange[1] || ''
          }),
        name
      ).finally(() => {
        this.reqExporting = false
      })
    },
    decisionTag(value) {
      return value === 'ACCEPTED' ? 'success' : value === 'REJECTED' ? 'info' : 'warning'
    },
    async open(row) {
      if (row.mode === 'BRIEF') {
        this.detail = (await publicationDetail(row.id)).data
        this.visible = true
      } else {
        const demandId = row.demandId || (await publicationDetail(row.id)).data.demandId
        if (this.$refs.ticketDetail) this.$refs.ticketDetail.open(demandId)
      }
      await markRead({ type: 'PUBLICATION', id: row.id, version: row.version })
      row.unread = false
      window.dispatchEvent(new Event('demand-updated'))
    },
    async openById(id) {
      const data = (await publicationDetail(id)).data
      if (data.mode === 'BRIEF') {
        this.detail = data
        this.visible = true
      } else if (this.$refs.ticketDetail) {
        this.$refs.ticketDetail.open(data.demandId)
      }
      await markRead({ type: 'PUBLICATION', id, version: data.version })
      window.dispatchEvent(new Event('demand-updated'))
    },
    async toggleArchive() {
      if (!this.detail) return
      const archived = !this.detail.archived
      await this.$confirm(
        archived
          ? '归档后员工端不再展示该公示，可在“显示已归档”中恢复。'
          : '恢复后员工端将重新展示该公示。',
        archived ? '归档公示' : '恢复公示',
        { type: 'warning' }
      )
      this.managing = true
      try {
        await archivePublication(this.detail.id, { archived, version: this.detail.version })
        this.$message.success(archived ? '公示已归档' : '公示已恢复')
        this.visible = false
        await this.load()
        window.dispatchEvent(new Event('demand-updated'))
      } finally {
        this.managing = false
      }
    },
    async removePublication() {
      if (!this.detail || !this.isGlobal) return
      await this.$confirm(
        `确认删除公示「${this.detail.title}」？删除后不可恢复，需求保留并可重新发布。`,
        '删除公示',
        { type: 'warning', confirmButtonText: '删除' }
      )
      this.managing = true
      try {
        await deletePublication(this.detail.id, { version: this.detail.version })
        this.$message.success('公示已删除')
        this.visible = false
        await this.load()
        window.dispatchEvent(new Event('demand-updated'))
      } finally {
        this.managing = false
      }
    },
    archiveSelected() {
      const targets = this.rows.filter((row) => row.formKey === this.selectedFormKey && !row.archived)
      if (!targets.length) return this.$message.info('暂无可归档的公示')
      return this.batchPublication(targets, '归档', (row) =>
        archivePublication(row.id, { archived: true, version: row.version })
      )
    },
    deleteSelected() {
      if (!this.isGlobal) return
      const targets = this.rows.filter((row) => row.formKey === this.selectedFormKey)
      if (!targets.length) return this.$message.info('暂无公示')
      return this.batchPublication(targets, '删除', (row) =>
        deletePublication(row.id, { version: row.version })
      )
    },
    async batchPublication(targets, action, run) {
      await this.$confirm(
        `确认${action}「${this.selectedFormName}」的 ${targets.length} 条公示？${
          action === '删除' ? '删除后不可恢复，需求保留。' : '归档后员工端不再展示，可恢复。'
        }`,
        `${action}公示`,
        { type: 'warning', confirmButtonText: action }
      )
      this.managing = true
      let updated = 0
      const failed = []
      try {
        for (const row of targets) {
          try {
            await run(row)
            updated += 1
          } catch (e) {
            failed.push(this.plain(row.title))
          }
        }
      } finally {
        this.managing = false
      }
      if (updated) this.$message.success(`已${action} ${updated} 条公示`)
      if (failed.length)
        this.$message.warning(
          `${failed.length} 条未${action}：${failed.slice(0, 3).join('、')}${failed.length > 3 ? ' 等' : ''}`
        )
      await this.load()
      window.dispatchEvent(new Event('demand-updated'))
    },
    decisionText(row) {
      if (!row) return ''
      if (row.approvalStatus === 'REJECTED') return '已驳回'
      return decisions[row.decision] || '待处理'
    },
    progressText(row) {
      if (!row || row.progress === 'NONE') return '—'
      return progresses[row.progress] || '—'
    },
    actionText(row) {
      return row.mode === 'BRIEF' ? '查看公示' : '查看工单'
    },
    plain(value) {
      return new DOMParser().parseFromString(value || '', 'text/html').body.textContent || ''
    },
    meta(row) {
      return `${row.requestNo || ''} · ${this.plain(row.formName)}`
    },
    rowSummary(row) {
      if (!row) return ''
      if (row.mode === 'BRIEF' && row.title) return row.title
      return row.overview || row.title || ''
    },
    rowTitleTip(row) {
      const parts = [row && row.overview, row && row.title].filter(Boolean)
      return parts.length > 1 && parts[0] !== parts[1] ? parts.join(' · ') : parts[0] || ''
    },
    exportExcel() {
      return this.saveExport(
        () =>
          exportPublications({
            formKey: this.selectedFormKey,
            keyword: this.keyword,
            submitStart: this.submitRange[0] || '',
            submitEnd: this.submitRange[1] || ''
          }),
        '需求台账'
      )
    },
    date(value) {
      return value ? String(value).replace('T', ' ').substring(0, 16) : ''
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
.publication-content {
  line-height: 1.9;
}
.publication-manage {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin: 0 0 12px;
}
.publication-actions {
  display: flex;
  gap: 12px;
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid #ebeef5;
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
.ledger-toolbar {
  flex-wrap: wrap;
}
.ledger-form-select {
  width: 220px;
}
.ledger-keyword {
  width: 200px;
}
.ledger-pagination {
  margin-top: 16px;
  text-align: right;
}
@media (max-width: 767px) {
  .ledger-form-select,
  .ledger-keyword {
    width: 100%;
  }
  .publication-manage {
    margin: -4px 0 12px;
    gap: 10px;
  }
}
</style>
