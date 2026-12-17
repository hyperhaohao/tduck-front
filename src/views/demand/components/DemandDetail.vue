<template>
  <el-dialog
    :visible.sync="visible"
    :title="detail ? '需求详情 · ' + detail.requestNo : '需求详情'"
    :fullscreen="mobile || maximized"
    :show-close="false"
    :close-on-click-modal="false"
    :close-on-press-escape="!actionVisible && !previewVisible"
    :destroy-on-close="true"
    v-dialog-window="{ handle: '.detail-head', disabled: mobile || maximized, resetKey: detailOpenSeq, resize: true, minWidth: 720, minHeight: 420 }"
    append-to-body
    width="1180px"
    top="3vh"
    :custom-class="'demand-window demand-detail-dialog' + (maximized ? ' is-maximized' : '')"
    @closed="onDetailClosed"
  >
    <div v-loading="loading" class="detail-shell">
      <template v-if="detail">
        <header class="detail-head">
          <div class="detail-head-main">
            <h2 class="detail-title">{{ detail.formName || '需求详情' }}</h2>
            <p class="demand-muted detail-meta">
              <span class="detail-request-no">{{ detail.requestNo }}</span>
              <span class="detail-meta-sep">·</span>
              <span class="detail-meta-item">填报者：{{ detail.submitterName }}</span>
              <span class="detail-meta-sep">·</span>
              <span class="detail-meta-item">{{ date(detail.createTime) }}</span>
              <el-tag v-if="detail.submittedBy" size="mini" type="info">管理员录入</el-tag>
              <span v-if="detail.submittedBy" class="detail-entry-by">
                录入人：{{ detail.submittedByName || detail.submittedBy }}
              </span>
            </p>
            <div class="demand-tags detail-tags">
              <template v-if="detail.collectOnly">
                <el-tag type="info">只收集</el-tag>
              </template>
              <template v-else>
                <el-tag v-if="detail.approvalStatus === 'REJECTED'" type="danger">已驳回</el-tag>
                <el-tag v-else>{{ decisions[detail.decision] || '待评估' }}</el-tag>
                <el-tag v-if="detail.progress !== 'NONE'" type="info">{{ progresses[detail.progress] }}</el-tag>
                <el-tag v-if="detail.extension && detail.extension.status === 'PENDING'" type="info">延期待审</el-tag>
                <el-tag v-if="detail.dueStatus === 'OVERDUE'" type="danger">超期</el-tag>
                <el-tag v-else-if="detail.dueStatus === 'DUE_SOON'" type="warning">临期</el-tag>
              </template>
            </div>
          </div>
          <div class="detail-head-tools">
            <i v-if="!mobile" class="el-icon-rank demand-window-grip" title="拖动窗口" aria-hidden="true"></i>
            <demand-window-maximize v-if="!mobile" :maximized="maximized" @toggle="toggleMaximized" />
            <button type="button" class="detail-close" aria-label="关闭需求详情" @click="visible = false">
              <i class="el-icon-close" aria-hidden="true"></i>
            </button>
          </div>
          <div v-if="availableActions.length" class="detail-action-bar" role="toolbar" aria-label="需求操作">
            <el-button
              v-for="item in availableActions"
              :key="item.key"
              size="small"
              :type="item.primary ? 'primary' : 'default'"
              :data-detail-action="item.domKey"
              @click="openAction(item.key)"
              >{{ mobile ? item.shortLabel || item.label : item.label }}</el-button
            >
          </div>
        </header>

        <div v-if="compact" class="detail-pane-switch" role="tablist" aria-label="详情内容切换">
          <button
            type="button"
            role="tab"
            :aria-selected="pane === 'content'"
            :class="{ 'is-active': pane === 'content' }"
            @click="switchPane('content')"
          >
            需求内容
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="pane === 'timeline'"
            :class="{ 'is-active': pane === 'timeline' }"
            @click="switchPane('timeline')"
          >
            处理记录 {{ feed.length }}
          </button>
        </div>

        <div class="detail-body">
          <main v-show="!compact || pane === 'content'" class="detail-main">
            <div class="detail-alert-stack">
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
              <el-alert
                v-if="staff && detail.followupPending && !detail.collectOnly"
                title="填报者已追问，请发布正式回复"
                type="warning"
                :closable="false"
              />
              <el-alert
                v-if="!staff && detail.followupPending && !detail.collectOnly"
                title="已提交追问，等待经办人回复。"
                type="info"
                :closable="false"
              />
              <el-alert v-if="error" :title="error" type="error" :closable="false" />
            </div>

            <section v-if="!detail.collectOnly" class="detail-card detail-status-card">
              <h3><i class="el-icon-s-claim" aria-hidden="true"></i>处理状态</h3>
              <dl class="detail-status-list">
                <div v-if="staff && !detail.collectOnly" class="detail-status-row">
                  <dt>经办分派</dt>
                  <dd>
                    <template v-if="detail.handlerName">
                      <strong>{{ detail.handlerName }}</strong>
                      <span class="detail-status-sub">{{ deadlineTitle }}</span>
                    </template>
                    <span v-else class="demand-muted">待分派</span>
                    <p
                      v-if="detail.extension && detail.extension.status !== 'NONE'"
                      class="detail-status-note"
                    >
                      {{ extensionStatusLabel }} · 申请延至 {{ date(detail.extension.dueAt) }}
                      <template v-if="detail.extension.applyAt"> · 申请于 {{ date(detail.extension.applyAt) }}</template>
                      <template v-if="detail.extension.status === 'PENDING'">
                        。经办人已申请延期，等待单据管理员审批；审批期间暂停临期与超期提醒。
                      </template>
                    </p>
                    <p
                      v-if="detail.extension && detail.extension.reason"
                      class="detail-status-note demand-preline"
                    >
                      延期原因：{{ detail.extension.reason }}
                    </p>
                    <p
                      v-if="detail.extension && detail.extension.comment"
                      class="detail-status-note demand-preline"
                    >
                      延期审批意见：{{ detail.extension.comment }}
                    </p>
                    <p
                      v-if="detail.extension && detail.extension.decidedAt"
                      class="detail-status-note"
                    >
                      延期审批：{{ detail.extension.decidedByName || '单据管理员' }} ·
                      {{ date(detail.extension.decidedAt) }}
                    </p>
                  </dd>
                </div>

                <div v-if="!detail.collectOnly" class="detail-status-row">
                  <dt>采纳与实施</dt>
                  <dd>
                    <template v-if="detail.decision && detail.decision !== 'PENDING'">
                      <el-tag size="mini">{{ decisions[detail.decision] }}</el-tag>
                      <el-tag
                        v-if="detail.progress && detail.progress !== 'NONE'"
                        size="mini"
                        type="info"
                        >{{ progresses[detail.progress] }}</el-tag
                      >
                      <p v-if="detail.reason" class="detail-status-note demand-preline">
                        采纳说明：{{ detail.reason }}
                      </p>
                      <p v-if="detail.completion" class="detail-status-note demand-preline">
                        完成说明：{{ detail.completion }}
                      </p>
                    </template>
                    <template v-else>
                      <el-tag size="mini" type="info">待评估</el-tag>
                      <span class="detail-status-sub">尚未发布处理结果</span>
                    </template>
                    <p v-if="detail.approvalStatus === 'REJECTED'" class="detail-status-note">
                      部门主管已驳回：{{ detail.approvalComment || '未填写意见' }}
                    </p>
                  </dd>
                </div>

                <div v-if="showPublicationStatus" class="detail-status-row">
                  <dt>公示状态</dt>
                  <dd>
                    <el-tag size="mini" :type="publicationStatusType">{{ publicationStatusText }}</el-tag>
                    <span v-if="publicationModeText" class="detail-status-sub">{{ publicationModeText }}</span>
                    <p v-if="publicationBriefTitle" class="detail-status-note demand-preline">
                      简要公示：{{ publicationBriefTitle }}
                    </p>
                    <p v-if="detail.publication && detail.publication.archived" class="detail-status-note">
                      已归档，员工端不再展示；可在「内部公示」中恢复。
                    </p>
                    <p
                      v-if="detail.publicationSkipped && !publicationPublished"
                      class="detail-status-note"
                    >
                      已标记为不公示，仍可在「内部公示」重新发布。
                    </p>
                  </dd>
                </div>
              </dl>
            </section>

            <section class="detail-card">
              <h3><i class="el-icon-document" aria-hidden="true"></i>需求内容</h3>
              <div class="original-fields">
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
                          @click="preview(file)"
                        />
                        <span v-else class="attachment-icon" @click="preview(file)"
                          ><i :class="isImage(file) ? 'el-icon-picture-outline' : 'el-icon-document'"></i
                        ></span>
                        <div class="attachment-meta">
                          <el-button
                            type="text"
                            class="attachment-name"
                            :loading="previewing === file.url"
                            @click="preview(file)"
                            >{{ file.name || '预览附件' }}</el-button
                          >
                          <el-button
                            type="text"
                            icon="el-icon-download"
                            class="attachment-download-btn"
                            :loading="downloading === file.url"
                            @click.stop="download(file)"
                            >下载</el-button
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
              </div>
            </section>

            <section v-if="approvalSteps.length" class="detail-card approval-record-section">
              <h3><i class="el-icon-s-check" aria-hidden="true"></i>审批记录</h3>
              <div class="approval-step-list">
                <div
                  v-for="step in approvalSteps"
                  :key="step.stepNo"
                  class="approval-step"
                  :class="{
                    'is-current':
                      Number(step.stepNo) === Number(detail.approvalStep) && step.status === 'PENDING'
                  }"
                >
                  <div class="approval-step-head">
                    <strong>第{{ step.stepNo }}级 · {{ step.deptName }}</strong>
                    <el-tag size="mini" :type="approvalStepTag(step.status)">{{
                      approvalStepLabels[step.status] || step.status
                    }}</el-tag>
                    <el-tag
                      v-if="
                        Number(step.stepNo) === Number(detail.approvalStep) && step.status === 'PENDING'
                      "
                      size="mini"
                      type="warning"
                      >当前</el-tag
                    >
                  </div>
                  <p class="demand-muted">
                    主管：{{ approverNames(step) }}
                    <el-tag v-if="(step.approvers || []).length > 1" size="mini" type="info" effect="plain"
                      >或签</el-tag
                    >
                    <template v-if="step.actedByName"> · 处理人：{{ step.actedByName }}</template>
                  </p>
                  <p v-if="step.comment" class="demand-preline">意见：{{ step.comment }}</p>
                  <p v-if="step.actedAt" class="demand-muted">时间：{{ date(step.actedAt) }}</p>
                </div>
              </div>
            </section>
          </main>

          <aside v-show="!compact || pane === 'timeline'" class="detail-side">
            <div class="detail-side-head">
              <h3><i class="el-icon-time" aria-hidden="true"></i>处理时间线</h3>
              <span>{{ feed.length }} 条</span>
            </div>
            <div ref="timelineScroll" class="detail-feed detail-timeline-scroll">
              <el-timeline v-if="feed.length || nextStep">
                <el-timeline-item
                  v-for="item in feed"
                  :key="item.id"
                  :timestamp="date(item.createTime)"
                  placement="top"
                >
                  <div :class="['feed-item', { 'is-internal': kindMeta(item.kind).internal }]">
                    <div class="message-author">
                      {{ item.authorName }}
                      <el-tag size="mini" :type="kindMeta(item.kind).type">{{
                        kindMeta(item.kind).label
                      }}</el-tag>
                      <el-tag
                        v-if="kindMeta(item.kind).internal"
                        size="mini"
                        type="info"
                        effect="plain"
                        >仅内部</el-tag
                      >
                    </div>
                    <p class="demand-preline">{{ item.content }}</p>
                  </div>
                </el-timeline-item>
                <el-timeline-item
                  v-if="nextStep"
                  key="next-step"
                  hollow
                  placement="top"
                  :class="['is-next-step', 'is-' + nextStepTone]"
                  :data-next-step="nextStep.key"
                >
                  <div class="next-step-box" :class="'is-' + nextStepTone">
                    <div class="next-step-head">
                      <span class="next-step-tag">下一环节</span>
                      <span class="next-step-label">{{ nextStep.label }}</span>
                    </div>
                    <p v-if="nextStep.detail" class="next-step-detail">{{ nextStep.detail }}</p>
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
            </div>
          </aside>
        </div>
      </template>
      <div v-else-if="error && !loading" class="detail-error-state">
        <el-alert :title="error" type="error" :closable="false" />
      </div>
    </div>

    <el-dialog
      v-if="detail"
      :visible.sync="actionVisible"
      :title="actionTitle"
      :width="mobile ? '94%' : actionWidth"
      :fullscreen="mobile || actionMaximized"
      :append-to-body="true"
      :lock-scroll="false"
      :close-on-click-modal="false"
      v-dialog-window="{ handle: '.el-dialog__header', disabled: mobile || actionMaximized, resetKey: actionOpenSeq, resize: true, center: true, minWidth: 420, minHeight: 300 }"
      top="6vh"
      :custom-class="'demand-window demand-action-dialog action-' + actionDomKey + (actionMaximized ? ' is-maximized' : '')"
      @closed="onActionClosed"
    >
      <div slot="title" class="demand-window-title">
        <span class="el-dialog__title demand-window-title-text">{{ actionTitle }}</span>
        <demand-window-maximize v-if="!mobile" :maximized="actionMaximized" @toggle="toggleActionMaximized" />
        <i v-if="!mobile" class="el-icon-rank demand-window-grip" title="拖动窗口" aria-hidden="true"></i>
      </div>
      <div v-if="action === 'approval'" class="action-form">
        <p class="demand-muted">
          同一级任一主管通过即可；通过后进入下一级，最后一级通过后进入单据处理；驳回后需求结束。
        </p>
        <el-input
          v-model="approvalComment"
          type="textarea"
          :rows="4"
          maxlength="2000"
          show-word-limit
          placeholder="审批意见（驳回时必填）"
        />
      </div>

      <div v-else-if="action === 'followup'" class="action-form">
        <p class="demand-muted">
          提交后会回到经办人的待我处理，经办人回复后可在右侧时间线查看。
        </p>
        <el-input
          v-model="followupText"
          type="textarea"
          :rows="5"
          maxlength="10000"
          show-word-limit
          placeholder="补充说明或追问内容"
        />
      </div>

      <div v-else-if="action === 'reply'" class="action-form">
        <el-radio-group v-model="composerMode" size="small" class="composer-switch">
          <el-radio-button label="reply">{{
            mobile ? '正式回复' : '正式回复（选填，填报者可见）'
          }}</el-radio-button>
          <el-radio-button label="note">{{
            mobile ? '内部备注' : '内部备注（仅内部可见）'
          }}</el-radio-button>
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
          :rows="6"
          maxlength="10000"
          show-word-limit
          :placeholder="composerMode === 'note' ? '仅管理人员可见' : '发布后填报者即可查看'"
        />
      </div>

      <div v-else-if="action === 'assign'" class="action-form">
        <div class="assign-controls">
          <el-select
            v-model="handlerId"
            placeholder="选择已授权经办人"
            filterable
            clearable
            @change="handlerChanged"
            ><el-option
              v-for="member in handlers"
              :key="member.userId"
              :label="member.name"
              :value="member.userId"
          /></el-select>
          <el-date-picker
            v-model="dueAt"
            type="datetime"
            value-format="yyyy-MM-dd HH:mm:ss"
            placeholder="处理时限（选填）"
            :disabled="!handlerId"
            style="width: 100%"
          />
        </div>
        <div v-if="handlerId" class="due-quick">
          <el-button v-for="days in [1, 3, 7]" :key="days" size="mini" @click="setDueDays(days)"
            >+{{ days }}天</el-button
          >
          <el-button size="mini" @click="dueAt = ''">清除时限</el-button>
          <span v-if="detail.dueWarnHours" class="demand-muted"
            >临期阈值 {{ detail.dueWarnHours }} 小时</span
          >
        </div>
        <div v-if="detail.canUrge" class="action-urge">
          <p class="demand-muted">催办会通知当前经办人；同一需求每人每天只能催办一次。</p>
          <el-input v-model="urgeNote" maxlength="500" placeholder="催办附言（选填）" />
        </div>
      </div>

      <div v-else-if="action === 'extension'" class="action-form">
        <p class="demand-muted">
          当前处理时限 {{ date(detail.dueAt) }}；提交后由单据管理员审批，审批期间暂停临期与超期提醒。
        </p>
        <el-form label-position="top">
          <el-form-item label="申请新的处理时限" required>
            <el-date-picker
              v-model="extensionForm.dueAt"
              type="datetime"
              value-format="yyyy-MM-dd HH:mm:ss"
              placeholder="选择新的处理时限"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="延期原因" required>
            <el-input
              v-model="extensionForm.reason"
              type="textarea"
              :rows="3"
              maxlength="2000"
              show-word-limit
              placeholder="说明延期原因，便于单据管理员审批"
            />
          </el-form-item>
        </el-form>
      </div>

      <div v-else-if="action === 'extensionDecision'" class="action-form">
        <p class="demand-muted">
          经办人申请将处理时限从 {{ date(detail.dueAt) }} 延至
          {{ date(detail.extension && detail.extension.dueAt) }}。
        </p>
        <p v-if="detail.extension && detail.extension.reason" class="demand-preline">
          原因：{{ detail.extension.reason }}
        </p>
        <el-input
          v-model="extensionComment"
          type="textarea"
          :rows="3"
          maxlength="2000"
          show-word-limit
          placeholder="审批意见（选填）"
        />
      </div>

      <div v-else-if="action === 'outcome'" class="action-form">
        <el-form label-position="top">
          <el-form-item label="采纳结果" required>
            <el-select v-model="result.decision" placeholder="请选择采纳结果" @change="decisionChanged"
              ><el-option
                v-for="(label, key) in outcomeDecisions"
                :key="key"
                :label="label"
                :value="key"
            /></el-select>
          </el-form-item>
          <el-form-item label="采纳结果说明" required>
            <el-input v-model="result.reason" type="textarea" :rows="3" maxlength="10000" show-word-limit />
          </el-form-item>
          <el-form-item v-if="result.decision === 'ACCEPTED'" label="实施进度" required>
            <el-select v-model="result.progress"
              ><el-option
                v-for="(label, key) in implementationProgresses"
                :key="key"
                :label="label"
                :value="key"
            /></el-select>
          </el-form-item>
          <el-form-item
            v-if="result.progress === 'COMPLETED' && result.decision === 'ACCEPTED'"
            label="完成说明"
            required
          >
            <el-input v-model="result.completion" type="textarea" :rows="3" maxlength="10000" show-word-limit />
          </el-form-item>
        </el-form>
      </div>

      <div v-else-if="action === 'publication'" class="action-form">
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
        <el-alert
          v-if="publicationPublished"
          :title="publicationPublishedTitle"
          type="success"
          :closable="false"
        />
        <p class="demand-muted">
          发布后，所有可查看该收集单的登录人员都能在「需求公示」中打开这张工单；内部备注、草稿与操作记录不会公开。未处理完也可以发布。
        </p>
        <el-form label-position="top">
          <el-form-item label="公示方式">
            <el-radio-group v-model="publication.mode"
              ><el-radio-button label="FULL">完整工单</el-radio-button
              ><el-radio-button label="BRIEF">简要公示</el-radio-button></el-radio-group
            >
          </el-form-item>
          <template v-if="publication.mode === 'BRIEF'">
            <p class="demand-muted">
              简要公示默认由 AI 阅读整张工单（含填报内容、回复与审批记录）并开启深度思考后生成，可修改后再发布。
            </p>
            <el-form-item label="公示标题">
              <el-input v-model="publication.title" maxlength="200" />
            </el-form-item>
            <el-form-item label="需求摘要">
              <el-input v-model="publication.summary" type="textarea" :rows="3" maxlength="2000" />
            </el-form-item>
            <el-form-item label="正式说明与进展">
              <el-input v-model="publication.content" type="textarea" :rows="5" maxlength="20000" />
            </el-form-item>
            <p v-if="briefError" class="demand-muted brief-error">{{ briefError }}</p>
          </template>
        </el-form>
        <div class="action-manage-row">
          <el-button
            v-if="publication.mode === 'BRIEF'"
            :loading="generatingBrief"
            icon="el-icon-magic-stick"
            @click="generateBrief"
            >{{ generatingBrief ? 'AI 正在深度思考…' : 'AI 生成简要公示' }}</el-button
          >
          <el-button
            v-if="detail.publication && detail.publication.published"
            :loading="managingPublication"
            @click="togglePublicationArchive"
            >{{ detail.publication.archived ? '恢复公示' : '归档公示' }}</el-button
          >
          <el-button
            v-if="detail.canManage && detail.publication && detail.publication.published"
            type="danger"
            plain
            :loading="managingPublication"
            @click="removePublication"
            >删除公示</el-button
          >
        </div>
      </div>

      <span slot="footer" class="detail-actions action-dialog-footer">
        <template v-if="action === 'approval'">
          <el-button @click="actionVisible = false">取消</el-button>
          <el-button type="danger" plain :loading="saving" @click="saveApproval('REJECT')">驳回</el-button>
          <el-button type="primary" :loading="saving" @click="saveApproval('APPROVE')">通过</el-button>
        </template>
        <template v-else-if="action === 'followup'">
          <el-button @click="actionVisible = false">取消</el-button>
          <el-button type="primary" :loading="saving" @click="submitFollowUp">提交追问</el-button>
        </template>
        <template v-else-if="action === 'reply'">
          <el-button @click="actionVisible = false">取消</el-button>
          <el-button v-if="composerMode === 'reply'" :loading="saving" @click="saveReply('DRAFT')"
            >保存草稿</el-button
          >
          <el-button type="primary" :loading="saving" @click="saveReply(composerMode === 'note' ? 'NOTE' : 'REPLY')">{{
            composerMode === 'note' ? '保存内部备注' : '发布回复'
          }}</el-button>
        </template>
        <template v-else-if="action === 'assign'">
          <el-button v-if="detail.canUrge" :loading="saving" @click="urgeFromDialog">催办经办人</el-button>
          <el-button @click="actionVisible = false">取消</el-button>
          <el-button type="primary" :loading="saving" @click="saveAssign">保存分派</el-button>
        </template>
        <template v-else-if="action === 'extension'">
          <el-button @click="actionVisible = false">取消</el-button>
          <el-button type="primary" :loading="saving" @click="submitExtension">提交延期申请</el-button>
        </template>
        <template v-else-if="action === 'extensionDecision'">
          <el-button @click="actionVisible = false">取消</el-button>
          <el-button type="danger" plain :loading="saving" @click="saveExtensionDecision(false)"
            >驳回</el-button
          >
          <el-button type="primary" :loading="saving" @click="saveExtensionDecision(true)">同意延期</el-button>
        </template>
        <template v-else-if="action === 'outcome'">
          <el-button @click="actionVisible = false">取消</el-button>
          <el-button type="primary" :loading="saving" @click="saveOutcome">发布处理结果</el-button>
        </template>
        <template v-else-if="action === 'publication'">
          <el-button @click="actionVisible = false">关闭</el-button>
          <el-button v-if="publicationPublished" :loading="saving" @click="savePublication(false)"
            >撤回公示</el-button
          >
          <el-button
            v-else-if="!detail.publicationSkipped"
            :loading="saving"
            @click="skipAction"
            >不公示</el-button
          >
          <el-button type="primary" :loading="saving" @click="savePublication(true)">{{
            publicationPublished ? '更新公示' : detail.publicationSkipped ? '重新发布公示' : '发布公示'
          }}</el-button>
        </template>
      </span>
    </el-dialog>

    <el-dialog
      title="附件预览"
      :visible.sync="previewVisible"
      :width="mobile ? '94%' : '760px'"
      append-to-body
      @closed="clearPreview"
    >
      <div class="attachment-preview">
        <img v-if="previewKind === 'image' && previewUrl" :src="previewUrl" :alt="previewName" />
        <iframe
          v-else-if="previewKind === 'pdf' && previewUrl"
          :src="previewUrl"
          :title="previewName"
          class="attachment-preview-frame"
        ></iframe>
        <div v-else class="attachment-preview-empty">
          <i class="el-icon-document"></i>
          <p>{{ previewName }}</p>
          <p>该文件类型不支持在线预览，请下载后查看。</p>
        </div>
      </div>
      <span slot="footer"
        ><el-button @click="previewVisible = false">关闭</el-button
        ><el-button
          type="primary"
          :loading="!!previewFile && downloading === previewFile.url"
          @click="download(previewFile)"
          >下载附件</el-button
        ></span
      >
    </el-dialog>
  </el-dialog>
