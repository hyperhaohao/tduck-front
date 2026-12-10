<template>
  <section class="demand-page" v-loading="loading">
    <div class="demand-title-row">
      <div>
        <h1>需求台账</h1>
        <p class="demand-subtitle">
          {{
            tab === 'requirements'
              ? '按授权查看本部门或全部需求；台账只读，处理仍在待我处理与单据管理中进行。'
              : selectedFormKey
                ? '该收集单已公示工单的完整填报内容、采纳结果与公开进展。'
                : '按收集单查看已公示工单的完整填报内容与公开进展。'
          }}
        </p>
      </div>
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-tabs v-model="tab" class="ledger-tabs">
      <el-tab-pane label="已公示" name="publications">
        <template v-if="!selectedFormKey">
          <div class="demand-toolbar">
            <el-input
              v-model="formKeyword"
              placeholder="搜索收集单"
              clearable
              prefix-icon="el-icon-search"
            /><el-switch v-if="canManageAny" v-model="showArchived" active-text="显示已归档" />
          </div>
          <form-overview
            :items="filteredForms"
            :loading="loading"
            action-text="查看公示"
            total-label="公示"
            empty-text="暂无已发布公示"
            @select="selectForm"
          />
        </template>
        <template v-else>
          <el-button class="demand-back" type="text" icon="el-icon-back" @click="backToForms"
            >全部收集单</el-button
          >
          <h2 class="form-heading">{{ selectedFormName }}</h2>
          <div class="demand-toolbar">
            <el-input
              v-model="keyword"
              placeholder="搜索需求标题或编号"
              clearable
              prefix-icon="el-icon-search"
            /><el-date-picker
              v-model="submitRange"
              type="daterange"
              value-format="yyyy-MM-dd"
              range-separator="至"
              start-placeholder="提报开始"
              end-placeholder="提报结束"
              unlink-panels
            /><el-button icon="el-icon-download" :loading="exporting" @click="exportExcel"
              >导出 Excel</el-button
            >
          </div>
          <div v-if="selectedCanManage" class="publication-manage">
            <el-switch v-model="showArchived" active-text="显示已归档" />
            <el-button size="small" :loading="managing" @click="archiveSelected"
              >归档本收集单</el-button
            >
            <el-button size="small" type="danger" plain :loading="managing" @click="deleteSelected"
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
                ><div class="request-title" :title="s.row.title">
                  {{ s.row.title }}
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
            ><el-table-column v-if="roomy" />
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
                  <h3 class="demand-card-title">{{ row.title }}</h3>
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
        </template>
      </el-tab-pane>
      <el-tab-pane v-if="viewAny" label="全部需求" name="requirements">
        <div class="demand-toolbar ledger-toolbar">
          <el-select
            v-model="reqFormKey"
            placeholder="全部收集单"
            clearable
            filterable
            class="ledger-form-select"
            @change="searchRequirements"
            ><el-option
              v-for="form in reqForms"
              :key="form.formKey"
              :label="plain(form.formName)"
              :value="form.formKey"
          /></el-select>
          <el-radio-group v-model="reqStatus" size="small" @change="searchRequirements"
            ><el-radio-button label="all">全部</el-radio-button
            ><el-radio-button label="open">未完结</el-radio-button
            ><el-radio-button label="closed">已完结</el-radio-button></el-radio-group
          >
          <el-input
            v-model="reqKeyword"
            placeholder="搜索需求"
            clearable
            prefix-icon="el-icon-search"
            class="ledger-keyword"
            @keyup.enter.native="searchRequirements"
          /><el-button @click="searchRequirements">查询</el-button
          ><el-button icon="el-icon-download" :loading="reqExporting" @click="exportRequirements"
            >导出</el-button
          >
        </div>
        <el-table
          v-loading="reqLoading"
          class="demand-list-desktop demand-table-compact"
          :data="reqRows"
          empty-text="暂无需求"
          @row-click="openRequirement"
        >
          <el-table-column label="需求" :width="roomy ? 340 : null" min-width="150"
            ><template slot-scope="s"
              ><div class="request-title" :title="s.row.title">
                {{ s.row.title }}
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
                  ><el-tag v-if="s.row.followupPending" type="warning" size="mini">追问</el-tag></template
                >
              </div>
              <small class="demand-muted request-meta">{{ s.row.requestNo }}</small></template
            ></el-table-column
          >
          <el-table-column label="收集单" min-width="120" show-overflow-tooltip
            ><template slot-scope="s">{{ plain(s.row.formName) }}</template></el-table-column
          ><el-table-column
            prop="submitterName"
            label="填报者"
            width="82"
            class-name="nowrap-cell"
          /><el-table-column
            prop="departmentText"
            label="部门"
            min-width="110"
            show-overflow-tooltip
          /><el-table-column
            prop="handlerName"
            label="经办人"
            width="82"
            class-name="nowrap-cell"
          /><el-table-column label="采纳结果" width="76"
            ><template slot-scope="s">{{
              s.row.collectOnly
                ? '只收集'
                : s.row.approvalStatus === 'REJECTED'
                  ? '已驳回'
                  : decisions[s.row.decision]
            }}</template></el-table-column
          ><el-table-column label="实施进度" width="72"
            ><template slot-scope="s">{{
              s.row.collectOnly ? '—' : progresses[s.row.progress]
            }}</template></el-table-column
          ><el-table-column label="提报时间" width="116"
            ><template slot-scope="s">{{ date(s.row.createTime) }}</template></el-table-column
          ><el-table-column label="回复时间" width="116"
            ><template slot-scope="s">{{ date(s.row.replyTime) }}</template></el-table-column
          ><el-table-column v-if="roomy" />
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
                <h3 class="demand-card-title">{{ row.title }}</h3>
                <el-tag v-if="row.approvalStatus === 'REJECTED'" type="danger" size="mini">已驳回</el-tag>
                <el-tag v-else-if="row.publicationPublished" type="success" size="mini">已公示</el-tag>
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
              </div>
            </div>
            <div class="demand-card-actions">
              <div class="demand-card-actions-main">
                <el-button
                  size="mini"
                  class="demand-card-action is-primary"
                  @click.stop="openRequirement(row)"
                  >查看需求</el-button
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
      </el-tab-pane>
    </el-tabs>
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
          <el-button type="danger" plain :loading="managing" @click="removePublication"
            >删除公示</el-button
          >
        </div>
      </div></el-drawer
    >
    <demand-detail
      ref="ticketDetail"
      @updated="refreshAfterDetail"
      @read="loadRequirements"
    />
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
  exportRequests
} from '@/api/demand'
import { decisions, progresses, demandState, refreshDemand } from '@/utils/demand'
import FormOverview from './components/FormOverview'
import DemandDetail from './components/DemandDetail'
import exportMixin from './exportMixin'
export default {
  name: 'DemandPublications',
  components: { FormOverview, DemandDetail },
  mixins: [exportMixin],
  data() {
    return {
      tab: 'publications',
      rows: [],
      keyword: '',
      submitRange: [],
      formKeyword: '',
      loading: false,
      error: '',
      visible: false,
      detail: null,
      mobile: window.innerWidth < 768,
      wide: window.innerWidth >= 1200,
      roomy: window.innerWidth >= 1440,
      showArchived: false,
      managing: false,
      decisions,
      progresses,
      selectedFormKey: '',
      selectedFormName: '',
      reqRows: [],
      reqTotal: 0,
      reqPage: 1,
      reqSize: 20,
      reqLoading: false,
      reqKeyword: '',
      reqStatus: 'all',
      reqFormKey: '',
      reqForms: [],
      reqExporting: false
    }
  },
  computed: {
    viewAny() {
      return !!demandState.viewAny
    },
    canManageAny() {
      return this.rows.some((row) => row.canManage)
    },
    selectedCanManage() {
      return this.rows.some((row) => row.formKey === this.selectedFormKey && row.canManage)
    },
    forms() {
      const groups = new Map()
      this.rows
        .filter((row) => this.showArchived || !row.archived)
        .forEach((row) => {
          const key = row.formKey || ''
          const group = groups.get(key) || {
            formKey: key,
            formName: row.formName || '未命名收集单',
            total: 0,
            unread: 0,
            lastUpdate: ''
          }
          group.total += 1
          if (row.unread) group.unread += 1
          if (row.updateTime && String(row.updateTime) > String(group.lastUpdate))
            group.lastUpdate = row.updateTime
          groups.set(key, group)
        })
      return Array.from(groups.values()).sort((a, b) =>
        String(b.lastUpdate).localeCompare(String(a.lastUpdate))
      )
    },
    filteredForms() {
      const keyword = this.formKeyword.trim()
      if (!keyword) return this.forms
      return this.forms.filter((form) => this.plain(form.formName).includes(keyword))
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
            String(r.requestNo || '').includes(keyword)) &&
          (!start || day >= start) &&
          (!end || day <= end)
        )
      })
    }
  },
  watch: {
    tab(value) {
      if (value === 'requirements') this.loadRequirements()
    }
  },
  async created() {
    try {
      await refreshDemand()
    } catch (e) {
      /* 能力接口不可用时按无查看授权展示已公示 */
    }
    await this.load()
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
      if (this.tab === 'requirements') this.loadRequirements()
    },
    async loadRequirements() {
      if (!this.viewAny) return
      this.reqLoading = true
      this.error = ''
      try {
        const [summary, page] = await Promise.all([
          requestSummary({ scope: 'managed' }),
          listRequests({
            scope: 'managed',
            status: this.reqStatus,
            keyword: this.reqKeyword,
            formKey: this.reqFormKey,
            page: this.reqPage,
            size: this.reqSize
          })
        ])
        this.reqForms = summary.data || []
        this.reqRows = (page.data && page.data.rows) || []
        this.reqTotal = (page.data && page.data.total) || 0
      } catch (e) {
        this.error = e.msg || '需求台账加载失败，请重试。'
        this.reqRows = []
        this.reqTotal = 0
      } finally {
        this.reqLoading = false
      }
    },
    searchRequirements() {
      this.reqPage = 1
      this.loadRequirements()
    },
    changeReqPage(page) {
      this.reqPage = page
      this.loadRequirements()
    },
    openRequirement(row) {
      if (this.$refs.ticketDetail) this.$refs.ticketDetail.open(row.id)
    },
    exportRequirements() {
      if (this.reqExporting) return
      this.reqExporting = true
      this.saveExport(
        () =>
          exportRequests({
            scope: 'managed',
            status: this.reqStatus,
            keyword: this.reqKeyword,
            formKey: this.reqFormKey
          }),
        '需求台账'
      ).finally(() => {
        this.reqExporting = false
      })
    },
    selectForm(item) {
      this.selectedFormKey = item.formKey
      this.selectedFormName = this.plain(item.formName)
      this.keyword = ''
      this.submitRange = []
    },
    backToForms() {
      this.selectedFormKey = ''
      this.selectedFormName = ''
      this.keyword = ''
      this.submitRange = []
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
      if (!this.detail) return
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
  font-weight: 500;
  margin-bottom: 6px;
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
}
</style>
