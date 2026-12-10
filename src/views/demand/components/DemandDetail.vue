<template>
  <el-drawer
    :visible.sync="visible"
    :title="detail ? '需求详情 · ' + detail.requestNo : '需求详情'"
    :size="mobile ? '100%' : '760px'"
    :close-on-click-modal="false"
    :destroy-on-close="true"
    custom-class="demand-detail-drawer"
    @closed="clearAttachments"
  >
    <div v-loading="loading">
      <el-alert v-if="error" :title="error" type="error" :closable="false" />
      <template v-if="detail">
        <h2 class="detail-title">{{ detail.title }}</h2>
        <p class="demand-muted">
          填报者：{{ detail.submitterName }} · {{ date(detail.createTime) }}
          <el-tag v-if="detail.submittedBy" size="mini" type="info">管理员录入</el-tag>
          <span v-if="detail.submittedBy" class="detail-entry-by">
            录入人：{{ detail.submittedByName || detail.submittedBy }}
          </span>
        </p>
        <div class="demand-tags">
          <template v-if="detail.collectOnly">
            <el-tag type="info">只收集</el-tag>
          </template>
          <template v-else>
            <el-tag v-if="detail.approvalStatus === 'REJECTED'" type="danger">已驳回</el-tag>
            <el-tag v-else>{{ decisions[detail.decision] }}</el-tag
            ><el-tag v-if="detail.progress !== 'NONE'" type="info">{{ progresses[detail.progress] }}</el-tag>
          </template>
        </div>
        <el-alert
          v-if="detail.collectOnly"
          title="该收集单仅收集信息，无需回复、采纳或公示。"
          type="info"
          :closable="false"
        />
        <el-alert
          v-if="detail.approvalStatus === 'PENDING'"
          :title="approvalPendingTitle"
          type="warning"
          :closable="false"
        />
        <el-alert
          v-else-if="detail.approvalStatus === 'REJECTED'"
          :title="approvalRejectedTitle"
          type="error"
          :closable="false"
        />
        <el-alert
          v-else-if="detail.approvalStatus === 'APPROVED'"
          :title="approvalApprovedTitle"
          type="success"
          :closable="false"
        />
        <section class="original-fields">
          <div v-for="field in displayFields" :key="field.key" class="original-field">
            <span class="field-label">{{ field.label }}</span>
            <div class="field-content">
              <div v-if="field.files.length" class="attachment-list">
                <div v-for="(file, index) in field.files" :key="index" class="attachment-item">
                  <img
                    v-if="isImage(file) && thumbnails[file.url]"
                    :src="thumbnails[file.url]"
                    :alt="file.name || '附件缩略图'"
                    class="attachment-thumb"
                    @click="download(file)"
                  />
                  <span v-else class="attachment-icon" @click="download(file)"
                    ><i :class="isImage(file) ? 'el-icon-picture-outline' : 'el-icon-document'"></i
                  ></span>
                  <div class="attachment-meta">
                    <el-button
                      type="text"
                      class="attachment-name"
                      :loading="downloading === file.url"
                      @click="download(file)"
                      >{{ file.name || '下载附件' }}</el-button
                    >
                    <el-button
                      v-if="isImage(file)"
                      type="text"
                      icon="el-icon-view"
                      class="attachment-preview-btn"
                      @click="preview(file)"
                      >预览</el-button
                    >
                  </div>
                </div>
              </div>
              <template v-if="field.brokenFiles.length"
                ><span
                  v-for="(file, index) in field.brokenFiles"
                  :key="'broken-' + index"
                  class="broken-file"
                  ><el-tag type="danger" size="mini">未上传成功</el-tag>
                  {{ file.name }}</span
                ></template
              >
              <span
                v-if="!field.files.length && !field.brokenFiles.length"
                class="demand-preline"
                >{{ field.text }}</span
              >
            </div>
          </div>
        </section>
        <section class="detail-feed">
          <el-alert
            v-if="staff && detail.followupPending && !detail.collectOnly"
            class="followup-notice"
            title="填报者已追问，请发布正式回复"
            type="warning"
            :closable="false"
          />
          <div v-if="detail.reason && !detail.collectOnly" class="outcome-summary">
            <strong>采纳说明</strong>
            <p class="demand-preline">{{ detail.reason }}</p>
            <template v-if="detail.completion"
              ><strong>完成说明</strong>
              <p class="demand-preline">{{ detail.completion }}</p></template
            >
          </div>
          <el-timeline>
            <el-timeline-item
              v-for="item in feed"
              :key="item.id"
              :timestamp="date(item.createTime)"
              placement="top"
            >
              <div :class="['feed-item', { 'is-internal': kindMeta(item.kind).internal }]">
                <div class="message-author">
                  {{ item.authorName }}
                  <el-tag size="mini" :type="kindMeta(item.kind).type">{{ kindMeta(item.kind).label }}</el-tag>
                  <el-tag v-if="kindMeta(item.kind).internal" size="mini" type="info" effect="plain">仅内部</el-tag>
                </div>
                <p class="demand-preline">{{ item.content }}</p>
              </div>
            </el-timeline-item>
          </el-timeline>
          <p v-if="!feed.length" class="demand-muted">
            {{
              detail.collectOnly
                ? '该收集单仅收集信息，暂无处理记录。'
                : staff
                ? '暂无回复、备注或操作记录。'
                : '暂无正式回复或进度更新。'
            }}
          </p>
        </section>
        <section v-if="approvalSteps.length" class="detail-section approval-record-section">
          <h3>审批记录</h3>
          <div class="approval-step-list">
            <div
              v-for="step in approvalSteps"
              :key="step.stepNo"
              class="approval-step"
              :class="{
                'is-current':
                  Number(step.stepNo) === Number(detail.approvalStep) &&
                  step.status === 'PENDING'
              }"
            >
              <div class="approval-step-head">
                <strong>第{{ step.stepNo }}级 · {{ step.deptName }}</strong>
                <el-tag size="mini" :type="approvalStepTag(step.status)">{{
                  approvalStepLabels[step.status] || step.status
                }}</el-tag>
                <el-tag
                  v-if="
                    Number(step.stepNo) === Number(detail.approvalStep) &&
                    step.status === 'PENDING'
                  "
                  size="mini"
                  type="warning"
                  >当前</el-tag
                >
              </div>
              <p class="demand-muted">
                主管：{{ approverNames(step) }}
                <el-tag
                  v-if="(step.approvers || []).length > 1"
                  size="mini"
                  type="info"
                  effect="plain"
                  >或签</el-tag
                >
                <template v-if="step.actedByName"> · 处理人：{{ step.actedByName }}</template>
              </p>
              <p v-if="step.comment" class="demand-preline">意见：{{ step.comment }}</p>
              <p v-if="step.actedAt" class="demand-muted">时间：{{ date(step.actedAt) }}</p>
            </div>
          </div>
        </section>
        <section v-if="detail.canApprove" class="detail-section approval-section">
          <h3>{{ approvalActionTitle }}</h3>
          <p class="demand-muted">
            同一级任一主管通过即可；通过后进入下一级，最后一级通过后进入单据处理；驳回后需求结束。
          </p>
          <el-input
            v-model="approvalComment"
            type="textarea"
            :rows="3"
            maxlength="2000"
            show-word-limit
            placeholder="审批意见（驳回时必填）"
          />
          <div class="detail-actions">
            <el-button type="danger" plain :loading="saving" @click="saveApproval('REJECT')">驳回</el-button>
            <el-button type="primary" :loading="saving" @click="saveApproval('APPROVE')">通过</el-button>
          </div>
        </section>
        <section v-if="!detail.collectOnly && detail.canFollowUp" class="detail-section">
          <h3>追问经办人</h3>
          <p class="demand-muted">
            提交后会回到经办人的待我处理，经办人回复后可在「回复与进度」查看。
          </p>
          <el-input
            v-model="followupText"
            type="textarea"
            :rows="4"
            maxlength="10000"
            show-word-limit
            placeholder="补充说明或追问内容"
          />
          <div class="detail-actions">
            <el-button type="primary" :loading="saving" @click="submitFollowUp">提交追问</el-button>
          </div>
          <el-alert
            v-if="detail.followupPending"
            class="followup-waiting"
            title="已提交追问，等待经办人回复。"
            type="warning"
            :closable="false"
          />
        </section>
        <section v-if="!detail.collectOnly && detail.canHandle" class="detail-section">
          <h3>{{ composerMode === 'note' ? '添加内部备注' : '回复填报者（选填）' }}</h3>
          <el-radio-group v-model="composerMode" size="small" class="composer-switch">
            <el-radio-button label="reply">正式回复（选填，填报者可见）</el-radio-button>
            <el-radio-button label="note">内部备注（仅内部可见）</el-radio-button>
          </el-radio-group>
          <p class="demand-muted">
            {{
              composerMode === 'note'
                ? '内部备注仅管理人员可见，不展示给填报者。'
                : '正式回复为选填，发布后填报者可在「我的需求」查看。填报者追问会回到待我处理。'
            }}
          </p>
          <el-input
            v-model="replyText"
            type="textarea"
            :rows="4"
            maxlength="10000"
            show-word-limit
            :placeholder="composerMode === 'note' ? '仅管理人员可见' : '发布后填报者即可查看'"
          />
          <div class="detail-actions">
            <el-button v-if="composerMode === 'reply'" :loading="saving" @click="saveReply('DRAFT')">保存草稿</el-button
            ><el-button
              type="primary"
              :loading="saving"
              @click="saveReply(composerMode === 'note' ? 'NOTE' : 'REPLY')"
              >{{ composerMode === 'note' ? '保存内部备注' : '发布回复' }}</el-button
            >
          </div>
        </section>
        <section v-if="!detail.collectOnly && detail.canAssign" class="detail-section">
          <h3>经办分派</h3>
          <div class="assign-controls">
            <el-select v-model="handlerId" placeholder="选择已授权经办人" filterable clearable
              ><el-option
                v-for="member in handlers"
                :key="member.userId"
                :label="member.name"
                :value="member.userId" /></el-select
            >
          </div>
          <div class="detail-actions">
            <el-button :loading="saving" @click="saveAssign">保存分派</el-button>
          </div>
        </section>
        <section v-if="!detail.collectOnly && detail.canHandle" class="detail-section">
          <h3>采纳与实施</h3>
          <el-form label-position="top"
            ><el-form-item label="采纳结果" required
              ><el-select v-model="result.decision" placeholder="请选择采纳结果" @change="decisionChanged"
                ><el-option
                  v-for="(label, key) in outcomeDecisions"
                  :key="key"
                  :label="label"
                  :value="key" /></el-select></el-form-item
            ><el-form-item label="采纳结果说明" required
              ><el-input
                v-model="result.reason"
                type="textarea"
                :rows="3"
                maxlength="10000"
                show-word-limit /></el-form-item
            ><el-form-item v-if="result.decision === 'ACCEPTED'" label="实施进度" required
              ><el-select v-model="result.progress"
                ><el-option
                  v-for="(label, key) in implementationProgresses"
                  :key="key"
                  :label="label"
                  :value="key" /></el-select></el-form-item
            ><el-form-item v-if="result.progress === 'COMPLETED' && result.decision === 'ACCEPTED'" label="完成说明" required
              ><el-input
                v-model="result.completion"
                type="textarea"
                :rows="3"
                maxlength="10000"
                show-word-limit /></el-form-item
            ><div class="detail-actions">
              <el-button type="primary" :loading="saving" @click="saveOutcome">发布处理结果</el-button>
            </div></el-form
          >
        </section>
        <section v-if="!detail.collectOnly && (detail.canPublish || detail.canAssign)" class="detail-section">
          <h3>内部公示</h3>
          <el-alert
            v-if="detail.publicationSkipped && !publicationPublished"
            title="该需求已标记为不公示；仍可在此重新发布公示。"
            type="info"
            :closable="false"
          />
          <el-alert
            v-if="detail.publication && detail.publication.archived"
            title="该公示已归档，员工端不再展示；可恢复后重新公开。"
            type="info"
            :closable="false"
          />
          <el-alert v-if="publicationPublished" :title="publicationPublishedTitle" type="success" :closable="false" />
          <p class="demand-muted">
            发布后，所有可查看该收集单的登录人员都能在「需求公示」中打开这张工单；内部备注、草稿与操作记录不会公开。未处理完也可以发布。
          </p>
          <el-form label-position="top"
            ><el-form-item label="公示方式"
              ><el-radio-group v-model="publication.mode"
                ><el-radio-button label="FULL">完整工单</el-radio-button
                ><el-radio-button label="BRIEF">简要公示</el-radio-button></el-radio-group
              ></el-form-item
            ><template v-if="publication.mode === 'BRIEF'"
              ><p class="demand-muted">
                简要公示默认由 AI 阅读整张工单（含填报内容、回复与审批记录）并开启深度思考后生成，可修改后再发布。
              </p>
              <el-form-item label="公示标题"
                ><el-input v-model="publication.title" maxlength="200" /></el-form-item
              ><el-form-item label="需求摘要"
                ><el-input
                  v-model="publication.summary"
                  type="textarea"
                  :rows="3"
                  maxlength="2000" /></el-form-item
              ><el-form-item label="正式说明与进展"
                ><el-input
                  v-model="publication.content"
                  type="textarea"
                  :rows="5"
                  maxlength="20000" /></el-form-item
              ><p v-if="briefError" class="demand-muted brief-error">{{ briefError }}</p></template
            ><div class="detail-actions">
              <el-button
                v-if="publication.mode === 'BRIEF'"
                :loading="generatingBrief"
                icon="el-icon-magic-stick"
                @click="generateBrief"
                >{{ generatingBrief ? 'AI 正在深度思考…' : 'AI 生成简要公示' }}</el-button
              ><el-button v-if="publicationPublished" :loading="saving" @click="savePublication(false)"
                >撤回公示</el-button
              ><el-button
                v-else-if="!detail.publicationSkipped"
                :loading="saving"
                @click="skipAction"
                >不公示</el-button
              ><el-button type="primary" :loading="saving" @click="savePublication(true)">{{
                publicationPublished
                  ? '更新公示'
                  : detail.publicationSkipped
                  ? '重新发布公示'
                  : '发布公示'
              }}</el-button>
            </div>
          </el-form>
          <div v-if="detail.publication && detail.publication.published" class="detail-actions">
            <el-button :loading="managingPublication" @click="togglePublicationArchive">{{
              detail.publication.archived ? '恢复公示' : '归档公示'
            }}</el-button>
            <el-button type="danger" plain :loading="managingPublication" @click="removePublication"
              >删除公示</el-button
            >
          </div>
        </section>
      </template>
    </div>
    <el-dialog
      title="附件预览"
      :visible.sync="previewVisible"
      :width="mobile ? '94%' : '760px'"
      append-to-body
      @closed="clearPreview"
    >
      <div class="attachment-preview">
        <img v-if="previewUrl" :src="previewUrl" :alt="previewName" />
      </div>
      <span slot="footer"
        ><el-button @click="previewVisible = false">关闭</el-button
        ><el-button type="primary" @click="download(previewFile)">下载附件</el-button></span
      >
    </el-dialog>
  </el-drawer>
