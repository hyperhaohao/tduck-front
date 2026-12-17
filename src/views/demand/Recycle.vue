<template>
  <section class="demand-page" v-loading="loading">
    <h1 class="demand-sr-title">回收站</h1>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <template v-if="!selected">
      <div class="demand-toolbar">
        <el-input
          v-model="formKeyword"
          class="toolbar-search"
          placeholder="搜索收集单"
          clearable
          prefix-icon="el-icon-search"
        />
      </div>
      <div class="demand-card-grid recycle-card-grid">
        <article
          v-for="item in filteredCards"
          :key="item.key"
          class="demand-card demand-card-full demand-card-clickable form-card"
          role="button"
          tabindex="0"
          :aria-label="`进入${item.title}`"
          @click="openCard(item)"
          @keyup.enter="openCard(item)"
        >
          <demand-card-cover :label="item.kind === 'form' ? '已删除收集单' : '需求回收站'" />
          <div class="demand-card-body">
            <div class="demand-card-title-row">
              <h3 class="demand-card-title">{{ item.title }}</h3>
            </div>
            <div class="demand-card-meta">
              <span class="demand-card-meta-end">{{ cardMeta(item) }}</span>
            </div>
            <div class="demand-tags demand-card-tags">
              <template v-if="item.kind === 'form'">
                <el-tag size="small" type="warning">已删除收集单</el-tag>
                <el-tag size="small">需求 {{ number(item.demandCount) }}</el-tag>
                <el-tag size="small" effect="plain">答卷 {{ number(item.dataCount) }}</el-tag>
              </template>
              <template v-else>
                <el-tag size="small" type="danger"
                  >已删除需求 {{ number(item.deletedCount) }}</el-tag
                >
              </template>
            </div>
          </div>
          <div class="demand-card-actions">
            <div class="demand-card-actions-main">
              <span class="demand-card-link">查看</span>
            </div>
          </div>
        </article>
        <el-empty
          v-if="!loading && !filteredCards.length && !error"
          :description="formKeyword.trim() ? '没有匹配的收集单' : '回收站为空'"
        />
      </div>
    </template>
    <template v-else-if="selected.kind === 'form'">
      <el-button class="demand-back" type="text" icon="el-icon-back" @click="backToOverview"
        >返回回收站</el-button
      >
      <h2 class="form-heading">{{ selected.title }}</h2>
      <div class="recycle-form-detail">
        <div class="recycle-detail-head">
          <el-tag size="small" type="warning">已删除收集单</el-tag>
          <el-tag size="small">需求 {{ number(selected.demandCount) }}</el-tag>
          <el-tag size="small" effect="plain">答卷 {{ number(selected.dataCount) }}</el-tag>
        </div>
        <p class="recycle-detail-desc">{{ selected.summary || selected.description || '暂无收集说明' }}</p>
        <dl class="recycle-detail-meta">
          <div>
            <dt>删除时间</dt>
            <dd>{{ date(selected.deletedAt) || '—' }}</dd>
          </div>
          <div>
            <dt>删除人</dt>
            <dd>{{ selected.deletedByName || '—' }}</dd>
          </div>
        </dl>
        <p class="demand-muted recycle-tip">
          收集单下的需求与答卷已随收集单一并保留，恢复后回到收集单列表并重新可见。{{
            isGlobal ? '已有需求或答卷的收集单不能彻底删除；请恢复后作废，或保留在回收站。' : ''
          }}
        </p>
        <div class="recycle-detail-actions">
          <el-button
            v-if="selected.canRestore"
            type="primary"
            :loading="acting"
            @click="restoreDeletedForm(selected)"
            >恢复收集单</el-button
          >
          <el-button
            v-if="selected.canPurge"
            type="danger"
            plain
            :loading="acting"
            :disabled="Number(selected.demandCount) > 0 || Number(selected.dataCount) > 0"
            @click="purgeDeletedForm(selected)"
            >彻底删除</el-button
          >
        </div>
      </div>
    </template>
    <template v-else>
      <el-button class="demand-back" type="text" icon="el-icon-back" @click="backToOverview"
        >返回回收站</el-button
      >
      <h2 class="form-heading">{{ selected.title }}</h2>
      <div class="demand-toolbar" :class="{ 'is-filter-open': filtersOpen }">
        <div class="demand-toolbar-search">
          <el-input
            v-model="keyword"
            class="toolbar-search"
            placeholder="搜索需求标题或编号"
            clearable
            prefix-icon="el-icon-search"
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
            v-model="decision"
            class="toolbar-select"
            clearable
            placeholder="采纳结果"
            @change="search"
            ><el-option
              v-for="(label, key) in decisionOptions"
              :key="key"
              :label="label"
              :value="key"
          /></el-select>
          <el-select
            v-model="progress"
            class="toolbar-select"
            clearable
            placeholder="实施进度"
            @change="search"
            ><el-option
              v-for="(label, key) in progressOptions"
              :key="key"
              :label="label"
              :value="key"
          /></el-select>
          <el-date-picker
            v-model="deletedRange"
            class="toolbar-date"
            type="daterange"
            value-format="yyyy-MM-dd"
            range-separator="至"
            start-placeholder="删除开始"
            end-placeholder="删除结束"
            unlink-panels
          />
          <div class="demand-filter-panel-actions">
            <el-button class="demand-mobile-only" @click="resetFilters">重置</el-button>
            <el-button class="demand-mobile-only" type="primary" @click="applyFilters"
              >应用</el-button
            >
          </div>
          <el-button
            class="demand-desktop-only"
            type="primary"
            icon="el-icon-search"
            @click="search"
            >查询</el-button
          >
          <el-button class="demand-desktop-only" @click="reset">重置</el-button>
        </div>
        <div class="demand-toolbar-actions">
          <el-button
            class="demand-mobile-only demand-filter-toggle"
            :class="{ 'is-open': filtersOpen }"
            icon="el-icon-s-operation"
            :aria-expanded="filtersOpen ? 'true' : 'false'"
            @click="filtersOpen = !filtersOpen"
            >筛选<span v-if="filterCount" class="demand-filter-count">{{
              filterCount
            }}</span></el-button
          >
        </div>
      </div>
      <el-table
        v-loading="rowsLoading"
        class="demand-list-desktop demand-table-compact"
        :data="rows"
        :empty-text="error ? ' ' : '暂无已删除需求'"
      >
        <el-table-column label="需求" :width="roomy ? 340 : null" min-width="60">
          <template slot-scope="s"
            ><div class="request-title" :title="plain(s.row.title)">
              <span class="request-summary">{{ plain(s.row.title) || '未命名需求' }}</span>
              <el-tag v-if="s.row.collectOnly" type="info" size="mini">只收集</el-tag>
              <el-tag v-else-if="s.row.approvalStatus === 'REJECTED'" type="danger" size="mini"
                >已驳回</el-tag
              >
            </div>
            <small class="demand-muted request-meta">{{ s.row.requestNo }}</small></template
          >
        </el-table-column>
        <el-table-column
          prop="submitterName"
          label="填报者"
          width="64"
          class-name="nowrap-cell"
        /><el-table-column label="经办人" width="78" class-name="nowrap-cell"
          ><template slot-scope="s">{{ s.row.handlerName || '待分派' }}</template></el-table-column
        ><el-table-column label="采纳结果" width="68"
          ><template slot-scope="s"
            ><el-tag size="small">{{ decisionText(s.row) }}</el-tag></template
          ></el-table-column
        ><el-table-column label="实施进度" width="68"
          ><template slot-scope="s">{{ progressText(s.row) }}</template></el-table-column
        ><el-table-column label="提报时间" width="116"
          ><template slot-scope="s">{{ date(s.row.createTime) }}</template></el-table-column
        ><el-table-column label="删除时间" width="118"
          ><template slot-scope="s"
            ><span>{{ date(s.row.deletedAt) }}</span
            ><small v-if="s.row.deletedByName" class="demand-muted recycle-deleted-by">
              · {{ s.row.deletedByName }}</small
            ></template
          ></el-table-column
        ><el-table-column label="操作" width="104"
          ><template slot-scope="s"
            ><el-button
              v-if="s.row.canRestore"
              type="text"
              :disabled="acting"
              @click.stop="restoreDeletedDemand(s.row)"
              >恢复</el-button
            ><el-button
              v-if="s.row.canPurge"
              type="text"
              class="danger-text"
              :disabled="acting"
              @click.stop="purgeDeletedDemand(s.row)"
              >彻底删除</el-button
            ></template
          ></el-table-column
        >
        <el-table-column v-if="roomy" :min-width="1" />
      </el-table>
      <div class="demand-list-mobile">
        <article
          v-for="row in rows"
          :key="row.id"
          class="demand-card demand-card-compact"
        >
          <div class="demand-card-body">
            <div class="demand-card-title-row">
              <h3 class="demand-card-title">{{ plain(row.title) || '未命名需求' }}</h3>
              <el-tag v-if="row.collectOnly" type="info" size="mini">只收集</el-tag>
              <el-tag v-else-if="row.approvalStatus === 'REJECTED'" type="danger" size="mini"
                >已驳回</el-tag
              >
            </div>
            <p class="demand-card-kicker">{{ row.requestNo }}</p>
            <p class="demand-card-line">
              {{ row.submitterName || '—' }} · {{ row.handlerName || '待分派' }}
            </p>
            <p class="demand-card-time">提报 {{ date(row.createTime) || '—' }}</p>
            <p class="demand-card-time">
              删除 {{ date(row.deletedAt) || '—'
              }}<template v-if="row.deletedByName"> · {{ row.deletedByName }}</template>
            </p>
            <div class="demand-tags demand-card-tags">
              <el-tag size="small">{{ decisionText(row) }}</el-tag>
              <el-tag
                v-if="row.progress && row.progress !== 'NONE' && !row.collectOnly"
                type="info"
                size="small"
                >{{ progressText(row) }}</el-tag
              >
            </div>
          </div>
          <div class="demand-card-actions">
            <div class="demand-card-actions-main">
              <el-button
                v-if="row.canRestore"
                size="mini"
                class="demand-card-action is-primary"
                :disabled="acting"
                @click="restoreDeletedDemand(row)"
                >恢复</el-button
              >
              <el-button
                v-if="row.canPurge"
                size="mini"
                type="text"
                class="danger-text"
                :disabled="acting"
                @click="purgeDeletedDemand(row)"
                >彻底删除</el-button
              >
            </div>
          </div>
        </article>
        <el-empty v-if="!rowsLoading && !rows.length && !error" description="暂无已删除需求" />
      </div>
      <el-pagination
        v-if="total > size"
        class="ledger-pagination"
        background
        layout="prev, pager, next"
        :current-page="page"
        :page-size="size"
        :total="total"
        @current-change="changePage"
      />
      <p class="demand-muted recycle-tip">
        仅显示可管理收集单下的已删除需求，恢复后回到原收集单，需求相关消息、公示、审批与处理记录一并恢复。{{
          isGlobal ? '彻底删除将清理关联记录，原答卷仍保留在原表单数据中。' : ''
        }}
      </p>
    </template>
  </section>