</template>
<script>
import {
  requestDetail,
  lookup,
  handlers as listHandlers,
  assign,
  urgeRequest,
  applyExtension,
  decideExtension,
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
import { decisions, progresses, implementationProgresses, outcomeDecisions, approvalStepStatuses, dueStatuses, extensionStatuses } from '@/utils/demand'
import DemandWindowMaximize from './DemandWindowMaximize'
export default {
  name: 'DemandDemandDetail',
  components: { DemandWindowMaximize },
  data() {
    return {
      visible: false,
      loading: false,
      saving: false,
      detail: null,
      error: '',
      composerMode: 'reply',
      mobile: window.innerWidth < 768,
      compact: window.innerWidth <= 960,
      maximized: false,
      detailOpenSeq: 0,
      actionMaximized: false,
      actionOpenSeq: 0,
      pane: 'content',
      action: '',
      actionVisible: false,
      id: '',
      anonymousReceipt: null,
      handlers: [],
      handlerId: '',
      dueAt: '',
      urgeNote: '',
      extensionForm: { dueAt: '', reason: '' },
      extensionComment: '',
      replyText: '',
      followupText: '',
      approvalComment: '',
      approvalStepLabels: approvalStepStatuses,
      previewVisible: false,
      previewUrl: '',
      previewName: '',
      previewFile: null,
      previewKind: '',
      previewing: '',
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
    availableActions() {
      const d = this.detail
      if (!d) return []
      const items = []
      if (d.canApprove)
        items.push({ key: 'approval', domKey: 'approval', label: '审批', shortLabel: '审批', primary: true })
      if (!d.collectOnly && d.canFollowUp)
        items.push({ key: 'followup', domKey: 'followup', label: '追问', shortLabel: '追问' })
      if (!d.collectOnly && d.canHandle)
        items.push({ key: 'reply', domKey: 'reply', label: '回复', shortLabel: '回复', primary: !d.canApprove })
      if (!d.collectOnly && d.canAssign)
        items.push({ key: 'assign', domKey: 'assign', label: '分派', shortLabel: '分派' })
      if (d.canApplyExtension)
        items.push({ key: 'extension', domKey: 'extension', label: '申请延期', shortLabel: '延期' })
      if (d.canDecideExtension)
        items.push({ key: 'extensionDecision', domKey: 'extension-decide', label: '延期审批' })
      if (!d.collectOnly && d.canHandle)
        items.push({ key: 'outcome', domKey: 'outcome', label: '采纳与实施', shortLabel: '采纳' })
      if (!d.collectOnly && (d.canPublish || d.canAssign))
        items.push({ key: 'publication', domKey: 'publication', label: '内部公示', shortLabel: '公示' })
      return items
    },
    actionTitle() {
      const titles = {
        approval: this.approvalActionTitle,
        followup: '追问经办人',
        reply: '回复与备注',
        assign: '经办分派',
        extension: '申请延期',
        extensionDecision: '延期审批',
        outcome: '采纳与实施',
        publication: '内部公示'
      }
      return titles[this.action] || '需求操作'
    },
    actionWidth() {
      const widths = {
        approval: '560px',
        followup: '560px',
        reply: '680px',
        assign: '600px',
        extension: '560px',
        extensionDecision: '560px',
        outcome: '680px',
        publication: '760px'
      }
      return widths[this.action] || '600px'
    },
    actionDomKey() {
      return this.action === 'extensionDecision' ? 'extension-decide' : this.action
    },
    showPublicationStatus() {
      const d = this.detail
      if (!d || d.collectOnly) return false
      return !!d.publication || !!d.canPublish || !!d.canAssign
    },
    publicationStatusText() {
      const d = this.detail || {}
      const p = d.publication
      if (!p) return d.publicationSkipped ? '不公示' : '未公示'
      if (p.archived) return '已归档'
      if (p.published) return '已公示'
      if (d.publicationSkipped) return '不公示'
      return '未公示'
    },
    publicationStatusType() {
      const text = this.publicationStatusText
      if (text === '已公示') return 'success'
      if (text === '不公示') return 'warning'
      return 'info'
    },
    publicationModeText() {
      const p = this.detail && this.detail.publication
      if (!p) return ''
      return p.mode === 'BRIEF' ? '简要公示' : '完整工单'
    },
    publicationBriefTitle() {
      const p = this.detail && this.detail.publication
      return p && p.mode === 'BRIEF' && p.title ? p.title : ''
    },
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
    extensionStatusLabel() {
      const ext = this.detail && this.detail.extension
      return (ext && extensionStatuses[ext.status]) || ''
    },
    extensionTagType() {
      const status = this.detail && this.detail.extension && this.detail.extension.status
      if (status === 'APPROVED') return 'success'
      if (status === 'REJECTED') return 'danger'
      return 'info'
    },
    deadlineTitle() {
      const d = this.detail || {}
      if (!d.dueAt) return '未设置处理时限'
      const label = d.dueStatus && d.dueStatus !== 'NONE' ? dueStatuses[d.dueStatus] || '' : ''
      const warn =
        d.dueWarnHours && ['NORMAL', 'DUE_SOON', 'OVERDUE'].includes(d.dueStatus)
          ? `（提前 ${d.dueWarnHours} 小时提醒）`
          : ''
      return `处理时限：${this.date(d.dueAt)}${label ? ' · ' + label : ''}${warn}`
    },
    deadlineType() {
      const status = this.detail && this.detail.dueStatus
      return status === 'OVERDUE' ? 'error' : status === 'DUE_SOON' ? 'warning' : 'info'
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
    nextStep() {
      return (this.detail && this.detail.nextStep) || null
    },
    nextStepTone() {
      return (this.nextStep && this.nextStep.tone) || 'info'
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
        this.actionVisible &&
        this.action === 'publication' &&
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
      this.compact = window.innerWidth <= 960
    },
    switchPane(pane) {
      this.pane = pane
      if (pane === 'timeline') this.$nextTick(this.scrollTimeline)
    },
    scrollTimeline() {
      const el = this.$refs.timelineScroll
      if (el) el.scrollTop = el.scrollHeight
    },
    openAction(key) {
      if (!this.detail) return
      this.action = key
      this.actionMaximized = false
      this.actionOpenSeq += 1
      if (key === 'reply') this.composerMode = 'reply'
      if (key === 'followup') this.followupText = ''
      if (key === 'approval') this.approvalComment = ''
      if (key === 'assign') this.urgeNote = ''
      if (key === 'extension') this.extensionForm = { dueAt: '', reason: '' }
      if (key === 'extensionDecision') this.extensionComment = ''
      this.actionVisible = true
    },
    onActionClosed() {
      this.urgeNote = ''
      this.actionMaximized = false
    },
    toggleMaximized() {
      this.maximized = !this.maximized
    },
    toggleActionMaximized() {
      this.actionMaximized = !this.actionMaximized
    },
    onDetailClosed() {
      this.actionVisible = false
      this.action = ''
      this.maximized = false
      this.actionMaximized = false
      this.previewVisible = false
      this.clearAttachments()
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
      this.action = ''
      this.actionVisible = false
      this.maximized = false
      this.actionMaximized = false
      this.detailOpenSeq += 1
      this.pane = 'content'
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
        this.dueAt = this.dateTimeValue(this.detail.dueAt)
        this.extensionForm = { dueAt: '', reason: '' }
        this.extensionComment = ''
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
        const messages = this.detail.messages || []
        const draft = messages.find((m) => m.kind === 'DRAFT')
        this.replyText = draft ? draft.content : ''
        if (this.detail.canAssign) {
          try {
            this.handlers = (await listHandlers(this.detail.formKey)).data || []
          } catch (e) {
            // 候选经办人加载失败不影响详情本身与已读同步。
            this.handlers = []
          }
        }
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
        this.$nextTick(this.scrollTimeline)
      }
    },
    async run(action, success, close = true) {
      this.saving = true
      try {
        await action()
        this.$message.success(success)
        if (close) this.actionVisible = false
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
    handlerChanged(value) {
      if (!value) {
        this.dueAt = ''
        return
      }
      if (!this.dueAt && this.detail && this.detail.handleDays)
        this.dueAt = this.daysFromNow(this.detail.handleDays)
    },
    setDueDays(days) {
      this.dueAt = this.daysFromNow(days)
    },
    daysFromNow(days) {
      const value = new Date(Date.now() + Number(days) * 86400000)
      const p = (n) => (n < 10 ? '0' : '') + n
      return `${value.getFullYear()}-${p(value.getMonth() + 1)}-${p(value.getDate())} ${p(
        value.getHours()
      )}:${p(value.getMinutes())}:00`
    },
    dateTimeValue(value) {
      if (!value) return ''
      const text = String(value).replace('T', ' ')
      const matched = /^(\d{4}-\d{2}-\d{2})[ ](\d{2}:\d{2})(:\d{2})?/.exec(text)
      return matched ? `${matched[1]} ${matched[2]}${matched[3] || ':00'}` : ''
    },
    saveAssign() {
      if (!this.handlerId && !this.detail.handlerId)
        return this.$message.warning('请选择经办人')
      return this.run(
        () =>
          assign(this.id, {
            handlerId: this.handlerId || null,
            dueAt: this.dueAt || null,
            revision: this.detail.revision
          }),
        '分派已保存'
      )
    },
    async urgeFromDialog() {
      if (!this.detail || !this.detail.canUrge) return
      this.saving = true
      try {
        await urgeRequest(this.id, { message: this.urgeNote })
        this.$message.success('已催办经办人')
        this.urgeNote = ''
        await this.reload()
        this.$emit('updated')
        this.notify()
      } finally {
        this.saving = false
      }
    },
    submitExtension() {
      if (!this.extensionForm.dueAt) return this.$message.warning('请选择新的处理时限')
      if (!this.extensionForm.reason.trim()) return this.$message.warning('请填写延期原因')
      return this.run(
        () =>
          applyExtension(this.id, {
            dueAt: this.extensionForm.dueAt,
            reason: this.extensionForm.reason
          }),
        '延期申请已提交'
      )
    },
    saveExtensionDecision(approve) {
      return this.run(
        () =>
          decideExtension(this.id, {
            approve,
            comment: this.extensionComment,
            revision: this.detail.revision
          }),
        approve ? '已同意延期' : '已驳回延期'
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
        kind === 'DRAFT' ? '草稿已保存' : kind === 'NOTE' ? '内部备注已保存' : '回复已发布',
        kind !== 'DRAFT'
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
        this.actionVisible = false
        await this.reload()
        this.$emit('updated')
        this.notify()
      } finally {
        this.managingPublication = false
      }
    },
    async removePublication() {
      const publication = this.detail && this.detail.publication
      if (!publication || !this.detail.canManage) return
      await this.$confirm(
        `确认删除公示「${this.detail.title}」？删除后不可恢复，需求保留并可重新发布。`,
        '删除公示',
        { type: 'warning', confirmButtonText: '删除' }
      )
      this.managingPublication = true
      try {
        await deletePublication(publication.id, { version: publication.version })
        this.$message.success('公示已删除')
        this.actionVisible = false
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
      const name = String(`${(file && file.name) || ''} ${(file && file.url) || ''}`).toLowerCase()
      return /\.(png|jpe?g|gif|bmp|webp|tiff?)(\?|#|$)/.test(name)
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
    previewKindOf(file) {
      if (this.isImage(file)) return 'image'
      const name = String(`${(file && file.name) || ''} ${(file && file.url) || ''}`).toLowerCase()
      return /\.pdf(\?|#|$)/.test(name) ? 'pdf' : 'other'
    },
    async preview(file) {
      if (!file || !this.validUrl(file.url)) return this.$message.error('附件未上传成功，无法预览')
      const kind = this.previewKindOf(file)
      if (kind === 'other') {
        this.clearPreview()
        this.previewKind = kind
        this.previewName = file.name || '附件预览'
        this.previewFile = file
        this.previewVisible = true
        return
      }
      if (this.previewing) return
      this.previewing = file.url
      try {
        const blob = await this.fetchBlob(file)
        if (!blob) return this.$message.error('附件无法预览或访问权限已变化')
        this.clearPreview()
        this.previewUrl = URL.createObjectURL(
          kind === 'pdf' ? new Blob([blob], { type: 'application/pdf' }) : blob
        )
        this.previewKind = kind
        this.previewName = file.name || '附件预览'
        this.previewFile = file
        this.previewVisible = true
      } catch (e) {
        this.$message.error((e && (e.msg || e.message)) || '附件无法预览或访问权限已变化')
      } finally {
        this.previewing = ''
      }
    },
    clearPreview() {
      if (this.previewUrl) URL.revokeObjectURL(this.previewUrl)
      this.previewUrl = ''
      this.previewName = ''
      this.previewFile = null
      this.previewKind = ''
      this.previewVisible = false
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
.detail-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: 0;
  box-sizing: border-box;
}
.detail-head {
  display: grid;
  flex: none;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-rows: auto auto;
  gap: 4px 14px;
  padding: 14px 20px 12px;
  border-bottom: 1px solid #e8edf5;
  background: #fbfcfe;
  cursor: grab;
  user-select: none;
}
.detail-head-main {
  grid-column: 1;
  grid-row: 1 / span 2;
  min-width: 0;
}
.detail-head-tools {
  display: flex;
  grid-column: 2;
  grid-row: 1;
  flex: none;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 2px;
  cursor: default;
}
.detail-title {
  margin: 0 0 4px;
  color: #1f2937;
  font-size: 19px;
  font-weight: 600;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.detail-request-no {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 4px;
  background: #edf3ff;
  color: #3370ff;
  font-size: 12px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.detail-meta {
  margin: 0;
  color: #606266;
  font-size: 12.5px;
  line-height: 1.65;
}
.detail-meta-sep {
  margin: 0 5px;
  color: #c0c4cc;
}
.detail-entry-by {
  margin-left: 6px;
  color: #909399;
}
.detail-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 6px;
}
.detail-close {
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
  font-size: 17px;
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
}
.detail-close:hover,
.detail-close:focus-visible {
  background: #f2f4f8;
  color: #303133;
  outline: none;
}
.detail-action-bar {
  display: flex;
  grid-column: 2;
  grid-row: 2;
  flex-wrap: wrap;
  align-items: center;
  align-self: start;
  justify-content: flex-end;
  gap: 6px;
  max-width: 100%;
  margin-top: 0;
  cursor: default;
}
.detail-action-bar .el-button {
  height: 30px;
  padding: 0 12px;
  border-radius: 6px;
  font-size: 12.5px;
}
.detail-action-bar .el-button + .el-button {
  margin-left: 0;
}
.detail-pane-switch {
  display: flex;
  flex: none;
  gap: 4px;
  margin: 10px 16px 0;
  padding: 3px;
  border-radius: 8px;
  background: #eef2f7;
}
.detail-pane-switch button {
  flex: 1;
  padding: 7px 12px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #606266;
  font-size: 13px;
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s, box-shadow 0.15s;
}
.detail-pane-switch button.is-active {
  background: #fff;
  color: #303133;
  font-weight: 500;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}
.detail-body {
  display: flex;
  flex: 1;
  min-height: 0;
  margin-top: 0;
  border-top: 0;
  background: #f6f8fb;
}
.detail-main {
  flex: 1;
  min-width: 0;
  padding: 16px 20px 24px;
  overflow-y: auto;
  box-sizing: border-box;
  scrollbar-width: thin;
  scrollbar-color: #c9d2e0 transparent;
}
.detail-main::-webkit-scrollbar,
.detail-timeline-scroll::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
.detail-main::-webkit-scrollbar-thumb,
.detail-timeline-scroll::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: #c9d2e0;
}
.detail-main::-webkit-scrollbar-track,
.detail-timeline-scroll::-webkit-scrollbar-track {
  background: transparent;
}
.detail-side {
  --side-pad-left: 20px;
  display: flex;
  flex: none;
  flex-direction: column;
  width: 340px;
  min-height: 0;
  margin: 0;
  padding: 14px 14px 20px var(--side-pad-left);
  border-left: 1px solid #e8edf5;
  border-radius: 0;
  box-sizing: border-box;
  background: #fbfcfe;
  color: #303133;
  font-family: inherit;
  font-size: 13px;
}
.detail-side-head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 8px;
}
.detail-side-head h3 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}
.detail-side-head h3 i {
  color: #3370ff;
  font-size: 14px;
}
.detail-side-head span {
  padding: 1px 7px;
  border-radius: 999px;
  background: #eef2f7;
  color: #606266;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.detail-timeline-scroll {
  flex: 1;
  min-height: 0;
  margin-left: calc(-1 * var(--side-pad-left));
  padding-left: var(--side-pad-left);
  padding-right: 4px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: #c9d2e0 transparent;
}
.detail-alert-stack {
  display: grid;
  gap: 8px;
  margin-bottom: 12px;
}
.detail-alert-stack .el-alert {
  border-radius: 6px;
}
.detail-card {
  margin-bottom: 12px;
  padding: 14px 16px;
  border: 1px solid #e6eaf2;
  border-radius: 12px;
  background: #fff;
}
.detail-card:last-child {
  margin-bottom: 0;
}
.detail-card h3 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 10px;
  color: #303133;
  font-size: 14px;
  font-weight: 600;
}
.detail-card h3 i {
  color: #3370ff;
  font-size: 14px;
}
.detail-status-list {
  display: grid;
  gap: 0;
  margin: 0;
}
.detail-status-row {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  gap: 16px;
  padding: 10px 0;
  border-bottom: 1px solid #eef1f6;
}
.detail-status-row:first-child {
  padding-top: 0;
}
.detail-status-row:last-child {
  padding-bottom: 0;
  border-bottom: 0;
}
.detail-status-row dt {
  color: #8a94a6;
  font-size: 12.5px;
  line-height: 1.7;
}
.detail-status-row dd {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  min-width: 0;
  margin: 0;
  line-height: 1.7;
}
.detail-status-row dd strong {
  font-size: 14px;
  font-weight: 600;
}
.detail-status-sub {
  color: #606266;
  font-size: 12.5px;
}
.detail-status-note {
  flex-basis: 100%;
  margin: 0;
  color: #606266;
  font-size: 12.5px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.original-fields {
  margin: 0;
}
.original-field {
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr);
  gap: 14px;
  padding: 10px 0;
  border-bottom: 1px solid #eef1f6;
}
.original-field:first-child {
  padding-top: 0;
}
.original-field:last-child {
  padding-bottom: 0;
  border-bottom: 0;
}
.field-label {
  color: #8a94a6;
  font-size: 12.5px;
  line-height: 1.65;
}
.field-content {
  min-width: 0;
  font-size: 13px;
  line-height: 1.65;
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
  width: 52px;
  height: 52px;
  border: 1px solid #e6eaf2;
  border-radius: 8px;
  background: #f5f7fa;
  object-fit: cover;
  cursor: pointer;
}
.attachment-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border: 1px solid #e6eaf2;
  border-radius: 8px;
  background: #f5f7fa;
  color: #909399;
  font-size: 20px;
  cursor: pointer;
}
.attachment-thumb:hover,
.attachment-icon:hover {
  border-color: #b9c9e8;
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
.attachment-download-btn {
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
.attachment-preview-frame {
  width: 100%;
  height: 70vh;
  border: 0;
}
.attachment-preview-empty {
  padding: 36px 0;
  color: #909399;
}
.attachment-preview-empty i {
  font-size: 42px;
}
.attachment-preview-empty p {
  margin: 8px 0 0;
  font-size: 14px;
}
.detail-feed ::v-deep .el-timeline {
  padding-left: 0;
}
.detail-feed ::v-deep .el-timeline-item__wrapper {
  padding-left: 0;
}
.detail-feed ::v-deep .el-timeline-item__node {
  left: calc(4px - var(--side-pad-left));
  width: 10px;
  height: 10px;
  border: 0;
  background: #3370ff;
  box-shadow: 0 0 0 2px #fff;
}
.detail-feed ::v-deep .el-timeline-item__tail {
  left: calc(8px - var(--side-pad-left));
  border-left-color: #e5eaf2;
}
.detail-feed .el-timeline-item {
  padding-bottom: 10px;
}
.detail-feed .el-timeline-item__timestamp {
  color: #8a94a6;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.feed-item {
  padding: 9px 10px;
  border: 1px solid #edf0f5;
  border-radius: 8px;
  background: #fff;
}
.feed-item.is-internal {
  border-color: transparent;
  background: #f4f6fa;
}
.message-author {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  font-size: 12.5px;
  font-weight: 500;
}
.feed-item p {
  margin: 4px 0 0;
  font-size: 12.5px;
  line-height: 1.6;
}
.detail-feed ::v-deep .el-timeline-item.is-next-step .el-timeline-item__node {
  left: calc(3px - var(--side-pad-left));
  width: 12px;
  height: 12px;
  border: 2px solid #3370ff;
  background: #fff;
  box-sizing: border-box;
}
.detail-feed ::v-deep .el-timeline-item.is-next-step.is-warning .el-timeline-item__node {
  border-color: #e6a23c;
}
.detail-feed ::v-deep .el-timeline-item.is-next-step.is-danger .el-timeline-item__node {
  border-color: #f56c6c;
}
.detail-feed ::v-deep .el-timeline-item.is-next-step.is-success .el-timeline-item__node {
  border-color: #67c23a;
}
.detail-feed ::v-deep .el-timeline-item.is-next-step.is-muted .el-timeline-item__node {
  border-color: #909399;
}
.next-step-box {
  padding: 9px 10px;
  border: 1px dashed #b3c7f7;
  border-radius: 8px;
  background: #f7faff;
}
.next-step-box.is-warning {
  border-color: #e6c58c;
  background: #fdf8ef;
}
.next-step-box.is-danger {
  border-color: #f3b6b6;
  background: #fef5f5;
}
.next-step-box.is-success {
  border-color: #b3dd9f;
  background: #f5fbf1;
}
.next-step-box.is-muted {
  border-color: #d3d7de;
  background: #f7f8fa;
}
.next-step-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  color: #303133;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.5;
}
.next-step-tag {
  display: inline-flex;
  align-items: center;
  padding: 0 6px;
  border: 1px solid currentColor;
  border-radius: 999px;
  color: #3370ff;
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
}
.next-step-box.is-warning .next-step-tag,
.next-step-box.is-warning .next-step-label {
  color: #b26a00;
}
.next-step-box.is-danger .next-step-tag,
.next-step-box.is-danger .next-step-label {
  color: #d9534f;
}
.next-step-box.is-success .next-step-tag,
.next-step-box.is-success .next-step-label {
  color: #529b2e;
}
.next-step-box.is-muted .next-step-tag,
.next-step-box.is-muted .next-step-label {
  color: #606266;
}
.next-step-detail {
  margin: 4px 0 0;
  color: #8f959e;
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.action-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.action-form > .demand-muted {
  margin: 0;
  line-height: 1.7;
}
.action-form .el-form-item:last-child {
  margin-bottom: 0;
}
.assign-controls {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.assign-controls .el-select {
  width: 100%;
}
.due-quick {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.due-quick .el-button + .el-button {
  margin-left: 0;
}
.action-urge {
  display: grid;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px dashed #e8edf5;
}
.action-urge .demand-muted {
  margin: 0;
}
.action-manage-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.action-manage-row .el-button + .el-button {
  margin-left: 0;
}
.composer-switch {
  align-self: flex-start;
}
.brief-error {
  color: #e6a23c;
}
.detail-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}
.detail-actions .el-button + .el-button {
  margin-left: 0;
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
.detail-error-state {
  padding: 24px;
}
@media (max-width: 1200px) {
  .detail-side {
    --side-pad-left: 18px;
    width: 300px;
    padding-left: var(--side-pad-left);
    padding-right: 12px;
  }
  .detail-main {
    padding-right: 18px;
  }
  .detail-status-row {
    grid-template-columns: 84px minmax(0, 1fr);
    gap: 12px;
  }
}
@media (max-width: 960px) {
  .detail-head {
    grid-template-rows: auto auto;
  }
  .detail-head-main {
    grid-row: 1;
  }
  .detail-action-bar {
    grid-column: 1 / -1;
    grid-row: 2;
    flex-wrap: nowrap;
    justify-content: flex-start;
    padding-bottom: 2px;
    overflow-x: auto;
  }
  .detail-action-bar .el-button {
    flex: none;
  }
  .detail-body {
    display: block;
  }
  .detail-main,
  .detail-side {
    height: 100%;
    padding: 14px 16px 22px;
    overflow-y: auto;
  }
  .detail-side {
    --side-pad-left: 16px;
    width: auto;
    border-left: 0;
    background: #f6f8fb;
  }
  .detail-side-head {
    position: sticky;
    top: 0;
    z-index: 1;
    padding-bottom: 10px;
    background: #f6f8fb;
  }
  .detail-status-row {
    grid-template-columns: 100px minmax(0, 1fr);
  }
}
@media (max-width: 767px) {
  .detail-head {
    gap: 4px 8px;
    padding: 12px 14px 8px;
  }
  .detail-title {
    margin-bottom: 5px;
    font-size: 19px;
    line-height: 1.32;
  }
  .detail-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 8px;
    font-size: 12px;
    line-height: 1.5;
  }
  .detail-meta-sep {
    display: none;
  }
  .detail-meta-item {
    display: inline-flex;
    align-items: center;
  }
  .detail-request-no {
    padding: 1px 6px;
    font-size: 11.5px;
  }
  .detail-entry-by {
    margin-left: 0;
  }
  .detail-tags {
    gap: 4px;
    margin-top: 7px;
  }
  .detail-tags .el-tag {
    height: 22px;
    padding: 0 7px;
    border-radius: 5px;
    font-size: 11px;
    line-height: 20px;
  }
  .detail-head-tools {
    gap: 4px;
  }
  .detail-close {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    font-size: 17px;
  }
  .detail-action-bar {
    gap: 6px;
    padding: 4px 0 2px;
    scroll-snap-type: x proximity;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
  }
  .detail-action-bar::-webkit-scrollbar {
    display: none;
  }
  .detail-action-bar .el-button {
    height: 40px;
    padding: 0 16px;
    border-radius: 999px;
    font-size: 13px;
    scroll-snap-align: start;
  }
  .detail-action-bar .el-button--default {
    background: #fff;
    border-color: #e3e8f0;
    color: #4a5160;
  }
  .detail-action-bar .el-button--primary {
    box-shadow: 0 3px 10px rgba(51, 112, 255, 0.22);
  }
  .detail-pane-switch {
    margin: 10px 14px 0;
    padding: 3px;
    border-radius: 10px;
  }
  .detail-pane-switch button {
    min-height: 40px;
    padding: 6px 10px;
    border-radius: 8px;
    font-size: 13px;
  }
  .detail-main,
  .detail-side {
    padding: 12px 14px 20px;
  }
  .detail-side {
    --side-pad-left: 14px;
  }
  .detail-card {
    margin-bottom: 10px;
    padding: 12px;
    border-radius: 12px;
  }
  .detail-card h3 {
    margin-bottom: 8px;
    font-size: 13.5px;
  }
  .detail-status-row {
    grid-template-columns: 72px minmax(0, 1fr);
    gap: 10px;
    padding: 8px 0;
  }
  .detail-status-row dt {
    color: #667085;
    font-size: 12px;
    line-height: 1.6;
  }
  .detail-status-row dd {
    line-height: 1.6;
  }
  .detail-status-row dd strong {
    font-size: 13.5px;
  }
  .detail-status-note {
    margin-top: 2px;
    font-size: 12px;
  }
  .original-field {
    grid-template-columns: 76px minmax(0, 1fr);
    gap: 10px;
    padding: 9px 0;
  }
  .field-label {
    color: #667085;
    font-size: 12px;
  }
  .field-content {
    font-size: 13px;
  }
  .detail-feed .el-timeline-item {
    padding-bottom: 12px;
  }
  .detail-feed .el-timeline-item__timestamp {
    color: #667085;
    font-size: 12px;
  }
  .feed-item {
    padding: 10px 12px;
    border-radius: 10px;
  }
  .message-author {
    font-size: 13px;
  }
  .feed-item p {
    font-size: 13px;
    line-height: 1.65;
  }
  .next-step-box {
    padding: 10px 12px;
    border-radius: 10px;
  }
  .next-step-head {
    font-size: 13px;
  }
  .next-step-detail {
    font-size: 12.5px;
    line-height: 1.65;
  }
  .action-form {
    gap: 12px;
  }
  .action-form > .demand-muted {
    font-size: 12.5px;
    line-height: 1.65;
  }
  .composer-switch {
    display: flex;
    align-self: stretch;
  }
  .composer-switch .el-radio-button {
    flex: 1 1 0;
    min-width: 0;
  }
  .composer-switch ::v-deep .el-radio-button__inner {
    width: 100%;
    padding: 10px 8px;
    font-size: 12.5px;
    line-height: 1.35;
    white-space: normal;
  }
  .action-dialog-footer {
    display: flex;
    width: 100%;
    flex-wrap: nowrap;
    gap: 8px;
  }
  .action-dialog-footer .el-button {
    flex: 1 1 0;
    min-width: 0;
    height: 40px;
    margin: 0;
    padding: 0 10px;
    white-space: nowrap;
  }
  .action-dialog-footer .el-button + .el-button {
    margin-left: 0;
  }
  .attachment-thumb,
  .attachment-icon {
    width: 46px;
    height: 46px;
  }
  .attachment-preview img {
    max-height: 60vh;
  }
  .attachment-preview-frame {
    height: 60vh;
  }
}
@media (max-width: 359px) {
  .detail-status-row,
  .original-field {
    grid-template-columns: minmax(0, 1fr);
    gap: 3px;
  }
}
</style>