</template>
<script>
import {
  requestDetail,
  lookup,
  handlers as listHandlers,
  assign,
  outcome,
  message,
  followUp,
  markRead,
  publish,
  skipPublication,
  archivePublication,
  deletePublication,
  publicationBrief,
  downloadAttachment,
  decideApproval
} from '@/api/demand'
import { decisions, progresses, implementationProgresses, outcomeDecisions, approvalStepStatuses } from '@/utils/demand'
export default {
  name: 'DemandDemandDetail',
  data() {
    return {
      visible: false,
      loading: false,
      saving: false,
      detail: null,
      error: '',
      composerMode: 'reply',
      mobile: window.innerWidth < 768,
      id: '',
      anonymousReceipt: null,
      handlers: [],
      handlerId: '',
      replyText: '',
      followupText: '',
      approvalComment: '',
      approvalStepLabels: approvalStepStatuses,
      previewVisible: false,
      previewUrl: '',
      previewName: '',
      previewFile: null,
      thumbnails: {},
      blobCache: {},
      downloading: '',
      result: {},
      publication: { mode: 'FULL', title: '', summary: '', content: '', version: 0 },
      generatingBrief: false,
      managingPublication: false,
      briefError: '',
      decisions,
      progresses,
      implementationProgresses,
      outcomeDecisions
    }
  },
  computed: {
    staff() {
      return this.detail && this.detail.canViewTable
    },
    approvalSteps() {
      return (this.detail && this.detail.approvalSteps) || []
    },
    approvalStepTotal() {
      return this.approvalSteps.length
    },
    currentApprovalStep() {
      if (!this.detail) return null
      return (
        this.approvalSteps.find(
          (step) => Number(step.stepNo) === Number(this.detail.approvalStep)
        ) || null
      )
    },
    approvalPendingTitle() {
      const detail = this.detail || {}
      if (detail.approvalMode !== 'HIERARCHY')
        return '待部门主管审批' + (detail.approvalLeaderName ? '：' + detail.approvalLeaderName : '')
      const step = this.currentApprovalStep
      return (
        `待审批：第${detail.approvalStep || 1}/${this.approvalStepTotal || 1}级` +
        (step ? ' · ' + step.deptName : '') +
        (detail.approvalLeaderName ? '（' + detail.approvalLeaderName + '）' : '')
      )
    },
    approvalRejectedTitle() {
      const detail = this.detail || {}
      if (detail.approvalMode !== 'HIERARCHY')
        return '部门主管驳回：' + (detail.approvalComment || '未填写意见')
      const step = this.currentApprovalStep
      return (
        `第${detail.approvalStep || 1}级` +
        (step ? '（' + step.deptName + '）' : '') +
        '驳回：' +
        (detail.approvalComment || '未填写意见')
      )
    },
    approvalApprovedTitle() {
      const detail = this.detail || {}
      if (detail.approvalMode !== 'HIERARCHY') return '部门主管已通过审批'
      return `审批已通过（共${this.approvalStepTotal || 1}级）`
    },
    approvalActionTitle() {
      const detail = this.detail || {}
      if (detail.approvalMode !== 'HIERARCHY') return '部门主管审批'
      const step = this.currentApprovalStep
      return (
        `第${detail.approvalStep || 1}/${this.approvalStepTotal || 1}级审批` +
        (step ? ' · ' + step.deptName : '')
      )
    },
    publicationPublished() {
      return !!(this.detail && this.detail.publication && this.detail.publication.published)
    },
    publicationPublishedTitle() {
      const mode = (this.detail && this.detail.publication && this.detail.publication.mode) || 'FULL'
      return mode === 'BRIEF'
        ? '该需求已发布简要公示，可在「需求公示」中查看。'
        : '该工单已公开，所有可查看该收集单的登录人员可在「需求公示」中打开。'
    },
    feed() {
      return (this.detail.messages || [])
        .filter((m) => m.kind !== 'DRAFT')
        .slice()
        .sort(
          (a, b) =>
            String(a.createTime).localeCompare(String(b.createTime)) ||
            String(a.id).localeCompare(String(b.id))
        )
    },
    displayFields() {
      const data = { ...(this.detail.originalData || {}) }
      delete data.demandDept
      delete data.demandDeptlabel
      const fields = (this.detail.formFields || []).filter(
        (field) => !this.isDepartmentField(field)
      )
      const used = new Set()
      const rows = []
      fields.forEach((field) => {
        const valueKey = String(field.value || '')
        if (!valueKey) return
        const baseKey = valueKey.endsWith('label') ? valueKey.slice(0, -5) : valueKey
        const dataKey = valueKey in data ? valueKey : baseKey in data ? baseKey : ''
        if (!dataKey) return
        used.add(valueKey)
        used.add(baseKey)
        rows.push({
          key: dataKey,
          label: field.label || dataKey,
          files: this.findFiles(data[dataKey]),
          brokenFiles: this.findBrokenFiles(data[dataKey]),
          text: this.display(data[dataKey])
        })
      })
      Object.keys(data).forEach((key) => {
        if (used.has(key)) return
        // 选择类字段原始值是内部选项 ID，已有 xxxlabel 显示值时不再单独成行。
        if ((key + 'label') in data) return
        rows.push({
          key,
          label: key,
          files: this.findFiles(data[key]),
          brokenFiles: this.findBrokenFiles(data[key]),
          text: this.display(data[key])
        })
      })
      const values = Array.isArray(this.detail.department)
        ? this.detail.department
        : this.detail.department
        ? [this.detail.department]
        : []
      return [
        {
          key: '__department__',
          label: '填报人部门',
          files: [],
          brokenFiles: [],
          text: values.join('、') || '—'
        },
        ...rows
      ]
    },
  },
  watch: {
    'publication.mode'(value) {
      if (
        value === 'BRIEF' &&
        this.detail &&
        this.detail.canPublish &&
        !String(this.publication.content || '').trim() &&
        !this.generatingBrief
      )
        this.generateBrief()
    }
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
    },
    kindMeta(kind) {
      const meta = {
        REPLY: { label: '正式回复', type: 'success', internal: false },
        EVENT: { label: '进度更新', type: 'info', internal: false },
        FOLLOWUP: { label: '填报者追问', type: 'warning', internal: false },
        NOTE: { label: '内部备注', type: 'info', internal: true },
        AUDIT: { label: '操作记录', type: 'info', internal: true }
      }[kind]
      return meta || { label: kind || '记录', type: 'info', internal: true }
    },
    isDepartmentField(field) {
      const value = String((field && field.value) || '')
      if (value === 'demandDept' || value === 'demandDeptlabel') return true
      const scheme = field && field.scheme && typeof field.scheme === 'object' ? field.scheme : {}
      const config = scheme.config && typeof scheme.config === 'object' ? scheme.config : {}
      return config.demandDept === true || config.demandDept === 'true'
    },
    async open(id, receipt) {
      this.clearAttachments()
      this.id = id
      this.anonymousReceipt = receipt || null
      this.detail = null
      this.composerMode = 'reply'
      this.followupText = ''
      this.approvalComment = ''
      this.visible = true
      await this.reload()
    },
    async reload() {
      this.loading = true
      this.error = ''
      try {
        const response = this.anonymousReceipt ? await lookup(this.anonymousReceipt) : await requestDetail(this.id)
        this.detail = response.data
        this.id = this.detail.id
        this.handlerId = this.detail.handlerId || ''
        const decision = Object.prototype.hasOwnProperty.call(
          outcomeDecisions,
          this.detail.decision
        )
          ? this.detail.decision
          : ''
        this.result = {
          decision,
          progress:
            decision === 'ACCEPTED'
              ? this.detail.progress && this.detail.progress !== 'NONE'
                ? this.detail.progress
                : 'PLANNED'
              : 'NONE',
          reason: this.detail.reason || '',
          completion: this.detail.completion || '',
          revision: this.detail.revision
        }
        this.publication = {
          mode: 'FULL',
          title: this.detail.title,
          summary: '',
          content: '',
          version: 0,
          ...(this.detail.publication || {})
        }
        this.briefError = ''
        this.generatingBrief = false
        const draft = this.detail.messages.find((m) => m.kind === 'DRAFT')
        this.replyText = draft ? draft.content : ''
        if (this.detail.canAssign)
          this.handlers = (await listHandlers(this.detail.formKey)).data || []
        if (!this.anonymousReceipt) {
          await markRead({ type: 'DEMAND', id: this.detail.id, version: this.detail.publicVersion })
          this.$emit('read', this.detail.id)
          this.notify()
        }
      } catch (e) {
        this.error = e.msg || '无法读取需求，请刷新后重试。'
      } finally {
        this.loading = false
        this.loadThumbnails()
      }
    },
    async run(action, success) {
      this.saving = true
      try {
        await action()
        this.$message.success(success)
        await this.reload()
        this.$emit('updated')
        this.notify()
      } finally {
        this.saving = false
      }
    },
    saveApproval(decision) {
      const comment = (this.approvalComment || '').trim()
      if (decision === 'REJECT' && !comment)
        return this.$message.warning('驳回时请填写审批意见')
      return this.run(
        () => decideApproval(this.id, { decision, comment, revision: this.detail.revision }),
        decision === 'APPROVE' ? '已通过审批' : '已驳回'
      )
    },
    approvalStepTag(status) {
      if (status === 'REJECTED') return 'danger'
      if (status === 'APPROVED') return 'success'
      if (status === 'PENDING') return 'warning'
      return 'info'
    },
    approverNames(step) {
      return (step.approvers || [])
        .map((approver) => approver.name)
        .filter(Boolean)
        .join('、')
    },
    saveAssign() {
      return this.run(
        () => assign(this.id, { handlerId: this.handlerId || null, revision: this.detail.revision }),
        '分派已保存'
      )
    },
    decisionChanged(value) {
      this.result.progress = value === 'ACCEPTED' ? 'PLANNED' : 'NONE'
    },
    saveOutcome() {
      if (!this.result.decision) return this.$message.warning('请选择采纳结果')
      if (!this.result.reason.trim()) return this.$message.warning('请填写采纳结果说明')
      if (this.result.decision === 'ACCEPTED' && !this.result.progress)
        return this.$message.warning('请选择实施进度')
      if (
        this.result.decision === 'ACCEPTED' &&
        this.result.progress === 'COMPLETED' &&
        !this.result.completion.trim()
      )
        return this.$message.warning('请填写完成说明')
      return this.run(() => outcome(this.id, this.result), '处理结果已发布')
    },
    saveReply(kind) {
      if (!this.replyText.trim()) return this.$message.warning('请填写内容')
      return this.run(
        () => message(this.id, { kind, content: this.replyText }),
        kind === 'DRAFT' ? '草稿已保存' : kind === 'NOTE' ? '内部备注已保存' : '回复已发布'
      )
    },
    submitFollowUp() {
      if (!this.followupText.trim()) return this.$message.warning('请填写追问内容')
      const content = this.followupText
      return this.run(async () => {
        await followUp(this.id, { content })
        this.followupText = ''
      }, '追问已提交')
    },
    async savePublication(published) {
      const mode = this.publication.mode === 'BRIEF' ? 'BRIEF' : 'FULL'
      if (published && mode === 'BRIEF' && !String(this.publication.content || '').trim())
        return this.$message.warning('请填写简要公示正文')
      await this.$confirm(
        published
          ? mode === 'BRIEF'
            ? '确认发布简要公示？'
            : '确认公开这张工单？公开后所有可查看该收集单的登录人员都能打开。'
          : '确认撤回这条公示？',
        '公示确认',
        { type: 'warning' }
      )
      return this.run(
        () =>
          publish(this.id, {
            mode,
            title: mode === 'BRIEF' ? this.publication.title : '',
            summary: mode === 'BRIEF' ? this.publication.summary : '',
            content: mode === 'BRIEF' ? this.publication.content : '',
            version: this.publication.version || 0,
            published
          }),
        published ? '公示已发布' : '公示已撤回'
      )
    },
    async generateBrief() {
      if (!this.detail || this.generatingBrief) return
      this.generatingBrief = true
      this.briefError = ''
      let content = ''
      try {
        await publicationBrief(this.id, {
          onEvent: (event) => {
            if (event.type === 'error') throw new Error(event.message || 'AI 生成失败')
            if (event.type === 'content') content += event.delta || ''
          }
        })
        const parsed = this.parseBrief(content)
        if (!content.trim()) throw new Error('AI 未返回内容，可手动填写')
        this.publication.title = parsed.title || this.publication.title
        this.publication.summary = parsed.summary || this.publication.summary
        this.publication.content = parsed.content || content
        this.$message.success('已生成简要公示，可修改后发布')
      } catch (e) {
        this.briefError = e.message || 'AI 服务未配置或生成失败，可手动填写简要公示内容'
        this.$message.warning(this.briefError)
      } finally {
        this.generatingBrief = false
      }
    },
    parseBrief(raw) {
      const text = String(raw || '')
        .replace(/```json|```/g, '')
        .trim()
      try {
        const parsed = JSON.parse(text)
        return parsed && typeof parsed === 'object' ? parsed : {}
      } catch (e) {
        return {}
      }
    },
    async togglePublicationArchive() {
      const publication = this.detail && this.detail.publication
      if (!publication) return
      const archived = !publication.archived
      await this.$confirm(
        archived
          ? '归档后员工端不再展示该公示，可在「显示已归档」中恢复。'
          : '恢复后员工端将重新展示该公示。',
        archived ? '归档公示' : '恢复公示',
        { type: 'warning' }
      )
      this.managingPublication = true
      try {
        await archivePublication(publication.id, { archived, version: publication.version })
        this.$message.success(archived ? '公示已归档' : '公示已恢复')
        await this.reload()
        this.$emit('updated')
        this.notify()
      } finally {
        this.managingPublication = false
      }
    },
    async removePublication() {
      const publication = this.detail && this.detail.publication
      if (!publication) return
      await this.$confirm(
        `确认删除公示「${this.detail.title}」？删除后不可恢复，需求保留并可重新发布。`,
        '删除公示',
        { type: 'warning', confirmButtonText: '删除' }
      )
      this.managingPublication = true
      try {
        await deletePublication(publication.id, { version: publication.version })
        this.$message.success('公示已删除')
        await this.reload()
        this.$emit('updated')
        this.notify()
      } finally {
        this.managingPublication = false
      }
    },
    async skipAction() {
      await this.$confirm('确认将这条需求标记为不公示？之后可由单据管理员重新发布。', '不公示', {
        type: 'warning'
      })
      return this.run(
        () => skipPublication(this.id, { revision: this.detail.revision }),
        '已记录为不公示'
      )
    },
    notify() {
      window.dispatchEvent(new Event('demand-updated'))
    },
    date(v) {
      return v ? String(v).replace('T', ' ').substring(0, 16) : ''
    },
    display(value) {
      if (value === null || value === undefined || value === '') return '—'
      if (Array.isArray(value)) return value.map(this.display).join('、')
      return typeof value === 'object' ? Object.values(value).map(this.display).join(' / ') : String(value)
    },
    validUrl(url) {
      const value = String(url == null ? '' : url).trim()
      return !!value && !['undefined', 'null'].includes(value.toLowerCase())
    },
    findFiles(value) {
      if (Array.isArray(value)) return value.flatMap((v) => this.findFiles(v))
      if (value && typeof value === 'object')
        return this.validUrl(value.url)
          ? [value]
          : Object.values(value).flatMap((v) => this.findFiles(v))
      return []
    },
    findBrokenFiles(value) {
      if (Array.isArray(value)) return value.flatMap((v) => this.findBrokenFiles(v))
      if (!value || typeof value !== 'object') return []
      if (this.validUrl(value.url)) return []
      if (value.name) return [value]
      return Object.values(value).flatMap((v) => this.findBrokenFiles(v))
    },
    isImage(file) {
      const name = String((file && (file.name || file.url)) || '').toLowerCase()
      return /\.(png|jpe?g|gif|bmp|webp|tiff?)$/.test(name)
    },
    async fetchBlob(file) {
      if (!file || !this.validUrl(file.url)) return null
      if (this.blobCache[file.url]) return this.blobCache[file.url]
      const response = await downloadAttachment(this.id, {
        url: file.url,
        queryCode: this.anonymousReceipt ? this.anonymousReceipt.queryCode : null
      })
      const blob = response instanceof Blob ? response : response.data
      if (!(blob instanceof Blob) || blob.type.includes('json')) return null
      this.$set(this.blobCache, file.url, blob)
      return blob
    },
    async loadThumbnails() {
      if (!this.detail) return
      const urls = []
      this.displayFields.forEach((field) => {
        ;(field.files || []).forEach((file) => {
          if (this.isImage(file) && file.url && !urls.includes(file.url)) urls.push(file.url)
        })
      })
      for (const url of urls) {
        if (this.thumbnails[url]) continue
        try {
          const blob = await this.fetchBlob({ url })
          if (!blob) continue
          this.$set(this.thumbnails, url, URL.createObjectURL(blob))
        } catch (e) {
          // 缩略图失败保留文档图标，不影响详情其余内容。
        }
      }
    },
    clearAttachments() {
      Object.keys(this.thumbnails).forEach((url) => URL.revokeObjectURL(this.thumbnails[url]))
      this.thumbnails = {}
      this.blobCache = {}
      this.downloading = ''
      this.clearPreview()
    },
    async preview(file) {
      try {
        const blob = await this.fetchBlob(file)
        if (!blob) return this.$message.error('附件无法预览或访问权限已变化')
        this.clearPreview()
        this.previewUrl = URL.createObjectURL(blob)
        this.previewName = file.name || '附件预览'
        this.previewFile = file
        this.previewVisible = true
      } catch (e) {
        this.$message.error((e && (e.msg || e.message)) || '附件无法预览或访问权限已变化')
      }
    },
    clearPreview() {
      if (this.previewUrl) URL.revokeObjectURL(this.previewUrl)
      this.previewUrl = ''
      this.previewName = ''
      this.previewFile = null
    },
    async download(file) {
      if (!file || !this.validUrl(file.url)) return this.$message.error('附件未上传成功，无法下载')
      if (this.downloading) return
      this.downloading = file.url
      try {
        const blob = await this.fetchBlob(file)
        if (!blob) return this.$message.error('附件无法下载或访问权限已变化')
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = file.name || '需求附件'
        anchor.style.display = 'none'
        document.body.appendChild(anchor)
        anchor.click()
        document.body.removeChild(anchor)
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } catch (e) {
        this.$message.error((e && (e.msg || e.message)) || '附件无法下载或访问权限已变化')
      } finally {
        this.downloading = ''
      }
    }
  }
}
</script>
<style scoped>
.detail-title {
  font-size: 21px;
  margin: 0 0 12px;
  overflow-wrap: anywhere;
}
.detail-entry-by {
  margin-left: 6px;
  color: #909399;
}
.original-fields {
  margin: 24px 0;
}
.original-field {
  display: grid;
  grid-template-columns: 130px 1fr;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid #ebeef5;
}
.field-label {
  color: #909399;
}
.field-content {
  min-width: 0;
  overflow-wrap: anywhere;
}
.attachment-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.attachment-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.attachment-thumb {
  flex: none;
  width: 56px;
  height: 56px;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  background: #f5f7fa;
  object-fit: cover;
  cursor: pointer;
}
.attachment-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  background: #f5f7fa;
  color: #909399;
  font-size: 22px;
  cursor: pointer;
}
.attachment-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
}
.attachment-name {
  padding: 0;
  text-align: left;
  white-space: normal;
  word-break: break-all;
}
.attachment-preview-btn {
  padding: 0;
  font-size: 12px;
}
.attachment-meta .el-button + .el-button {
  margin-left: 0;
}
.broken-file {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-right: 12px;
  color: #909399;
}
.attachment-preview {
  text-align: center;
}
.attachment-preview img {
  max-width: 100%;
  max-height: 70vh;
  object-fit: contain;
}
.message-author {
  font-weight: 500;
}
.detail-section {
  padding-top: 24px;
  margin-top: 24px;
  border-top: 1px solid #ebeef5;
}
.detail-section h3 {
  font-size: 17px;
  margin: 0 0 18px;
}
.assign-controls {
  display: flex;
  flex-wrap: wrap;
}
.assign-controls .el-select {
  width: 100%;
}
.detail-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 12px;
}
.detail-actions .el-button + .el-button {
  margin-left: 0;
}
.followup-notice {
  margin-bottom: 16px;
}
.followup-waiting {
  margin-top: 12px;
}
.brief-error {
  color: #e6a23c;
}
.detail-feed {
  margin-bottom: 8px;
}
.feed-item {
  padding: 4px 0;
}
.feed-item.is-internal {
  background: #f7f8fa;
  border-radius: 8px;
  padding: 10px 12px;
}
.composer-switch {
  margin-bottom: 10px;
}
.internal-message {
  padding: 16px 0;
  border-bottom: 1px solid #ebeef5;
}
.internal-message small {
  color: #909399;
}
.outcome-summary {
  background: #f7f8fa;
  border-radius: 10px;
  padding: 16px;
  margin-bottom: 24px;
}
.outcome-summary p {
  line-height: 1.7;
}
.detail-section > .demand-muted {
  line-height: 1.7;
}
.approval-step-list {
  display: grid;
  gap: 12px;
}
.approval-step {
  padding: 12px 14px;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  background: #fafbfc;
}
.approval-step.is-current {
  border-color: #e6a23c;
  background: #fdf6ec;
}
.approval-step-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.approval-step p {
  margin: 4px 0 0;
  line-height: 1.6;
}
@media (max-width: 767px) {
  .original-field {
    grid-template-columns: 1fr;
    gap: 6px;
  }
  .assign-controls .el-select {
    flex: 1;
    min-width: 0;
  }
}
</style>