</template>
<script>
import * as api from '@/api/demand'
import {
  decisions,
  implementationProgresses,
  demandState,
  refreshDemand
} from '@/utils/demand'
import DemandCardCover from './components/DemandCardCover'

const ensureOk = (res) => {
  if (!res || res.code === undefined || res.code === 200) return res
  const error = new Error(res.msg || '操作失败')
  error.code = res.code
  error.msg = res.msg || '操作失败'
  throw error
}

export default {
  name: 'DemandRecycle',
  components: { DemandCardCover },
  data() {
    return {
      alive: true,
      loading: false,
      error: '',
      isGlobal: false,
      formKeyword: '',
      deletedFormRows: [],
      deletedDemandForms: [],
      selectedKind: '',
      selectedFormKey: '',
      filtersOpen: false,
      keyword: '',
      decision: '',
      progress: '',
      deletedRange: [],
      decisionOptions: decisions,
      progressOptions: implementationProgresses,
      rows: [],
      total: 0,
      page: 1,
      size: 20,
      rowsLoading: false,
      acting: false,
      mobile: window.innerWidth < 768,
      roomy: window.innerWidth >= 1440
    }
  },
  computed: {
    collectionCards() {
      const cards = []
      this.deletedDemandForms.forEach((row) => {
        const title = this.plain(row.formName) || '未命名收集单'
        cards.push({
          key: `demands:${row.formKey}`,
          kind: 'demands',
          formKey: row.formKey,
          title,
          deletedCount: Number(row.deletedCount) || 0,
          deletedAt: row.lastDeletedAt || ''
        })
      })
      this.deletedFormRows.forEach((row) => {
        cards.push({
          key: `form:${row.formKey}`,
          kind: 'form',
          formKey: row.formKey,
          title: this.plain(row.name) || '未命名收集单',
          summary: this.plain(row.summary),
          description: this.plain(row.description),
          demandCount: Number(row.demandCount) || 0,
          dataCount: Number(row.dataCount) || 0,
          deletedAt: row.deletedAt || '',
          deletedByName: row.deletedByName || '',
          canRestore: !!row.canRestore,
          canPurge: !!row.canPurge
        })
      })
      return cards.sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)))
    },
    filteredCards() {
      const keyword = this.formKeyword.trim()
      if (!keyword) return this.collectionCards
      return this.collectionCards.filter((item) => item.title.includes(keyword))
    },
    selected() {
      if (!this.selectedKind || !this.selectedFormKey) return null
      return (
        this.collectionCards.find(
          (item) => item.kind === this.selectedKind && item.formKey === this.selectedFormKey
        ) || null
      )
    },
    filterCount() {
      let count = 0
      if (this.decision) count++
      if (this.progress) count++
      if (this.deletedRange && this.deletedRange.length) count++
      return count
    }
  },
  watch: {
    '$route.query': {
      handler() {
        if (this.loading || !this.alive) return
        this.applyRouteQuery()
      }
    }
  },
  async created() {
    window.addEventListener('resize', this.resize)
    await this.init()
  },
  beforeDestroy() {
    this.alive = false
    window.removeEventListener('resize', this.resize)
  },
  methods: {
    resize() {
      this.mobile = window.innerWidth < 768
      this.roomy = window.innerWidth >= 1440
    },
    async init() {
      this.loading = true
      this.error = ''
      try {
        const permissions = await refreshDemand()
        if (!this.alive) return
        this.isGlobal = !!permissions.global
        if (!permissions.global && !permissions.documentAccess) {
          this.$router.replace('/demand/home')
          return
        }
        await this.fetchOverview()
        if (!this.alive) return
        this.openRouteTarget()
      } catch (e) {
        if (this.alive) this.error = e.msg || '回收站加载失败，请重试。'
      } finally {
        if (this.alive) this.loading = false
      }
    },
    async fetchOverview() {
      const [formsRes, summaryRes] = await Promise.all([
        api.deletedForms(),
        api.deletedRequestSummary()
      ])
      if (!this.alive) return
      ensureOk(formsRes)
      ensureOk(summaryRes)
      this.deletedFormRows = formsRes.data || []
      this.deletedDemandForms = summaryRes.data || []
    },
    async loadOverview() {
      this.loading = true
      this.error = ''
      try {
        await this.fetchOverview()
      } catch (e) {
        if (this.alive) this.error = e.msg || '回收站加载失败，请重试。'
      } finally {
        if (this.alive) this.loading = false
      }
    },
    openRouteTarget() {
      this.applyRouteQuery()
    },
    applyRouteQuery() {
      const key = String(this.$route.query.form || '')
      const kind = String(this.$route.query.kind || '')
      if (!key) {
        if (this.selectedKind || this.selectedFormKey) {
          this.selectedKind = ''
          this.selectedFormKey = ''
          this.resetQueryState()
          this.error = ''
        }
        return
      }
      const card = this.collectionCards.find(
        (item) => item.formKey === key && (!kind || item.kind === kind)
      )
      if (!card) {
        if (this.selectedKind || this.selectedFormKey) {
          this.selectedKind = ''
          this.selectedFormKey = ''
          this.resetQueryState()
          this.error = ''
        }
        this.syncRoute()
        return
      }
      if (this.selectedKind === card.kind && this.selectedFormKey === card.formKey) return
      this.selectedKind = card.kind
      this.selectedFormKey = card.formKey
      this.resetQueryState()
      this.error = ''
      if (card.kind === 'demands') this.loadDeletedDemands()
    },
    openCard(item) {
      if (!item || !item.formKey || this.acting) return
      this.selectedKind = item.kind
      this.selectedFormKey = item.formKey
      this.resetQueryState()
      this.syncRoute()
      if (item.kind === 'demands') this.loadDeletedDemands()
    },
    backToOverview() {
      if (this.acting) return
      this.selectedKind = ''
      this.selectedFormKey = ''
      this.resetQueryState()
      this.syncRoute()
      this.loadOverview()
    },
    syncRoute() {
      const query = { ...this.$route.query }
      if (this.selectedKind && this.selectedFormKey) {
        query.form = this.selectedFormKey
        query.kind = this.selectedKind
      } else {
        delete query.form
        delete query.kind
      }
      const current = this.$route.query || {}
      if (
        String(current.form || '') === String(query.form || '') &&
        String(current.kind || '') === String(query.kind || '')
      )
        return
      this.$router.replace({ path: this.$route.path, query }).catch(() => {})
    },
    resetQueryState() {
      this.filtersOpen = false
      this.keyword = ''
      this.decision = ''
      this.progress = ''
      this.deletedRange = []
      this.rows = []
      this.total = 0
      this.page = 1
      this.rowsLoading = false
    },
    async loadDeletedDemands() {
      if (!this.selectedFormKey) return
      this.rowsLoading = true
      this.error = ''
      try {
        const res = ensureOk(
          await api.deletedRequestPage({
            formKey: this.selectedFormKey,
            keyword: this.keyword.trim(),
            decision: this.decision,
            progress: this.progress,
            deletedStart: (this.deletedRange && this.deletedRange[0]) || '',
            deletedEnd: (this.deletedRange && this.deletedRange[1]) || '',
            page: this.page,
            size: this.size
          })
        )
        if (!this.alive) return
        const data = res.data || {}
        this.rows = data.rows || []
        this.total = Number(data.total) || 0
        if (!this.rows.length && this.total > 0 && this.page > 1) {
          this.page = Math.max(1, Math.ceil(this.total / this.size))
          await this.loadDeletedDemands()
        }
      } catch (e) {
        if (this.alive) {
          this.error = e.msg || '回收站加载失败，请重试。'
          this.rows = []
          this.total = 0
        }
      } finally {
        if (this.alive) this.rowsLoading = false
      }
    },
    search() {
      this.page = 1
      this.loadDeletedDemands()
    },
    applyFilters() {
      this.filtersOpen = false
      this.search()
    },
    reset() {
      this.keyword = ''
      this.decision = ''
      this.progress = ''
      this.deletedRange = []
      this.filtersOpen = false
      this.search()
    },
    resetFilters() {
      this.reset()
    },
    changePage(page) {
      this.page = page
      this.loadDeletedDemands()
    },
    async refreshAfterDemandChange() {
      try {
        await this.fetchOverview()
      } catch (e) {
        if (this.alive) this.error = e.msg || '回收站加载失败，请重试。'
      }
      if (!this.alive) return
      const stillExists = this.collectionCards.some(
        (item) => item.kind === 'demands' && item.formKey === this.selectedFormKey
      )
      if (!stillExists) {
        this.selectedKind = ''
        this.selectedFormKey = ''
        this.resetQueryState()
        this.syncRoute()
        return
      }
      await this.loadDeletedDemands()
    },
    notifyActionError(e) {
      if (e && e.code && ![403, 405, 429, 500].includes(e.code))
        this.$message.error(e.msg || '操作失败')
    },
    async resyncAfterConflict() {
      try {
        await this.fetchOverview()
      } catch (e) {
        if (this.alive) this.error = e.msg || '回收站加载失败，请重试。'
        return
      }
      if (!this.alive) return
      const stillExists = this.collectionCards.some(
        (item) => item.kind === this.selectedKind && item.formKey === this.selectedFormKey
      )
      if (!stillExists) {
        this.selectedKind = ''
        this.selectedFormKey = ''
        this.resetQueryState()
        this.syncRoute()
        return
      }
      if (this.selectedKind === 'demands') await this.loadDeletedDemands()
    },
    async restoreDeletedDemand(row) {
      if (!row || !row.canRestore || this.acting) return
      const name = this.plain(row.title) || row.requestNo || '未命名需求'
      try {
        await this.$confirm(`确认恢复需求「${name}」？恢复后将回到所属收集单。`, '恢复需求', {
          type: 'warning',
          confirmButtonText: '确认恢复',
          cancelButtonText: '取消'
        })
      } catch (e) {
        return
      }
      this.acting = true
      try {
        await ensureOk(await api.restoreRequest(row.id))
        if (!this.alive) {
          window.dispatchEvent(new Event('demand-updated'))
          return
        }
        this.$message.success('需求已恢复')
        await this.refreshAfterDemandChange()
        window.dispatchEvent(new Event('demand-updated'))
      } catch (e) {
        if (e && (e.code === 409 || e.code === 404)) await this.resyncAfterConflict()
        else this.notifyActionError(e)
      } finally {
        this.acting = false
      }
    },
    async purgeDeletedDemand(row) {
      if (!row || !row.canPurge || this.acting) return
      const rawName = row.title || ''
      const displayName = this.plain(rawName) || row.requestNo || '未命名需求'
      try {
        await this.$prompt(
          `彻底删除不可恢复，关联消息、公示、审批与处理记录将一并清理，原答卷保留。请输入需求标题「${displayName}」确认。`,
          '彻底删除需求',
          {
            confirmButtonText: '确认删除',
            cancelButtonText: '取消',
            inputValidator: (value) => {
              if (!value) return '标题不一致'
              return value === displayName || value === rawName || '标题不一致'
            }
          }
        )
      } catch (e) {
        return
      }
      this.acting = true
      try {
        await ensureOk(await api.purgeRequest(row.id))
        if (!this.alive) {
          window.dispatchEvent(new Event('demand-updated'))
          return
        }
        this.$message.success('需求已彻底删除，原答卷仍保留')
        await this.refreshAfterDemandChange()
        window.dispatchEvent(new Event('demand-updated'))
      } catch (e) {
        if (e && (e.code === 409 || e.code === 404)) await this.resyncAfterConflict()
        else this.notifyActionError(e)
      } finally {
        this.acting = false
      }
    },
    async restoreDeletedForm(row) {
      if (!row || !row.canRestore || this.acting) return
      const name = this.plain(row.title) || '收集单'
      try {
        await this.$confirm(`确认恢复「${name}」？`, '恢复收集单', {
          type: 'warning',
          confirmButtonText: '确认恢复',
          cancelButtonText: '取消'
        })
      } catch (e) {
        return
      }
      this.acting = true
      try {
        await ensureOk(await api.restoreCollection(row.formKey))
        if (!this.alive) {
          window.dispatchEvent(new Event('demand-updated'))
          return
        }
        this.$message.success('收集单已恢复')
        this.selectedKind = ''
        this.selectedFormKey = ''
        this.resetQueryState()
        this.syncRoute()
        await this.loadOverview()
        window.dispatchEvent(new Event('demand-updated'))
      } catch (e) {
        if (e && (e.code === 409 || e.code === 404)) await this.resyncAfterConflict()
        else this.notifyActionError(e)
      } finally {
        this.acting = false
      }
    },
    async purgeDeletedForm(row) {
      if (!row || !row.canPurge || this.acting) return
      if (Number(row.demandCount) > 0 || Number(row.dataCount) > 0) return
      const name = this.plain(row.title) || '收集单'
      try {
        await this.$prompt(`彻底删除不可恢复。请输入收集单名称「${name}」确认。`, '彻底删除', {
          confirmButtonText: '确认删除',
          cancelButtonText: '取消',
          inputValidator: (value) => value === name || '名称不一致'
        })
      } catch (e) {
        return
      }
      this.acting = true
      try {
        await ensureOk(await api.purgeCollection(row.formKey))
        if (!this.alive) {
          window.dispatchEvent(new Event('demand-updated'))
          return
        }
        this.$message.success('收集单已彻底删除')
        this.selectedKind = ''
        this.selectedFormKey = ''
        this.resetQueryState()
        this.syncRoute()
        await this.loadOverview()
        window.dispatchEvent(new Event('demand-updated'))
      } catch (e) {
        if (e && (e.code === 409 || e.code === 404)) await this.resyncAfterConflict()
        else this.notifyActionError(e)
      } finally {
        this.acting = false
      }
    },
    cardMeta(item) {
      if (item.kind === 'form') {
        const deletedAt = this.date(item.deletedAt) || '—'
        return `删除于 ${deletedAt}${item.deletedByName ? ' · ' + item.deletedByName : ''}`
      }
      return `最近删除 ${this.date(item.deletedAt) || '—'}`
    },
    decisionText(row) {
      if (!row) return ''
      if (row.collectOnly) return '只收集'
      if (row.approvalStatus === 'REJECTED') return '已驳回'
      return decisions[row.decision] || '待评估'
    },
    progressText(row) {
      if (!row || row.collectOnly || !row.progress || row.progress === 'NONE') return '—'
      return implementationProgresses[row.progress] || '—'
    },
    date(value) {
      return value ? String(value).replace('T', ' ').substring(0, 16) : ''
    },
    plain(value) {
      return new DOMParser().parseFromString(value || '', 'text/html').body.textContent || ''
    },
    number(value) {
      return Math.max(0, Number(value) || 0)
    }
  }
}
</script>
<style scoped>
.form-card {
  cursor: pointer;
}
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
.ledger-pagination {
  margin-top: 16px;
  text-align: right;
}
.recycle-card-grid {
  min-width: 0;
}
.recycle-deleted-by {
  display: block;
  margin-top: 2px;
  font-weight: 400;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.recycle-form-detail {
  margin-top: 16px;
  padding: 20px;
  background: #fff;
  border: 1px solid #eaebee;
  border-radius: 16px;
}
.recycle-detail-head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
.recycle-detail-desc {
  margin: 0 0 16px;
  color: #606266;
  line-height: 1.7;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.recycle-detail-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 32px;
  margin: 0;
}
.recycle-detail-meta > div {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}
.recycle-detail-meta dt {
  color: #8f959e;
  font-size: 12px;
}
.recycle-detail-meta dd {
  margin: 0;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.recycle-detail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 16px;
}
.recycle-tip {
  margin-top: 16px;
  line-height: 1.7;
}
@media (max-width: 767px) {
  .recycle-form-detail {
    padding: 16px;
  }
  .recycle-detail-actions .el-button {
    flex: 1 1 auto;
  }
}
</style>
