<template>
  <section class="demand-page" v-loading="loading">
    <template v-if="allowed"
      ><h1 class="demand-sr-title">{{ mode === 'admin' ? '后台管理' : '单据管理' }}</h1>
      <template v-if="canDocument">
        <template v-if="!selected">
          <el-tabs v-model="listTab" class="admin-list-tabs">
            <el-tab-pane label="收集单" name="forms">
          <div class="demand-toolbar">
            <div class="demand-pill-group" role="group" aria-label="按状态筛选收集单">
              <button
                v-for="item in statusOptions"
                :key="item.value"
                type="button"
                class="demand-pill"
                :class="{ 'is-active': statusFilter === item.value }"
                @click="statusFilter = item.value"
              >
                <span class="demand-pill-dot" :style="{ backgroundColor: item.color }" />{{ item.label }}
              </button>
            </div>
            <div class="demand-toolbar-end">
              <el-input v-model="keyword" placeholder="搜索收集单" clearable prefix-icon="el-icon-search" />
              <el-button v-if="isGlobal && mode === 'admin'" @click="$router.push('/project/my')">原表单后台</el-button>
            </div>
            <div class="admin-actions">
              <el-button v-if="isGlobal && mode === 'admin'" @click="openRoles">{{
                permissionApi ? '平台权限授权' : '后台管理员授权'
              }}</el-button
              ><el-button v-if="canCreate" type="primary" icon="el-icon-plus" @click="createVisible = true"
                >新建收集单</el-button
              >
            </div>
          </div>
          <div class="admin-form-list demand-card-grid">
            <article
              v-for="form in filtered"
              :key="form.formKey"
              class="demand-card demand-card-full"
              :class="{ 'is-voided': form.voided }"
            >
              <demand-card-cover label="需求收集" />
              <div class="demand-card-body">
                <div class="demand-card-title-row">
                  <h3
                    class="demand-card-title"
                    :class="{ 'is-clickable': canCreate }"
                    :title="plain(form.name)"
                    @click="canCreate && editOriginal(form)"
                  >
                    {{ plain(form.name) }}
                  </h3>
                </div>
                <p class="demand-card-desc" :title="form.summary || plain(form.description)">
                  {{ form.summary || plain(form.description) || '尚未配置需求收集说明' }}
                </p>
                <div class="demand-card-meta">
                  <span class="demand-card-status" :class="formStatus(form).className">
                    <span class="demand-card-status-dot" aria-hidden="true" />
                    <span>{{ formStatus(form).text }}</span>
                  </span>
                  <demand-managers :names="form.managerNames" />
                  <span class="demand-card-meta-end">
                    <span class="demand-card-count">{{
                      Number(form.demandCount) > 0 ? form.demandCount + ' 条需求' : '暂无需求'
                    }}</span>
                  </span>
                </div>
                <div class="demand-tags demand-card-tags">
                  <el-tag v-if="form.voided" size="small" type="danger">已作废</el-tag>
                  <el-tag v-if="form.collectOnly" size="small" type="info">只收集</el-tag>
                  <el-tag v-if="form.visibility === 'SELECTED'" size="small" type="warning">指定人员</el-tag>
                  <el-tag v-if="form.allowAnonymous" size="small" type="info">可匿名</el-tag>
                  <el-tag v-if="form.approvalMode === 'HIERARCHY'" size="small" type="warning">逐级审批</el-tag>
                  <el-tag
                    v-else-if="form.approvalMode === 'DIRECT' || form.requiresLeaderApproval"
                    size="small"
                    type="info"
                    >主管审批</el-tag
                  >
                </div>
              </div>
              <div class="demand-card-actions">
                <div class="demand-card-actions-main admin-card-actions">
                  <el-button
                    v-if="form.canManage"
                    size="mini"
                    class="demand-card-action is-secondary"
                    @click="openSettings(form, 'basic')"
                    >权限与设置</el-button
                  ><el-button
                    v-if="canCreate"
                    size="mini"
                    class="demand-card-action is-primary"
                    @click="editOriginal(form)"
                    >设计与发布</el-button
                  >
                </div>
                <el-dropdown
                  v-if="form.canManage"
                  class="demand-card-more"
                  trigger="click"
                  placement="bottom-end"
                  @command="handleCardCommand($event, form)"
                >
                  <button type="button" class="demand-card-more-trigger" aria-label="更多操作">
                    <i class="el-icon-more" aria-hidden="true" />
                  </button>
                  <el-dropdown-menu slot="dropdown" class="demand-card-more-menu" role="menu">
                    <el-dropdown-item command="requirements" role="menuitem">查看需求</el-dropdown-item>
                    <el-dropdown-item
                      v-if="form.visibility"
                      :command="form.voided ? 'restore' : 'void'"
                      role="menuitem"
                      :class="form.voided ? '' : 'is-warning'"
                      >{{ form.voided ? '恢复' : '作废' }}</el-dropdown-item
                    >
                    <el-dropdown-item
                      command="delete"
                      role="menuitem"
                      class="is-danger"
                      divided
                      >删除</el-dropdown-item
                    >
                  </el-dropdown-menu>
                </el-dropdown>
              </div>
            </article>
          </div>
          <el-empty v-if="!filtered.length" description="暂无收集单，请先新建" />
            </el-tab-pane>
            <el-tab-pane label="回收站" name="recycle" lazy>
              <div v-loading="recycleLoading" class="admin-recycle-panel">
                <div class="recycle-kind-tabs" role="tablist" aria-label="回收站分类">
                  <button
                    type="button"
                    role="tab"
                    class="recycle-kind-tab"
                    :class="{ 'is-active': recycleKind === 'forms' }"
                    :aria-selected="recycleKind === 'forms'"
                    @click="switchRecycleKind('forms')"
                  >
                    收集单
                  </button>
                  <button
                    type="button"
                    role="tab"
                    class="recycle-kind-tab"
                    :class="{ 'is-active': recycleKind === 'demands' }"
                    :aria-selected="recycleKind === 'demands'"
                    @click="switchRecycleKind('demands')"
                  >
                    需求
                  </button>
                </div>
                <template v-if="recycleKind === 'forms'">
                  <el-table ref="recycleTable" :data="recycleRows" empty-text="回收站为空">
                    <el-table-column label="收集单" :min-width="mobile ? 120 : 180">
                      <template slot-scope="s"
                        ><div class="recycle-title">{{ plain(s.row.name) }}</div>
                        <small class="demand-muted"
                          >删除于 {{ date(s.row.deletedAt)
                          }}<template v-if="mobile"> · 需求 {{ s.row.demandCount }} / 答卷 {{ s.row.dataCount }}</template></small
                        ></template
                      >
                    </el-table-column>
                    <el-table-column v-if="!mobile" prop="demandCount" label="需求" width="70" />
                    <el-table-column label="操作" :width="mobile ? 122 : 150">
                      <template slot-scope="s"
                        ><el-button v-if="s.row.canRestore" type="text" @click="restoreDeleted(s.row)"
                          >恢复</el-button
                        ><el-button
                          v-if="s.row.canPurge"
                          type="text"
                          class="danger-text"
                          :disabled="Number(s.row.demandCount) > 0 || Number(s.row.dataCount) > 0"
                          @click="purgeDeleted(s.row)"
                          >彻底删除</el-button
                        ></template
                      >
                    </el-table-column>
                  </el-table>
                  <p v-if="isGlobal" class="demand-muted recycle-tip">
                    已有需求或答卷的收集单不能彻底删除；请恢复后作废，或保留在回收站。
                  </p>
                </template>
                <div v-else v-loading="recycleDemandLoading" class="recycle-demand-panel">
                  <el-table ref="recycleDemandTable" :data="recycleDemandRows" empty-text="暂无已删除需求">
                    <el-table-column label="需求" :min-width="mobile ? 120 : 220">
                      <template slot-scope="s"
                        ><div class="recycle-title">{{ plain(s.row.title) || '未命名需求' }}</div>
                        <small class="demand-muted"
                          >{{ s.row.requestNo }}<template v-if="mobile"> · 删除于 {{ date(s.row.deletedAt) }}</template
                          ><template v-if="s.row.deletedByName"> · 删除人 {{ s.row.deletedByName }}</template></small
                        ></template
                      >
                    </el-table-column>
                    <el-table-column v-if="!mobile" label="所属收集单" :min-width="140">
                      <template slot-scope="s">{{ plain(s.row.formName) }}</template>
                    </el-table-column>
                    <el-table-column v-if="!mobile" label="填报人" width="110">
                      <template slot-scope="s">{{ s.row.submitterName || '—' }}</template>
                    </el-table-column>
                    <el-table-column v-if="!mobile" label="删除时间" width="150">
                      <template slot-scope="s">{{ date(s.row.deletedAt) }}</template>
                    </el-table-column>
                    <el-table-column label="操作" :width="mobile ? 122 : 150">
                      <template slot-scope="s"
                        ><el-button v-if="s.row.canRestore" type="text" @click="restoreDeletedDemand(s.row)"
                          >恢复</el-button
                        ><el-button
                          v-if="s.row.canPurge"
                          type="text"
                          class="danger-text"
                          @click="purgeDeletedDemand(s.row)"
                          >彻底删除</el-button
                        ></template
                      >
                    </el-table-column>
                  </el-table>
                  <p class="demand-muted recycle-tip">
                    仅显示可管理收集单下的已删除需求，恢复后回到原收集单，需求相关消息、公示、审批与处理记录一并恢复。{{
                      isGlobal ? '彻底删除将清理关联记录，原答卷仍保留在原表单数据中。' : ''
                    }}
                  </p>
                </div>
              </div>
            </el-tab-pane>
          </el-tabs>
        </template>
        <template v-else>
          <div class="collection-admin-head">
            <el-button class="demand-back" type="text" icon="el-icon-back" @click="closeSettings"
              >返回收集单</el-button
            >
            <div class="collection-admin-title">
              <h2>{{ plain(selected.name) }}</h2>
              <div class="demand-tags collection-admin-tags">
                <el-tag v-if="selected.voided" size="small" type="danger">已作废</el-tag>
                <el-tag
                  v-else
                  size="small"
                  :type="formStatus(selected).key === 'live' ? 'success' : 'info'"
                  >{{ formStatus(selected).text }}</el-tag
                >
                <el-tag v-if="selected.collectOnly" size="small" type="info">只收集</el-tag>
                <el-tag v-if="selected.visibility === 'SELECTED'" size="small" type="warning"
                  >指定人员</el-tag
                >
              </div>
            </div>
            <div class="collection-admin-actions">
              <el-button v-if="canCreate" size="small" @click="editOriginal(selected)"
                >设计与发布</el-button
              >
              <el-button v-if="selected.canManage" size="small" @click="toggleVoid(selected)">{{
                selected.voided ? '恢复收集单' : '作废收集单'
              }}</el-button>
              <el-button
                v-if="selected.canManage"
                size="small"
                type="danger"
                plain
                @click="deleteCollection(selected)"
                >删除收集单</el-button
              >
            </div>
          </div>
          <el-tabs v-model="activeTab" class="collection-admin-tabs" @tab-click="onTabClick">
            <el-tab-pane label="基本设置" name="basic">
              <div class="collection-tab-body">
                <el-form v-if="selected" label-position="top" class="collection-config-form">
                  <el-form-item label="收集说明"
                    ><el-input v-model="config.summary" type="textarea" :rows="3" maxlength="2000"
                  /></el-form-item>
                  <el-form-item label="填报范围"
                    ><el-radio-group v-model="config.visibility" @change="visibilityChanged"
                      ><el-radio label="LOGIN">全体登录用户</el-radio
                      ><el-radio label="SELECTED">指定人员</el-radio></el-radio-group
                    >
                  </el-form-item>
                  <el-form-item label="只收集"
                    ><el-switch v-model="config.collectOnly" />
                    <p class="demand-muted">
                      只收集信息，不进入回复、采纳和公示；未读时进入待我处理，已读后移出。
                    </p></el-form-item
                  >
                  <el-form-item label="允许匿名填写"
                    ><el-switch
                      v-model="config.allowAnonymous"
                      :disabled="
                        config.visibility === 'SELECTED' || config.approvalMode !== 'NONE'
                      "
                    />
                    <p class="demand-muted">
                      默认登录填写；指定人员或开启审批的收集单不能开放匿名。
                    </p></el-form-item
                  >
                  <el-form-item label="审批方式"
                    ><el-radio-group v-model="config.approvalMode" @change="approvalModeChanged"
                      ><el-radio label="NONE">不审批</el-radio
                      ><el-radio label="DIRECT">直属主管审批</el-radio
                      ><el-radio label="HIERARCHY">逐级审批</el-radio></el-radio-group
                    >
                    <p class="demand-muted">
                      不审批：提交后直接进入单据处理。直属主管：只审批填报人直属部门，任一名主管通过即可；填报人本人任部门主管的层级自动跳过。逐级审批：从填报人部门逐级向上，每级任一名主管通过；填报人本人任部门主管的层级与无主管的部门自动跳过。开启审批后匿名将自动关闭；开启主管审批后，各部门主管默认可在需求台账只读查看本部门及下级部门提交的需求。
                    </p></el-form-item
                  >
                  <el-form-item label="截止时间"
                    ><el-date-picker
                      v-model="config.endTime"
                      type="datetime"
                      value-format="yyyy-MM-dd HH:mm:ss"
                      placeholder="不设置则长期有效"
                      style="width: 100%"
                  /></el-form-item>
                  <el-form-item label="向首页开放"
                    ><el-switch v-model="config.published" />
                    <p class="demand-muted">
                      须同时在原表单设计器的“发布”页发布，才会进入员工可见列表。
                    </p></el-form-item
                  >
                  <div class="collection-save-bar">
                    <el-button type="primary" :loading="saving" @click="saveConfig"
                      >保存设置</el-button
                    >
                  </div>
                </el-form>
              </div>
            </el-tab-pane>
            <el-tab-pane label="轮次与必填" name="rounds">
              <div class="collection-tab-body">
                <el-form
                  v-if="selected"
                  v-loading="requiredLoading"
                  label-position="top"
                  class="collection-config-form"
                >
                  <el-form-item label="轮次模式"
                    ><el-radio-group v-model="config.roundMode"
                      ><el-radio label="SINGLE">不启用轮次</el-radio
                      ><el-radio label="PERIODIC">周期</el-radio></el-radio-group
                    >
                    <p class="demand-muted">
                      不启用轮次时以整单截止时间为准；周期会按锚点自动开启下一轮。
                    </p></el-form-item
                  >
                  <el-form-item v-if="config.roundMode === 'PERIODIC'" label="周期"
                    ><el-radio-group v-model="config.roundPeriod" @change="roundPeriodChanged"
                      ><el-radio label="DAILY">每天</el-radio
                      ><el-radio label="WEEKLY">每周</el-radio
                      ><el-radio label="MONTH">每月</el-radio
                      ><el-radio label="QUARTER">每季度</el-radio></el-radio-group
                    ></el-form-item
                  >
                  <el-form-item
                    v-if="config.roundMode === 'PERIODIC' && config.roundPeriod === 'WEEKLY'"
                    label="每周几"
                    ><el-select v-model="config.roundDay" style="width: 100%"
                      ><el-option
                        v-for="day in weekDays"
                        :key="day.value"
                        :label="day.label"
                        :value="day.value" /></el-select
                  ></el-form-item>
                  <el-form-item
                    v-if="
                      config.roundMode === 'PERIODIC' &&
                      (config.roundPeriod === 'MONTH' || config.roundPeriod === 'QUARTER')
                    "
                    label="周期锚点"
                    ><el-radio-group v-model="config.roundAnchorDirection"
                      ><el-radio label="START">从周期开始</el-radio
                      ><el-radio label="END">从周期结束倒数</el-radio
                      ><el-radio label="NONE">不指定（沿用原周期）</el-radio></el-radio-group
                    ><el-input-number
                      v-if="config.roundAnchorDirection !== 'NONE'"
                      v-model="config.roundAnchorDay"
                      :min="1"
                      :max="config.roundPeriod === 'QUARTER' ? 90 : 31"
                      :controls="false"
                      style="width: 100px; margin-left: 10px" /><span
                      v-if="config.roundAnchorDirection !== 'NONE'"
                      class="demand-muted"
                      style="margin-left: 6px"
                      >天（1=第一天/最后一天）</span
                    ></el-form-item
                  >
                  <el-form-item v-if="config.roundMode === 'PERIODIC'" label="本轮截止"
                    ><p class="demand-muted">
                      按周期锚点自动计算，不单独填写。
                    </p></el-form-item
                  >
                  <el-form-item v-if="config.roundMode !== 'NONE'" label="提醒方式"
                    ><el-radio-group v-model="config.reminderMode"
                      ><el-radio label="NONE">不提醒</el-radio
                      ><el-radio label="DEFAULT">截止前提醒</el-radio
                      ><el-radio label="STRONG">每日提醒</el-radio></el-radio-group
                    ></el-form-item
                  >
                  <el-divider content-position="left">必填</el-divider>
                  <div class="member-required-panel">
                    <div class="member-required-head">
                      <el-checkbox
                        v-model="requiredRequireMembers"
                        @change="saveRequireMembers"
                        >可填报成员全部必填</el-checkbox
                      >
                      <span class="demand-muted">
                        「必填」列在「成员与权限」页签勾选；成员名单与完成情况见「必填统计」页签。
                      </span>
                    </div>
                  </div>
                  <div class="collection-save-bar">
                    <el-button type="primary" :loading="saving" @click="saveConfig"
                      >保存设置</el-button
                    >
                  </div>
                </el-form>
              </div>
            </el-tab-pane>
            <el-tab-pane label="必填统计" name="required">
              <div
                v-if="selected"
                v-loading="requiredLoading"
                class="collection-tab-body required-stats-tab"
              >
                <div class="required-stats-head">
                  <div class="required-stats-meta">
                    <p class="demand-muted">
                      轮次：{{ roundModeText }}；本轮截止：{{ requiredEndText }}；提醒：{{
                        reminderText
                      }}
                    </p>
                    <p class="demand-muted">
                      手动提醒会写入站内消息，并按钉钉推送设置同步发送「待填报提醒」；同一成员同一轮每日仅一次，自动提醒不受影响。
                    </p>
                  </div>
                  <div class="required-stats-actions">
                    <el-button
                      size="small"
                      icon="el-icon-refresh"
                      :loading="requiredLoading"
                      @click="loadRequired"
                      >刷新</el-button
                    >
                    <el-button
                      type="primary"
                      size="small"
                      icon="el-icon-bell"
                      :loading="remindingAll"
                      :disabled="!canRemindAll"
                      @click="remindAllPending"
                      >一键提醒未提交（{{ requiredStats.pending }}）</el-button
                    >
                  </div>
                </div>
                <p class="required-stats-summary">
                  必填 {{ requiredStats.total }} · 已提交 {{ requiredStats.submitted }} · 未提交
                  {{ requiredStats.pending }} · 匿名提交 {{ requiredStats.anonymous
                  }}（匿名不计入完成）
                </p>
                <div class="member-required-table-wrap">
                  <el-table :data="requiredMembers" size="mini" empty-text="本轮暂无必填人">
                    <el-table-column prop="name" label="姓名" min-width="90" />
                    <el-table-column
                      prop="departments"
                      label="部门"
                      min-width="120"
                      show-overflow-tooltip
                    />
                    <el-table-column label="来源" min-width="110">
                      <template slot-scope="s">{{ sourceText(s.row.sources) }}</template>
                    </el-table-column>
                    <el-table-column label="状态" width="80">
                      <template slot-scope="s">
                        <el-tag size="mini" :type="s.row.submitted ? 'success' : 'warning'">{{
                          s.row.submitted ? '已提交' : '未提交'
                        }}</el-tag>
                      </template>
                    </el-table-column>
                    <el-table-column label="操作" width="96" align="center">
                      <template slot-scope="s">
                        <el-button
                          v-if="!s.row.submitted"
                          type="text"
                          size="mini"
                          :loading="remindingUserId === String(s.row.userId)"
                          :disabled="!!s.row.remindedToday || remindingAll"
                          @click="remindOne(s.row)"
                          >{{ s.row.remindedToday ? '今日已提醒' : '提醒' }}</el-button
                        >
                        <span v-else class="demand-muted">—</span>
                      </template>
                    </el-table-column>
                  </el-table>
                </div>
              </div>
            </el-tab-pane>
            <el-tab-pane label="成员与权限" name="members">
              <div v-if="selected" v-loading="memberLoading" class="collection-tab-body">
                <p class="demand-muted">
                  填报、经办与管理权限分别授予，可同时拥有；「管理」即可管理/可公示。查看权限按本部门或全部需求只读查看，「仅主管」只授予部门主管。启用主管审批的收集单，部门主管默认只读查看本部门（含下级）需求，改回不审批后自动收回；此处「查看」用于额外授权或扩大范围。下表同时列出成员与部门授权，类型列区分，全选与一键保存对两类同时生效。成员与部门授权取并集，部门授权默认包含下级部门。创建人默认是单据管理员；单据管理员可在待我处理查看本收集单全部未办结需求，并分派、公示、跳过公示、代填处理结果。每个收集单至少保留一名有效单据管理员。
                </p>
                <div class="member-combo">
                  <el-popover
                    ref="memberPopover"
                    v-model="comboVisible"
                    trigger="manual"
                    placement="bottom-start"
                    :width="comboPanelWidth"
                    :visible-arrow="false"
                    popper-class="member-tree-popper"
                    @show="syncComboPanelWidth"
                  >
                    <div class="member-tree-panel" @keydown.esc.stop="closeCombo">
                      <el-tree
                        ref="memberTree"
                        class="member-tree"
                        :data="comboTree"
                        node-key="id"
                        default-expand-all
                        :indent="mobile ? 12 : 18"
                        :filter-node-method="filterComboNode"
                        empty-text="暂无部门或成员"
                      >
                        <template slot-scope="{ data }"
                          ><div
                            class="member-tree-row"
                            :class="['is-' + data.type, { 'is-added': isComboAdded(data) }]"
                          >
                            <template v-if="data.type !== 'group'">
                              <el-tag
                                size="mini"
                                :type="data.type === 'department' ? 'success' : 'info'"
                                >{{ data.type === 'department' ? '部门' : '成员' }}</el-tag
                              >
                              <span class="member-tree-name" :title="comboNodeTitle(data)">{{
                                data.name
                              }}</span>
                              <span class="member-tree-hint">{{ comboNodeHint(data) }}</span>
                              <button
                                type="button"
                                class="member-tree-circle"
                                :class="{ 'is-added': isComboAdded(data) }"
                                :disabled="isComboAdded(data)"
                                :aria-label="comboCircleLabel(data)"
                                @click.stop="addComboNode(data)"
                              >
                                <i v-if="isComboAdded(data)" class="el-icon-check" />
                              </button>
                            </template>
                            <template v-else>
                              <span class="member-tree-name">{{ data.name }}</span>
                              <span class="member-tree-hint">{{ comboNodeHint(data) }}</span>
                            </template>
                          </div></template
                        >
                      </el-tree>
                    </div>
                    <el-input
                      slot="reference"
                      ref="comboInput"
                      v-model="comboText"
                      clearable
                      prefix-icon="el-icon-search"
                      placeholder="搜索部门或成员，点击圆圈添加"
                      @focus="openCombo"
                      @click.native="openCombo"
                      @keydown.esc.native.stop="closeCombo"
                    />
                  </el-popover>
                  <p class="demand-muted member-combo-tip">
                    点击部门行展开或收起，点击圆圈加入下表；部门授权默认包含下级部门。
                  </p>
                </div>
                <div class="member-bulk-bar">
                  <el-checkbox
                    v-model="selectAllFill"
                    :indeterminate="fillIndeterminate"
                    :disabled="!grantRows.length"
                    >全选可填报</el-checkbox
                  ><el-checkbox
                    v-model="selectAllHandle"
                    :indeterminate="handleIndeterminate"
                    :disabled="!grantRows.length"
                    >全选可经办</el-checkbox
                  ><el-checkbox
                    v-model="selectAllManage"
                    :indeterminate="manageIndeterminate"
                    :disabled="!grantRows.length"
                    >全选可管理</el-checkbox
                  ><el-checkbox
                    v-model="selectAllRequired"
                    :indeterminate="requiredIndeterminate"
                    :disabled="!grantRows.length"
                    >全选必填</el-checkbox
                  ><el-button
                    type="primary"
                    :loading="bulkSaving"
                    :disabled="!grantRows.length"
                    @click="saveAllGrants"
                    >一键保存</el-button
                  >
                </div>
                <div class="member-grant-table-wrap">
                  <el-table
                    class="demand-table-compact member-grant-table"
                    :data="grantRows"
                    :row-key="grantRowKey"
                    size="mini"
                    border
                    :max-height="grantTableMaxHeight"
                    empty-text="暂无授权，请先添加成员或部门"
                  >
                    <el-table-column v-if="!mobile" label="类型" width="50" align="center">
                      <template slot-scope="s">
                        <el-tag
                          size="mini"
                          :type="s.row.rowType === 'department' ? 'success' : 'info'"
                          >{{ s.row.rowType === 'department' ? '部门' : '成员' }}</el-tag
                        >
                      </template>
                    </el-table-column>
                    <el-table-column label="名称" :min-width="mobile ? 120 : 130">
                      <template slot-scope="s">
                        <div class="member-grant-name" :title="grantLabel(s.row)">
                          <el-tag
                            v-if="mobile"
                            size="mini"
                            :type="s.row.rowType === 'department' ? 'success' : 'info'"
                            >{{ s.row.rowType === 'department' ? '部门' : '成员' }}</el-tag
                          ><span class="member-grant-name-text">{{ s.row.name }}</span
                          ><span
                            v-if="s.row.rowType === 'department' && !mobile"
                            class="demand-muted member-grant-count"
                            >（含下级 {{ Number(s.row.memberCount || 0) }} 人）</span
                          >
                        </div>
                        <div v-if="mobile" class="member-grant-flags">
                          <el-checkbox
                            v-model="s.row.canFill"
                            :disabled="s.row.required"
                            :aria-label="s.row.name + '可填报'"
                            >填报</el-checkbox
                          >
                          <el-checkbox
                            v-model="s.row.canHandle"
                            :aria-label="s.row.name + '可经办'"
                            >经办</el-checkbox
                          >
                          <el-checkbox
                            v-model="s.row.canManage"
                            :aria-label="s.row.name + '可管理/可公示'"
                            >管理</el-checkbox
                          >
                          <el-checkbox
                            v-model="s.row.required"
                            :aria-label="s.row.name + '必填'"
                            @change="onRequiredChange(s.row, $event)"
                            >必填</el-checkbox
                          >
                          <div class="member-grant-view">
                            <el-select
                              v-model="s.row.viewScope"
                              size="mini"
                              class="member-view-select"
                              :aria-label="s.row.name + '查看范围'"
                              ><el-option label="不可查看" value="NONE" /><el-option
                                label="本部门"
                                value="DEPT" /><el-option
                                label="全部"
                                value="ALL"
                            /></el-select>
                            <el-checkbox
                              v-if="s.row.rowType === 'department'"
                              v-model="s.row.viewLeaderOnly"
                              :disabled="s.row.viewScope === 'NONE'"
                              :aria-label="s.row.name + '仅部门主管'"
                              >仅主管</el-checkbox
                            >
                          </div>
                        </div>
                      </template>
                    </el-table-column>
                    <el-table-column v-if="!mobile" label="填报" width="52" align="center">
                      <template slot-scope="s"
                        ><el-checkbox
                          v-model="s.row.canFill"
                          :disabled="s.row.required"
                          :aria-label="s.row.name + '可填报'"
                      /></template>
                    </el-table-column>
                    <el-table-column v-if="!mobile" label="经办" width="52" align="center">
                      <template slot-scope="s"
                        ><el-checkbox
                          v-model="s.row.canHandle"
                          :aria-label="s.row.name + '可经办'"
                      /></template>
                    </el-table-column>
                    <el-table-column v-if="!mobile" label="管理" width="52" align="center">
                      <template slot-scope="s"
                        ><el-checkbox
                          v-model="s.row.canManage"
                          :aria-label="s.row.name + '可管理/可公示'"
                      /></template>
                    </el-table-column>
                    <el-table-column v-if="!mobile" label="必填" width="52" align="center">
                      <template slot-scope="s"
                        ><el-checkbox
                          v-model="s.row.required"
                          :aria-label="s.row.name + '必填'"
                          @change="onRequiredChange(s.row, $event)"
                      /></template>
                    </el-table-column>
                    <el-table-column v-if="!mobile" label="查看" width="120" align="center">
                      <template slot-scope="s">
                        <el-select
                          v-model="s.row.viewScope"
                          size="mini"
                          class="member-view-select"
                          :aria-label="s.row.name + '查看范围'"
                          ><el-option label="不可查看" value="NONE" /><el-option
                            label="本部门"
                            value="DEPT" /><el-option
                            label="全部"
                            value="ALL"
                        /></el-select>
                        <el-checkbox
                          v-if="s.row.rowType === 'department'"
                          v-model="s.row.viewLeaderOnly"
                          :disabled="s.row.viewScope === 'NONE'"
                          class="member-view-leader"
                          :aria-label="s.row.name + '仅部门主管'"
                          >仅主管</el-checkbox
                        >
                      </template>
                    </el-table-column>
                    <el-table-column label="操作" :width="mobile ? 60 : 90" align="center">
                      <template slot-scope="s">
                        <div class="member-grant-actions">
                          <el-button
                            type="text"
                            size="mini"
                            :loading="saving"
                            @click="saveGrantRow(s.row)"
                            >保存</el-button
                          ><el-button
                            type="text"
                            size="mini"
                            class="danger-text"
                            :loading="saving"
                            @click="removeGrantRow(s.row)"
                            >移除</el-button
                          >
                        </div>
                      </template>
                    </el-table-column>
                  </el-table>
                </div>
                <div class="department-tools">
                  <span class="demand-muted">部门授权默认包含下级部门；成员数按在职账户统计。</span>
                  <el-button v-if="isGlobal" type="text" @click="openDepartmentImport"
                    >导入部门目录</el-button
                  >
                </div>
              </div>
            </el-tab-pane>
            <el-tab-pane label="处理时限" name="deadline">
              <div class="collection-tab-body">
                <el-form v-if="selected" label-position="top" class="collection-config-form">
                  <el-form-item label="默认处理天数"
                    ><el-input-number
                      v-model="config.handleDays"
                      :min="1"
                      :max="365"
                      :controls="false"
                      placeholder="不预填"
                      style="width: 160px"
                    />
                    <p class="demand-muted">
                      分派经办人时自动带出「当前时间 + 天数」作为处理时限，留空则不预填；分派时仍可单独修改。
                    </p></el-form-item
                  >
                  <el-form-item label="临期提醒阈值（小时）"
                    ><el-input-number
                      v-model="config.dueWarnHours"
                      :min="1"
                      :max="720"
                      :controls="false"
                      style="width: 160px"
                    />
                    <p class="demand-muted">
                      距处理时限不足该小时数时标记「临期」并提醒经办人。
                    </p></el-form-item
                  >
                  <el-form-item label="时限自动提醒"
                    ><el-radio-group v-model="config.handleReminderMode"
                      ><el-radio label="DEFAULT">每日提醒临期与超期</el-radio
                      ><el-radio label="NONE">不自动提醒</el-radio></el-radio-group
                    >
                    <p class="demand-muted">
                      只提醒经办人本人；单据管理员可在需求详情手动催办，延期由经办人申请、单据管理员审批。
                    </p></el-form-item
                  >
                  <div class="collection-save-bar">
                    <el-button type="primary" :loading="saving" @click="saveConfig"
                      >保存设置</el-button
                    >
                  </div>
                </el-form>
              </div>
            </el-tab-pane>
            <el-tab-pane label="显示列" name="columns">
              <div class="collection-tab-body">
                <demand-column-config-panel
                  v-if="selected && activeTab === 'columns'"
                  :form-key="selected.formKey"
                  :form-name="plain(selected.name)"
                  @saved="afterColumnSaved"
                />
              </div>
            </el-tab-pane>
            <el-tab-pane label="需求与公示" name="data">
              <div v-if="selected" class="collection-tab-body collection-data-tab">
                <div class="collection-data-stats">
                  <div class="collection-data-stat">
                    <strong>{{ Number(selected.demandCount || 0) }}</strong>
                    <span>需求总数</span>
                  </div>
                  <div class="collection-data-stat">
                    <strong>{{ formStatus(selected).text }}</strong>
                    <span>当前状态</span>
                  </div>
                  <div class="collection-data-stat">
                    <strong>{{
                      selected.visibility === 'SELECTED' ? '指定人员' : '全体登录用户'
                    }}</strong>
                    <span>填报范围</span>
                  </div>
                </div>
                <p class="demand-muted">
                  需求明细、公示、录入和批量导入在需求台账中处理；这里只提供入口。
                </p>
                <div class="collection-data-actions">
                  <el-button type="primary" @click="openRequirements(selected)">全部需求</el-button>
                  <el-button @click="openPublications(selected)">已公示</el-button>
                </div>
              </div>
            </el-tab-pane>
          </el-tabs>
        </template>
      </template>
      <el-dialog title="新建需求收集单" :visible.sync="createVisible" :width="dialogWidth" :close-on-click-modal="false"
        ><el-form label-position="top"
          ><el-form-item label="收集单名称"><el-input v-model="createForm.name" maxlength="100" /></el-form-item
          ><el-form-item label="说明"
            ><el-input
              v-model="createForm.description"
              type="textarea"
              :rows="3"
              maxlength="2000" /></el-form-item></el-form
        ><span slot="footer"
          ><el-button @click="createVisible = false">取消</el-button
          ><el-button type="primary" :loading="saving" @click="create">创建并设计</el-button></span
        ></el-dialog
      >
      <el-dialog
        title="导入部门目录"
        :visible.sync="departmentImportVisible"
        :width="dialogWidth"
        append-to-body
      >
        <p class="demand-muted">
          粘贴 JSON：departments 为部门清单，members 为用户部门关系。replace=true 时会停用未出现的部门并重建成员关系；成员可用 userId 或唯一姓名 userName。
        </p>
        <el-input
          v-model="departmentImportText"
          type="textarea"
          :rows="12"
          placeholder='{"replace":true,"departments":[{"key":"tech","name":"技术部","parentKey":null}],"members":[{"userId":910004,"deptKeys":["tech"]}]}'
        />
        <span slot="footer">
          <el-button @click="departmentImportVisible = false">取消</el-button>
          <el-button type="primary" :loading="departmentImportSaving" @click="importDepartmentTree">导入</el-button>
        </span>
      </el-dialog>
      <el-drawer
        :title="permissionApi ? '平台权限授权' : '后台管理员授权'"
        :visible.sync="rolesVisible"
        :size="drawerWidth"
        custom-class="demand-detail-drawer"
        ><template v-if="permissionApi">
          <p class="demand-muted">
            平台权限可独立授予：单据管理含新建收集单、设计发布与 AI 协作；用户管理（组织架构）维护部门、成员与部门主管；首页排序可在首页拖动调整所有用户看到的收集单顺序。单据级「管理」只能管理本单，不能建单；原用户管理页已隐藏。后台管理仅全局管理员可见。
          </p>
          <div class="member-picker">
            <el-select
              v-model="roleUserId"
              filterable
              remote
              :remote-method="searchUsers"
              placeholder="选择人员"
              style="width: 100%"
              ><el-option v-for="user in candidates" :key="user.id" :label="user.name" :value="user.id" /></el-select
            ><el-button type="primary" :loading="saving" @click="addPermissionUser">添加人员</el-button>
          </div>
          <div class="permission-matrix">
            <div class="permission-matrix-head" :style="permissionGridStyle">
              <span>人员</span
              ><span v-for="definition in permissionDefinitions" :key="definition.key" :title="definition.description">{{
                definition.name
              }}</span
              ><span>操作</span>
            </div>
            <div v-for="row in permissionRows" :key="row.userId" class="permission-matrix-row" :style="permissionGridStyle">
              <strong :title="row.name">{{ row.name }}</strong
              ><span v-for="definition in permissionDefinitions" :key="definition.key" class="permission-cell">
                <el-checkbox
                  v-model="row.capabilities"
                  :label="definition.key"
                  :aria-label="definition.name"
                  :title="definition.description"
                />
              </span>
              <span class="permission-actions"
                ><el-button type="text" size="mini" :loading="saving" @click="savePermissionRow(row)">保存</el-button
                ><el-button type="text" size="mini" class="danger-text" :loading="saving" @click="revokePermissionRow(row)"
                  >撤销</el-button
                ></span
              >
            </div>
            <el-empty v-if="!permissionRows.length" :image-size="60" description="暂无授权用户" />
          </div>
          <div class="permission-global-only">
            <p class="demand-muted">全局管理员专属：</p>
            <el-tag v-for="item in globalOnly" :key="item.key" size="small" type="info" :title="item.description">{{
              item.name
            }}</el-tag>
          </div>
          <p class="demand-muted">原系统超级管理员和配置项管理员拥有全局权限，不在此列表内。</p></template
        ><template v-else
          ><p class="demand-muted">
            后台管理员可进入后台并创建收集单；仅能看到本人创建或授予可管理的收集单，仍可按填报权限正常填报。
          </p>
          <div class="member-picker">
            <el-select
              v-model="roleUserId"
              filterable
              remote
              :remote-method="searchUsers"
              placeholder="选择人员"
              style="width: 100%"
              ><el-option v-for="user in candidates" :key="user.id" :label="user.name" :value="user.id" /></el-select
            ><el-button type="primary" :loading="saving" @click="grantRole">授予后台管理</el-button>
          </div>
          <div v-for="role in roleRows" :key="role.userId" class="member-row">
            <strong>{{ role.name }}</strong
            ><el-button type="text" :loading="saving" @click="revokeRole(role)">撤销后台管理</el-button>
          </div>
          <p class="demand-muted">原系统超级管理员和配置项管理员拥有全局权限，不在此列表内，也不受本列表撤权影响。</p></template
        ></el-drawer
      ></template
    ><el-result v-else icon="warning" title="无后台管理权限" sub-title="请使用具有管理权限的账户访问。" />
  </section>
</template>
<script>
import * as api from '@/api/demand'
import { createFormRequest } from '@/api/project/form'
import { refreshDemand } from '@/utils/demand'
import DemandCardCover from './components/DemandCardCover'
import DemandColumnConfigPanel from './components/DemandColumnConfigPanel'
import DemandManagers from './components/DemandManagers'
export default {
  name: 'DemandAdmin',
  props: {
    mode: { type: String, default: 'admin' }
  },
  components: {
    DemandCardCover,
    DemandColumnConfigPanel,
    DemandManagers
  },
  data() {
    return {
      allowed: false,
      isGlobal: false,
      canCreate: false,
      canDocument: false,
      permissionApi: false,
      permissionDefinitions: [],
      globalOnly: [],
      permissionRows: [],
      loading: false,
      saving: false,
      bulkSaving: false,
      forms: [],
      keyword: '',
      statusFilter: '',
      statusOptions: [
        { value: '', label: '全部', color: '#3370ff' },
        { value: 'live', label: '已开放', color: '#409eff' },
        { value: 'idle', label: '未开放', color: '#909399' },
        { value: 'voided', label: '已作废', color: '#f56c6c' }
      ],
      selected: null,
      config: {},
      activeTab: 'basic',
      weekDays: [
        { value: 1, label: '周一' },
        { value: 2, label: '周二' },
        { value: 3, label: '周三' },
        { value: 4, label: '周四' },
        { value: 5, label: '周五' },
        { value: 6, label: '周六' },
        { value: 7, label: '周日' }
      ],
      memberRows: [],
      memberLoading: false,
      membersLoadedKey: '',
      candidates: [],
      departmentRows: [],
      departmentList: [],
      departmentRoster: [],
      comboText: '',
      comboVisible: false,
      comboPanelWidth: 360,
      requiredData: null,
      requiredRequireMembers: false,
      requiredLoading: false,
      remindingUserId: '',
      remindingAll: false,
      departmentImportVisible: false,
      departmentImportText: '',
      departmentImportSaving: false,
      rolesVisible: false,
      roleRows: [],
      roleUserId: '',
      listTab: 'forms',
      recycleKind: 'forms',
      recycleRows: [],
      recycleLoading: false,
      recycleDemandRows: [],
      recycleDemandLoading: false,
      createVisible: false,
      createForm: { name: '', description: '' },
      mobile: window.innerWidth < 768,
      viewportHeight: window.innerHeight
    }
  },
  computed: {
    filtered() {
      return this.forms.filter((form) => {
        const keywordMatch = this.plain(form.name).includes(this.keyword)
        const statusMatch = !this.statusFilter || this.formStatus(form).key === this.statusFilter
        return keywordMatch && statusMatch
      })
    },
    dialogWidth() {
      return this.mobile ? '94%' : '520px'
    },
    drawerWidth() {
      return this.mobile ? '100%' : '560px'
    },
    permissionGridStyle() {
      const count = Math.max(1, this.permissionDefinitions.length)
      return { gridTemplateColumns: `110px repeat(${count}, minmax(84px, 1fr)) 108px` }
    },
    grantRows() {
      // 只拼接原对象引用，表格内的 v-model 才能直接改两套数组
      return [...this.departmentRows, ...this.memberRows]
    },
    comboTree() {
      // 只依赖部门目录与名册；不要依赖授权行，否则每次添加都会重建树并丢失展开/滚动状态
      const nodes = new Map()
      this.departmentList.forEach((department) => {
        nodes.set(department.deptKey, {
          id: 'dept:' + department.deptKey,
          type: 'department',
          deptKey: department.deptKey,
          name: department.name,
          label: this.departmentLabel(department),
          memberCount: department.memberCount,
          children: []
        })
      })
      const roots = []
      this.departmentList.forEach((department) => {
        const node = nodes.get(department.deptKey)
        const parent = department.parentKey ? nodes.get(department.parentKey) : null
        if (parent && parent !== node) parent.children.push(node)
        else roots.push(node)
      })
      const unassigned = []
      this.departmentRoster.forEach((row) => {
        const node = {
          id: 'member:' + row.userId + ':' + (row.deptKey || 'none'),
          type: 'member',
          userId: String(row.userId),
          name: row.name,
          label: row.name,
          children: []
        }
        const parent = row.deptKey ? nodes.get(row.deptKey) : null
        if (parent) parent.children.push(node)
        else unassigned.push(node)
      })
      if (unassigned.length)
        roots.push({
          id: 'group:unassigned',
          type: 'group',
          name: '未分配部门',
          label: '未分配部门',
          children: unassigned
        })
      return roots
    },
    grantTableMaxHeight() {
      return Math.max(240, this.viewportHeight - (this.mobile ? 470 : 440))
    },
    roundModeText() {
      const data = this.requiredData || {}
      const mode = data.roundMode || 'SINGLE'
      if (mode !== 'PERIODIC') return '不启用轮次'
      if (data.roundPeriod === 'DAILY') return '周期（每天）'
      if (data.roundPeriod === 'WEEKLY') return '周期（每周）'
      if (data.roundPeriod === 'QUARTER') return '周期（每季度）'
      return '周期（每月）'
    },
    requiredEndText() {
      const data = this.requiredData || {}
      const end = data.roundDeadline || data.roundEndTime
      return end ? String(end).replace('T', ' ').substring(0, 16) : '长期有效'
    },
    reminderText() {
      const mode = this.requiredData && this.requiredData.reminderMode
      if (mode === 'NONE') return '不提醒'
      return mode === 'STRONG' ? '每日提醒' : '截止前提醒'
    },
    requiredStats() {
      return (
        (this.requiredData && this.requiredData.stats) || {
          total: 0,
          submitted: 0,
          pending: 0,
          anonymous: 0
        }
      )
    },
    requiredMembers() {
      return (this.requiredData && this.requiredData.members) || []
    },
    canRemindAll() {
      return (
        this.requiredMembers.some((row) => !row.submitted && !row.remindedToday) &&
        !this.remindingAll &&
        !this.remindingUserId
      )
    },
    selectAllFill: {
      get() {
        return this.grantRows.length > 0 && this.grantRows.every((r) => r.canFill)
      },
      set(value) {
        this.grantRows.forEach((r) => {
          if (!value && r.required) return
          r.canFill = value
        })
      }
    },
    selectAllRequired: {
      get() {
        return this.grantRows.length > 0 && this.grantRows.every((r) => r.required)
      },
      set(value) {
        this.grantRows.forEach((r) => {
          r.required = value
          if (value) r.canFill = true
        })
      }
    },
    requiredIndeterminate() {
      return !this.selectAllRequired && this.grantRows.some((r) => r.required)
    },
    selectAllHandle: {
      get() {
        return this.grantRows.length > 0 && this.grantRows.every((r) => r.canHandle)
      },
      set(value) {
        this.grantRows.forEach((r) => {
          r.canHandle = value
        })
      }
    },
    fillIndeterminate() {
      return !this.selectAllFill && this.grantRows.some((r) => r.canFill)
    },
    handleIndeterminate() {
      return !this.selectAllHandle && this.grantRows.some((r) => r.canHandle)
    },
    selectAllManage: {
      get() {
        return this.grantRows.length > 0 && this.grantRows.every((r) => r.canManage)
      },
      set(value) {
        this.grantRows.forEach((r) => {
          r.canManage = value
        })
      }
    },
    manageIndeterminate() {
      return !this.selectAllManage && this.grantRows.some((r) => r.canManage)
    },
    hasManager() {
      return this.grantRows.some(
        (r) => r.canManage && (r.rowType === 'member' || Number(r.memberCount) > 0)
      )
    }
  },
  watch: {
    comboText(value) {
      this.applyComboFilter(value)
    },
    '$route.query.form'() {
      this.applyRoute()
    },
    '$route.query.tab'() {
      if (!this.selected) return
      const tab = this.normalizeTab(this.$route.query.tab)
      if (this.activeTab !== tab) {
        this.activeTab = tab
        this.onTabEnter(tab)
      }
    },
    activeTab(value) {
      if (this.selected) this.syncSettingsRoute()
    },
    listTab(value) {
      if (value === 'recycle') {
        if (this.recycleKind === 'demands') this.loadRecycleDemands()
        else this.loadRecycle()
      }
    }
  },
  async created() {
    this.loading = true
    try {
      const permissions = await refreshDemand()
      this.isGlobal = !!permissions.global
      this.canDocument = !!permissions.documentAccess || this.isGlobal
      this.canCreate = !!permissions.formManage || this.isGlobal
      this.permissionApi = !!permissions.permissionApi
      this.allowed = this.mode === 'admin' ? this.isGlobal : this.canDocument
      if (this.allowed) await this.load()
    } finally {
      this.loading = false
    }
    window.addEventListener('resize', this.resize)
    this.applyRoute()
  },
  mounted() {
    document.addEventListener('mousedown', this.onComboOutside)
  },
  beforeDestroy() {
    window.removeEventListener('resize', this.resize)
    document.removeEventListener('mousedown', this.onComboOutside)
  },
  methods: {
    resize() {
      this.mobile = window.innerWidth < 768
      this.viewportHeight = window.innerHeight
      if (this.comboVisible) this.syncComboPanelWidth()
    },
    plain(v) {
      return new DOMParser().parseFromString(v || '', 'text/html').body.textContent || ''
    },
    async load() {
      this.forms = (await api.adminForms()).data
    },
    async refreshManagerNames() {
      if (!this.selected) return
      const key = this.selected.formKey
      try {
        const rows = (await api.adminForms()).data || []
        const row = rows.find((item) => item.formKey === key)
        if (!row) return
        const names = row.managerNames || []
        this.forms.forEach((form) => {
          if (form.formKey === key) this.$set(form, 'managerNames', names)
        })
        if (this.selected && this.selected.formKey === key)
          this.$set(this.selected, 'managerNames', names)
      } catch (e) {
        // 管理员姓名刷新失败不影响权限保存结果，下次加载列表时恢复。
      }
    },
    async create() {
      if (!this.createForm.name.trim()) return this.$message.warning('请填写收集单名称')
      this.saving = true
      try {
        const r = await createFormRequest({ ...this.createForm, type: 'ORDINARY' })
        await api.configureForm(r.data.formKey, {
          summary: this.createForm.description,
          visibility: 'LOGIN',
          collectOnly: false,
          allowAnonymous: false,
          published: false
        })
        this.createVisible = false
        this.editOriginal(r.data)
      } finally {
        this.saving = false
      }
    },
    editOriginal(form) {
      this.$router.push({ path: '/project/form', query: { key: form.formKey } })
    },
    formStatus(form) {
      if (form.voided) return { key: 'voided', text: '已停止', className: 'is-voided' }
      if (form.published && Number(form.status) === 2)
        return { key: 'live', text: '已开放', className: 'is-live' }
      return { key: 'idle', text: '未开放', className: 'is-idle' }
    },
    handleCardCommand(command, form) {
      if (command === 'requirements') return this.openRequirements(form)
      if (command === 'void' || command === 'restore') return this.toggleVoid(form)
      if (command === 'delete') return this.deleteCollection(form)
    },
    normalizeTab(value) {
      return ['basic', 'rounds', 'required', 'members', 'deadline', 'columns', 'data'].includes(
        value
      )
        ? value
        : 'basic'
    },
    initConfig(form) {
      const period = ['DAILY', 'WEEKLY', 'MONTH', 'QUARTER'].includes(form.roundPeriod)
        ? form.roundPeriod
        : 'MONTH'
      const roundDay = form.roundDay == null ? null : Number(form.roundDay)
      const weeklyDay =
        period === 'WEEKLY' ? Math.min(7, Math.max(1, Number(roundDay || 1))) : roundDay
      this.config = {
        summary: form.summary || '',
        visibility: form.visibility || 'LOGIN',
        collectOnly: !!form.collectOnly,
        allowAnonymous: !!form.allowAnonymous,
        published: !!form.published,
        endTime: form.endTime ? String(form.endTime).replace('T', ' ').substring(0, 19) : null,
        roundMode: form.roundMode === 'PERIODIC' ? 'PERIODIC' : 'SINGLE',
        roundPeriod: period,
        roundDay: weeklyDay,
        roundAnchorDirection:
          period === 'WEEKLY' ? 'START' : roundDay == null ? 'NONE' : roundDay < 0 ? 'END' : 'START',
        roundAnchorDay: roundDay == null ? 1 : Math.max(1, Math.abs(roundDay)),
        reminderMode: form.reminderMode || 'DEFAULT',
        handleDays: form.handleDays == null ? null : Number(form.handleDays),
        dueWarnHours: form.dueWarnHours == null ? 24 : Number(form.dueWarnHours),
        handleReminderMode: form.handleReminderMode || 'DEFAULT',
        requireMembers: !!form.requireMembers,
        approvalMode: form.approvalMode || (form.requiresLeaderApproval ? 'DIRECT' : 'NONE'),
        requiresLeaderApproval: !!form.requiresLeaderApproval,
        revision: form.revision || 0
      }
    },
    openSettings(form, tab = 'basic') {
      if (!form || !form.formKey) return
      this.selected = form
      this.initConfig(form)
      this.activeTab = this.normalizeTab(tab)
      this.syncSettingsRoute()
      this.onTabEnter(this.activeTab)
    },
    // 兼容旧入口；新卡片只使用“权限与设置”。
    openConfig(form) {
      this.openSettings(form, 'basic')
    },
    closeSettings() {
      this.selected = null
      this.config = {}
      this.activeTab = 'basic'
      this.requiredData = null
      this.requiredRequireMembers = false
      this.remindingUserId = ''
      this.remindingAll = false
      this.memberRows = []
      this.departmentRows = []
      this.membersLoadedKey = ''
      this.comboVisible = false
      this.comboText = ''
      this.syncSettingsRoute()
    },
    applyRoute() {
      const key = String(this.$route.query.form || '')
      if (!key) {
        if (this.selected) this.closeSettings()
        return
      }
      if (!this.forms.length) return
      const form = this.forms.find((item) => item.formKey === key)
      if (!form) {
        if (this.selected) this.closeSettings()
        this.$message.warning('收集单不存在或无权管理')
        return
      }
      const tab = this.normalizeTab(this.$route.query.tab)
      if (!this.selected || this.selected.formKey !== key) {
        this.openSettings(form, tab)
      } else if (this.activeTab !== tab) {
        this.activeTab = tab
        this.onTabEnter(tab)
      }
    },
    refreshSelected() {
      if (!this.selected) return
      const refreshed = this.forms.find((item) => item.formKey === this.selected.formKey)
      if (refreshed) {
        this.selected = refreshed
        this.initConfig(refreshed)
      } else {
        this.closeSettings()
      }
    },
    syncSettingsRoute() {
      const query = { ...this.$route.query }
      if (this.selected) {
        query.form = this.selected.formKey
        query.tab = this.activeTab
      } else {
        delete query.form
        delete query.tab
      }
      const current = this.$route.query || {}
      if (
        String(current.form || '') === String(query.form || '') &&
        String(current.tab || '') === String(query.tab || '')
      )
        return
      this.$router.replace({ path: this.$route.path, query }).catch(() => {})
    },
    onTabClick(tab) {
      if (!this.selected) return
      this.onTabEnter(tab.name)
      this.syncSettingsRoute()
    },
    onTabEnter(tab) {
      if (!this.selected) return
      if (tab === 'members' && this.membersLoadedKey !== this.selected.formKey) {
        this.loadMembersData(this.selected)
      }
      if (tab === 'rounds' || tab === 'required') this.loadRequired()
    },
    roundPeriodChanged(period) {
      if (period === 'WEEKLY') {
        const day = Number(this.config.roundDay)
        if (!day || day < 1 || day > 7) this.config.roundDay = 1
      } else if (period === 'MONTH' || period === 'QUARTER') {
        const max = period === 'QUARTER' ? 90 : 31
        const day = Number(this.config.roundAnchorDay)
        if (!day || day < 1 || day > max) this.config.roundAnchorDay = 1
        if (!['START', 'END', 'NONE'].includes(this.config.roundAnchorDirection)) {
          this.config.roundAnchorDirection = 'START'
        }
      }
    },
    approvalModeChanged(value) {
      if (value !== 'NONE') this.config.allowAnonymous = false
    },
    visibilityChanged(value) {
      if (value === 'SELECTED') this.config.allowAnonymous = false
    },
    async saveConfig() {
      const roundMode = this.config.roundMode === 'PERIODIC' ? 'PERIODIC' : 'SINGLE'
      const payload = {
        ...this.config,
        handleDays:
          this.config.handleDays === null ||
          this.config.handleDays === undefined ||
          this.config.handleDays === ''
            ? null
            : Number(this.config.handleDays),
        dueWarnHours: this.config.dueWarnHours ? Number(this.config.dueWarnHours) : 24,
        roundMode,
        requiresLeaderApproval: this.config.approvalMode !== 'NONE'
      }
      delete payload.roundEndTime
      delete payload.requireMembers
      if (roundMode === 'SINGLE') {
        payload.roundPeriod = null
        payload.roundDay = null
      } else {
        payload.roundPeriod = this.config.roundPeriod || 'MONTH'
        if (payload.roundPeriod === 'WEEKLY') {
          const day = Number(this.config.roundDay)
          if (!day || day < 1 || day > 7) return this.$message.warning('请选择每周几')
          payload.roundDay = day
        } else if (payload.roundPeriod === 'MONTH' || payload.roundPeriod === 'QUARTER') {
          if (this.config.roundAnchorDirection === 'NONE') {
            // 历史周期未设置锚点时保持空值，后端沿用原按月/季推进，不重置进行中的轮次。
            payload.roundDay = null
          } else {
            const max = payload.roundPeriod === 'QUARTER' ? 90 : 31
            const day = Number(this.config.roundAnchorDay || 0)
            if (!day || day < 1 || day > max) return this.$message.warning(`请填写 1-${max} 的锚点天数`)
            payload.roundDay = this.config.roundAnchorDirection === 'END' ? -day : day
          }
        } else {
          payload.roundDay = null
        }
      }
      this.saving = true
      try {
        await api.configureForm(this.selected.formKey, payload)
        this.$message.success('配置已保存')
        await this.load()
        const refreshed = this.forms.find((item) => item.formKey === this.selected.formKey)
        if (refreshed) {
          this.selected = refreshed
          this.initConfig(refreshed)
        }
      } finally {
        this.saving = false
      }
    },
    async loadRequired() {
      if (!this.selected) return
      this.requiredLoading = true
      try {
        const data = (await api.requiredMembers(this.selected.formKey)).data || {}
        this.requiredData = data
        this.requiredRequireMembers = !!data.requireMembers
      } catch (e) {
        this.$message.error(e.msg || '必填人加载失败')
      } finally {
        this.requiredLoading = false
      }
    },
    sourceText(sources) {
      const labels = { USER: '组织成员', DEPT: '按部门', MEMBER: '收集单成员' }
      return (sources || []).map((source) => labels[source] || source).join('、')
    },
    async remindOne(row) {
      if (!this.selected || !row || row.submitted || row.remindedToday) return
      this.remindingUserId = String(row.userId)
      try {
        const data =
          (await api.remindRequired(this.selected.formKey, {
            userIds: [String(row.userId)]
          })).data || {}
        if (Number(data.sent) > 0) this.$message.success(`已提醒 ${row.name || '该成员'}`)
        else this.$message.info('该成员今日已提醒或已提交，无需重复提醒')
        await this.loadRequired()
      } catch (e) {
        this.$message.error(e.msg || '提醒发送失败')
      } finally {
        this.remindingUserId = ''
      }
    },
    async remindAllPending() {
      if (!this.selected) return
      const targets = this.requiredMembers.filter((row) => !row.submitted && !row.remindedToday)
      if (!targets.length) return this.$message.info('没有需要提醒的未提交必填人')
      try {
        await this.$confirm(
          `将向 ${targets.length} 名未提交必填人发送待填报提醒，今日已提醒过的成员会自动跳过。确认继续？`,
          '一键提醒',
          { type: 'warning', confirmButtonText: '发送提醒', cancelButtonText: '取消' }
        )
      } catch (e) {
        return
      }
      this.remindingAll = true
      try {
        const data =
          (await api.remindRequired(this.selected.formKey, {})).data || {}
        const sent = Number(data.sent) || 0
        const skipped = Number(data.skipped) || 0
        if (sent > 0)
          this.$message.success(
            skipped > 0 ? `已提醒 ${sent} 人，${skipped} 人已跳过` : `已提醒 ${sent} 人`
          )
        else
          this.$message.info(
            `未发送新提醒${skipped > 0 ? `，${skipped} 人今日已提醒或已提交` : ''}`
          )
        await this.loadRequired()
      } catch (e) {
        this.$message.error(e.msg || '提醒发送失败')
      } finally {
        this.remindingAll = false
      }
    },
    async toggleVoid(form) {
      const makeVoid = !form.voided
      const action = makeVoid ? '作废' : '恢复'
      try {
        await this.$confirm(
          makeVoid
            ? `作废后「${this.plain(form.name)}」将停止收集并从员工入口隐藏，已有需求保留，可在后台恢复。确认作废？`
            : `恢复后「${this.plain(form.name)}」将按原收集配置继续开放。确认恢复？`,
          `${action}收集单`,
          { type: 'warning', confirmButtonText: `确认${action}`, cancelButtonText: '取消' }
        )
      } catch (e) {
        return
      }
      this.saving = true
      try {
        await api.voidForm(form.formKey, { voided: makeVoid })
        this.$message.success(makeVoid ? '收集单已作废' : '收集单已恢复')
        await this.load()
        this.refreshSelected()
      } finally {
        this.saving = false
      }
    },
    async deleteCollection(form) {
      const demands = Number(form.demandCount || 0)
      if (!form || !form.canManage) return
      try {
        await this.$confirm(
          demands > 0
            ? `「${this.plain(form.name)}」已有 ${demands} 条需求，删除后进入回收站，需求与答卷保留；建议先作废。确认删除？`
            : `确认将「${this.plain(form.name)}」删除到回收站？`,
          '删除收集单',
          { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' }
        )
      } catch (e) {
        return
      }
      this.saving = true
      try {
        const r = await api.deleteCollection(form.formKey)
        const count = Number((r.data && r.data.demandCount) || 0)
        this.$message.success(count > 0 ? '已移入回收站，需求与答卷已保留' : '已移入回收站')
        await this.load()
        if (this.selected && this.selected.formKey === form.formKey) this.closeSettings()
      } finally {
        this.saving = false
      }
    },
    switchRecycleKind(kind) {
      if (kind === this.recycleKind) return
      this.recycleKind = kind
      if (kind === 'demands') this.loadRecycleDemands()
      else this.loadRecycle()
    },
    async loadRecycle() {
      this.recycleLoading = true
      try {
        this.recycleRows = (await api.deletedForms()).data || []
        this.$nextTick(() => {
          if (this.$refs.recycleTable) this.$refs.recycleTable.doLayout()
        })
      } finally {
        this.recycleLoading = false
      }
    },
    async loadRecycleDemands() {
      this.recycleDemandLoading = true
      try {
        this.recycleDemandRows = (await api.deletedRequests()).data || []
        this.$nextTick(() => {
          if (this.$refs.recycleDemandTable) this.$refs.recycleDemandTable.doLayout()
        })
      } finally {
        this.recycleDemandLoading = false
      }
    },
    async restoreDeletedDemand(row) {
      if (!row || !row.canRestore) return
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
      this.saving = true
      try {
        await api.restoreRequest(row.id)
        this.$message.success('需求已恢复')
        await this.loadRecycleDemands()
        await this.load()
      } finally {
        this.saving = false
      }
    },
    async purgeDeletedDemand(row) {
      if (!row || !row.canPurge) return
      const rawName = row.title || ''
      const displayName = this.plain(rawName) || row.requestNo || '未命名需求'
      try {
        await this.$prompt(`彻底删除不可恢复，关联消息、公示、审批与处理记录将一并清理，原答卷保留。请输入需求标题「${displayName}」确认。`, '彻底删除需求', {
          confirmButtonText: '确认删除',
          cancelButtonText: '取消',
          inputValidator: (value) => value === rawName || '标题不一致'
        })
      } catch (e) {
        return
      }
      this.saving = true
      try {
        await api.purgeRequest(row.id)
        this.$message.success('需求已彻底删除，原答卷仍保留')
        await this.loadRecycleDemands()
      } finally {
        this.saving = false
      }
    },
    async restoreDeleted(row) {
      if (!row || !row.canRestore) return
      try {
        await this.$confirm(`确认恢复「${this.plain(row.name)}」？`, '恢复收集单', {
          type: 'warning',
          confirmButtonText: '确认恢复',
          cancelButtonText: '取消'
        })
      } catch (e) {
        return
      }
      this.saving = true
      try {
        await api.restoreCollection(row.formKey)
        this.$message.success('收集单已恢复')
        await this.loadRecycle()
        await this.load()
      } finally {
        this.saving = false
      }
    },
    async purgeDeleted(row) {
      if (!row || !row.canPurge) return
      if (Number(row.demandCount) > 0 || Number(row.dataCount) > 0) return
      const name = this.plain(row.name)
      try {
        await this.$prompt(`彻底删除不可恢复。请输入收集单名称「${name}」确认。`, '彻底删除', {
          confirmButtonText: '确认删除',
          cancelButtonText: '取消',
          inputValidator: (value) => value === name || '名称不一致'
        })
      } catch (e) {
        return
      }
      this.saving = true
      try {
        await api.purgeCollection(row.formKey)
        this.$message.success('收集单已彻底删除')
        await this.loadRecycle()
      } finally {
        this.saving = false
      }
    },
    async openMembers(form) {
      this.openSettings(form, 'members')
    },
    async loadMembersData(form) {
      if (!form || !form.formKey) return
      if (!form.visibility) {
        this.$message.info('请先保存收集配置，再授权成员')
        this.activeTab = 'basic'
        this.syncSettingsRoute()
        return
      }
      if (this.memberLoading) return
      this.memberLoading = true
      this.requiredData = null
      this.requiredRequireMembers = false
      try {
        const [members, departments, departmentRows, roster] = await Promise.all([
          api.members(form.formKey),
          api.departments(),
          api.departmentMembers(form.formKey),
          api.departmentRoster()
        ])
        const selectedOnly = form.visibility === 'SELECTED'
        this.memberRows = (members.data || []).map((m) => ({
          ...m,
          canFill: selectedOnly && m.required ? true : !!m.canFill,
          required: !!m.required,
          viewScope: m.viewScope || 'NONE',
          rowType: 'member'
        }))
        this.departmentList = departments.data || []
        this.departmentRoster = roster.data || []
        this.departmentRows = (departmentRows.data || []).map((d) => ({
          ...d,
          canFill: selectedOnly && d.required ? true : !!d.canFill,
          required: !!d.required,
          viewScope: d.viewScope || 'NONE',
          viewLeaderOnly: d.viewLeaderOnly !== false,
          rowType: 'department'
        }))
        this.comboText = ''
        this.comboVisible = false
        this.membersLoadedKey = form.formKey
        await this.loadRequired()
      } catch (e) {
        this.$message.error(e.msg || '成员权限加载失败')
      } finally {
        this.memberLoading = false
      }
    },
    async searchUsers(keyword) {
      this.candidates = (await api.users(keyword)).data
    },
    departmentLabel(department) {
      const names = []
      const seen = new Set()
      let current = department
      while (current && !seen.has(current.deptKey)) {
        seen.add(current.deptKey)
        names.unshift(current.name)
        current = current.parentKey
          ? this.departmentList.find((item) => item.deptKey === current.parentKey)
          : null
      }
      return names.join(' / ')
    },
    isDepartmentAdded(department) {
      return this.departmentRows.some((row) => row.deptKey === department.deptKey)
    },
    isMemberAdded(user) {
      const id = user && user.userId !== undefined ? user.userId : user && user.id
      return this.memberRows.some((row) => String(row.userId) === String(id))
    },
    openCombo() {
      this.comboVisible = true
      this.$nextTick(() => {
        this.syncComboPanelWidth()
        this.applyComboFilter(this.comboText)
      })
    },
    closeCombo() {
      this.comboVisible = false
    },
    syncComboPanelWidth() {
      const input = this.$refs.comboInput
      const width = input && input.$el ? input.$el.getBoundingClientRect().width : 0
      if (width > 0) this.comboPanelWidth = Math.floor(width)
    },
    applyComboFilter(value) {
      this.$nextTick(() => {
        if (this.$refs.memberTree) this.$refs.memberTree.filter(String(value || ''))
      })
    },
    filterComboNode(value, data) {
      const query = String(value || '').trim()
      if (!query) return true
      const text = data.type === 'department' ? data.label + ' ' + data.name : data.name
      return String(text || '').includes(query)
    },
    onComboOutside(event) {
      if (!this.comboVisible) return
      const input = this.$refs.comboInput && this.$refs.comboInput.$el
      if (input && input.contains(event.target)) return
      if (event.target.closest && event.target.closest('.member-tree-popper')) return
      this.comboVisible = false
    },
    isComboAdded(data) {
      if (!data || data.type === 'group') return false
      return data.type === 'department' ? this.isDepartmentAdded(data) : this.isMemberAdded(data)
    },
    comboNodeTitle(data) {
      return data.type === 'department' ? data.label : data.name
    },
    comboNodeHint(data) {
      if (this.isComboAdded(data)) return '已添加'
      if (data.type === 'department') return '含下级 ' + Number(data.memberCount || 0) + ' 人'
      if (data.type === 'group') return data.children.length + ' 人'
      return ''
    },
    comboCircleLabel(data) {
      const label = (data.type === 'department' ? '部门 ' : '成员 ') + data.name
      return this.isComboAdded(data) ? label + ' 已添加' : '添加' + label
    },
    addComboNode(data) {
      if (!data || data.type === 'group') return
      this.addComboOption({
        type: data.type === 'department' ? 'department' : 'user',
        key: data.type === 'department' ? data.deptKey : data.userId,
        label: data.name
      })
    },
    addComboOption(item) {
      if (!item) return
      if (item.type === 'department') {
        const department = this.departmentList.find((d) => d.deptKey === item.key)
        if (!department) return
        if (this.isDepartmentAdded(department)) return this.$message.info('该部门已在列表中')
        this.departmentRows.push({
          deptKey: department.deptKey,
          name: department.name,
          memberCount: department.memberCount,
          rowType: 'department',
          canFill: false,
          canHandle: false,
          canManage: false,
          required: false,
          viewScope: 'NONE',
          viewLeaderOnly: true
        })
      } else if (item.type === 'user') {
        if (this.memberRows.some((row) => String(row.userId) === String(item.key)))
          return this.$message.info('该人员已在列表中')
        const roster = this.departmentRoster.find((row) => String(row.userId) === String(item.key))
        this.memberRows.push({
          userId: item.key,
          name: item.label || (roster && roster.name) || item.key,
          rowType: 'member',
          canFill: false,
          canHandle: false,
          canManage: false,
          required: false,
          viewScope: 'NONE'
        })
      }
      this.$nextTick(() => {
        if (this.comboVisible && this.$refs.comboInput) this.$refs.comboInput.focus()
      })
    },
    grantRowKey(row) {
      return row.rowType === 'department' ? `department:${row.deptKey}` : `member:${row.userId}`
    },
    grantLabel(row) {
      return row.rowType === 'department'
        ? `${row.name}（含下级 ${Number(row.memberCount || 0)} 人）`
        : row.name
    },
    grantPayload(row) {
      return {
        canFill: !!row.canFill,
        canHandle: !!row.canHandle,
        canManage: !!row.canManage,
        required: !!row.required,
        viewScope: row.viewScope || 'NONE',
        viewLeaderOnly: row.rowType === 'department' ? !!row.viewLeaderOnly : false
      }
    },
    persistGrant(row) {
      const payload = this.grantPayload(row)
      return row.rowType === 'department'
        ? api.saveDepartmentMember(this.selected.formKey, row.deptKey, payload)
        : api.saveMember(this.selected.formKey, row.userId, payload)
    },
    onRequiredChange(row, value) {
      if (value) row.canFill = true
    },
    async saveRequireMembers(value) {
      if (!this.selected) return
      try {
        await api.saveRequiredMembers(this.selected.formKey, { requireMembers: !!value })
        this.$message.success(value ? '已开启可填报成员全部必填' : '已关闭批量必填')
        await this.loadRequired()
      } catch (e) {
        this.requiredRequireMembers = !value
        this.$message.error(e.msg || '批量必填保存失败')
      }
    },
    async saveGrantRow(row) {
      if (!this.hasManager)
        return this.$message.warning('每个收集单至少保留一名有效单据管理员')
      this.saving = true
      try {
        await this.persistGrant(row)
        this.$message.success(row.rowType === 'department' ? '部门权限已保存' : '成员权限已保存')
        await this.loadRequired()
        await this.refreshManagerNames()
        window.dispatchEvent(new Event('demand-updated'))
      } finally {
        this.saving = false
      }
    },
    async saveAllGrants() {
      if (!this.grantRows.length) return this.$message.warning('请先添加部门或成员')
      if (!this.hasManager)
        return this.$message.warning('每个收集单至少保留一名有效单据管理员')
      this.bulkSaving = true
      let saved = 0
      let failed = 0
      try {
        // 先授予新管理员，再撤销旧管理员，避免中间状态触发最后一名管理员校验。
        const ordered = [...this.grantRows].sort(
          (a, b) =>
            Number(!!b.canManage) - Number(!!a.canManage) ||
            (a.rowType === b.rowType ? 0 : a.rowType === 'department' ? -1 : 1)
        )
        for (const row of ordered) {
          try {
            await this.persistGrant(row)
            saved++
          } catch (e) {
            failed++
          }
        }
        if (failed) this.$message.warning(`已保存 ${saved} 项，${failed} 项保存失败，请重试`)
        else this.$message.success('成员与部门权限已保存')
        await this.loadRequired()
        await this.refreshManagerNames()
        window.dispatchEvent(new Event('demand-updated'))
      } finally {
        this.bulkSaving = false
      }
    },
    async removeGrantRow(row) {
      const kind = row.rowType === 'department' ? '部门' : '成员'
      try {
        await this.$confirm(`确认移除${kind}「${row.name}」的授权？`, `移除${kind}授权`, {
          type: 'warning',
          confirmButtonText: '确认移除',
          cancelButtonText: '取消'
        })
      } catch (e) {
        return
      }
      this.saving = true
      try {
        if (row.rowType === 'department') {
          await api.removeDepartmentMember(this.selected.formKey, row.deptKey)
          this.departmentRows = this.departmentRows.filter((d) => d.deptKey !== row.deptKey)
        } else {
          await api.removeMember(this.selected.formKey, row.userId)
          this.memberRows = this.memberRows.filter((m) => m.userId !== row.userId)
        }
        this.$message.success(`${kind}授权已移除`)
        await this.loadRequired()
        await this.refreshManagerNames()
        window.dispatchEvent(new Event('demand-updated'))
      } finally {
        this.saving = false
      }
    },
    openDepartmentImport() {
      this.departmentImportText = ''
      this.departmentImportVisible = true
    },
    async importDepartmentTree() {
      let payload
      try {
        payload = JSON.parse(this.departmentImportText)
      } catch (e) {
        return this.$message.warning('JSON 格式无效')
      }
      this.departmentImportSaving = true
      try {
        const result = await api.importDepartments(payload)
        const data = result.data || {}
        this.$message.success(
          `已导入 ${data.departments || 0} 个部门、${data.memberships || 0} 条成员关系`
        )
        this.departmentImportVisible = false
        this.departmentImportText = ''
        if (this.selected) {
          const [departments, departmentRows, roster] = await Promise.all([
            api.departments(),
            api.departmentMembers(this.selected.formKey),
            api.departmentRoster()
          ])
          this.departmentList = departments.data || []
          this.departmentRoster = roster.data || []
          this.departmentRows = (departmentRows.data || []).map((d) => ({
            ...d,
            rowType: 'department'
          }))
          this.applyComboFilter(this.comboText)
        }
      } finally {
        this.departmentImportSaving = false
      }
    },
    async openRoles() {
      this.rolesVisible = true
      if (this.permissionApi) {
        await this.loadPermissionMatrix()
      } else {
        this.roleRows = (await api.admins()).data
      }
      await this.searchUsers('')
    },
    async loadPermissionMatrix() {
      const response = await api.permissionMatrix()
      const data = response.data || {}
      this.permissionDefinitions = data.capabilities || []
      this.globalOnly = data.globalOnly || []
      this.permissionRows = (data.users || []).map((row) => ({
        ...row,
        capabilities: [...(row.capabilities || [])]
      }))
    },
    async addPermissionUser() {
      if (!this.roleUserId) return this.$message.warning('请选择人员')
      const user = this.candidates.find((item) => String(item.id) === String(this.roleUserId))
      if (!user) return this.$message.warning('请选择人员')
      if (this.permissionRows.some((row) => String(row.userId) === String(user.id)))
        return this.$message.warning('该人员已在授权列表')
      this.permissionRows.push({
        userId: String(user.id),
        name: user.name,
        capabilities: ['form.manage']
      })
      this.roleUserId = ''
    },
    async savePermissionRow(row) {
      this.saving = true
      try {
        await api.savePermissions(row.userId, row.capabilities)
        this.$message.success('平台权限已保存')
        await this.loadPermissionMatrix()
        await this.refreshPagePermissions()
      } finally {
        this.saving = false
      }
    },
    async revokePermissionRow(row) {
      try {
        await this.$confirm(`确认撤销 ${row.name} 的全部平台权限？`, '撤销平台权限', {
          type: 'warning'
        })
      } catch (e) {
        return
      }
      this.saving = true
      try {
        await api.savePermissions(row.userId, [])
        this.$message.success('平台权限已撤销')
        await this.loadPermissionMatrix()
        await this.refreshPagePermissions()
      } finally {
        this.saving = false
      }
    },
    async refreshPagePermissions() {
      const permissions = await refreshDemand()
      this.isGlobal = !!permissions.global
      this.canDocument = !!permissions.documentAccess || this.isGlobal
      this.canCreate = !!permissions.formManage || this.isGlobal
      this.permissionApi = !!permissions.permissionApi
      this.allowed = this.mode === 'admin' ? this.isGlobal : this.canDocument
      if (!this.allowed) this.$router.replace('/demand/home')
    },
    async grantRole() {
      if (!this.roleUserId) return this.$message.warning('请选择人员')
      this.saving = true
      try {
        await api.saveAdmin(this.roleUserId, true)
        this.roleRows = (await api.admins()).data
        this.$message.success('后台管理权限已授予')
      } finally {
        this.saving = false
      }
    },
    async revokeRole(role) {
      await this.$confirm(`确认撤销 ${role.name} 的后台管理权限？`, '撤销后台管理', { type: 'warning' })
      this.saving = true
      try {
        await api.saveAdmin(role.userId, false)
        this.roleRows = (await api.admins()).data
      } finally {
        this.saving = false
      }
    },
    afterColumnSaved() {
      /* 列配置由内嵌面板保存，列表读取时自动生效。 */
    },
    openRequirements(form) {
      if (!form || !form.formKey) return
      this.$router.push({
        path: '/demand/publications',
        query: { tab: 'requirements', form: form.formKey }
      })
    },
    openPublications(form) {
      if (!form || !form.formKey) return
      this.$router.push({
        path: '/demand/publications',
        query: { tab: 'publications', form: form.formKey }
      })
    },
    date(value) {
      return value ? String(value).replace('T', ' ').substring(0, 16) : ''
    },

  }
}
</script>
<style scoped>
.admin-card-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  flex: 1 1 auto;
}
.admin-card-actions .el-button {
  width: 100%;
  margin: 0;
}
.demand-card-actions > .demand-card-more {
  align-self: flex-start;
}
.admin-actions {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: nowrap;
  flex-shrink: 0;
}
.admin-actions .el-button {
  padding: 0 12px;
}
.danger-text {
  color: #f56c6c;
}
.admin-list-tabs ::v-deep .el-tabs__header {
  margin-bottom: 12px;
}
.admin-recycle-panel {
  min-height: 120px;
}
.recycle-kind-tabs {
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  margin-bottom: 12px;
  max-width: 100%;
  border-radius: 6px;
  background: #f5f7fa;
}
.recycle-kind-tab {
  padding: 6px 14px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #606266;
  font-size: 13px;
  line-height: 20px;
  cursor: pointer;
}
.recycle-kind-tab.is-active {
  background: #fff;
  color: #409eff;
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}
.recycle-demand-panel {
  min-height: 120px;
}
.recycle-title {
  overflow-wrap: anywhere;
}
.recycle-tip {
  margin: 12px 0 0;
}
.member-picker {
  display: flex;
  gap: 12px;
  margin: 12px 0;
}
.member-combo {
  margin: 12px 0 4px;
}
.member-combo ::v-deep .el-popover__reference-wrapper {
  display: block;
  width: 100%;
}
.member-combo-tip {
  margin: 6px 0 12px;
  font-size: 12px;
}
.member-tree-panel {
  max-height: 320px;
  overflow-y: auto;
  overflow-x: hidden;
  text-align: left;
}
.member-tree ::v-deep .el-tree-node__content {
  height: 34px;
}
.member-tree-row {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding-right: 4px;
}
.member-tree-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.member-tree-hint {
  flex: 0 0 auto;
  color: #8f959e;
  font-size: 12px;
}
.member-tree-row.is-added .member-tree-name {
  color: #c0c4cc;
}
.member-tree-row.is-group {
  color: #8f959e;
}
.member-tree-row.is-group .member-tree-name {
  font-weight: 600;
}
.member-tree-circle {
  flex: 0 0 auto;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 1.5px solid #c0c4cc;
  border-radius: 50%;
  background: #fff;
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: border-color 0.2s, background-color 0.2s;
}
.member-tree-circle:hover {
  border-color: #3370ff;
}
.member-tree-circle.is-added {
  border-color: #3370ff;
  background: #3370ff;
  cursor: default;
}
.member-tree-circle:disabled {
  opacity: 1;
}
.member-bulk-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid #ebeef5;
}
.member-bulk-bar .el-checkbox {
  margin: 0;
}
.member-bulk-bar .el-button {
  margin-left: auto;
}
.member-row {
  padding: 16px 0;
  border-bottom: 1px solid #ebeef5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.member-flags {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.member-flags .el-checkbox {
  margin: 0;
}
.department-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  flex-wrap: wrap;
}
.member-required-panel {
  display: grid;
  gap: 6px;
  margin-top: 8px;
  padding-top: 12px;
  border-top: 1px solid #ebeef5;
}
.member-required-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.member-required-table-wrap {
  overflow-x: auto;
}
.required-stats-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.required-stats-meta {
  flex: 1 1 360px;
  min-width: 0;
}
.required-stats-meta p {
  margin: 0 0 4px;
}
.required-stats-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.required-stats-actions .el-button {
  margin: 0;
}
.required-stats-summary {
  margin: 8px 0 12px;
  color: #5c6675;
  font-size: 13px;
}
@media (max-width: 767px) {
  .required-stats-actions {
    width: 100%;
  }
  .required-stats-actions .el-button {
    flex: 1 1 auto;
  }
}
.member-row strong {
  flex: 1 1 180px;
  min-width: 0;
}
.member-grant-table-wrap {
  overflow-x: auto;
}
.member-grant-table {
  width: 100%;
  margin: 4px 0 8px;
}
.member-grant-flags {
  display: grid;
  grid-template-columns: repeat(2, minmax(64px, 1fr));
  gap: 2px 8px;
  margin-top: 4px;
}
.member-grant-flags .el-checkbox {
  margin-right: 0;
}
.member-grant-name {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
.member-grant-name-text {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.member-grant-count {
  flex: 0 0 auto;
  white-space: nowrap;
  font-size: 12px;
}
.member-grant-actions {
  display: flex;
  justify-content: center;
  gap: 8px;
}
.member-grant-actions .el-button + .el-button {
  margin-left: 0;
}
.member-view-select {
  width: 88px;
}
.member-view-leader {
  display: block;
  margin: 2px 0 0;
}
.member-grant-view {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
}
.member-grant-view .el-checkbox {
  margin-right: 0;
}
@media (max-width: 767px) {
  .admin-actions {
    flex-wrap: wrap;
    flex-shrink: 1;
    width: 100%;
  }
  .admin-actions .el-button {
    margin: 0;
  }
  .member-picker {
    flex-wrap: wrap;
  }
  .member-bulk-bar .el-button {
    width: 100%;
    margin-left: 0;
  }
  .member-grant-actions {
    flex-direction: column;
    gap: 2px;
  }
}
.permission-matrix {
  margin-top: 12px;
  overflow-x: auto;
}
.permission-matrix-head,
.permission-matrix-row {
  display: grid;
  grid-template-columns: 110px repeat(3, minmax(84px, 1fr)) 108px;
  align-items: center;
  gap: 8px;
  min-width: 520px;
  padding: 8px 4px;
  border-bottom: 1px solid #ebeef5;
}
.permission-matrix-head {
  color: #909399;
  font-size: 12px;
  font-weight: 600;
}
.permission-matrix-row strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.permission-cell {
  display: flex;
  justify-content: center;
}
.permission-actions {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
}
.permission-global-only {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 16px;
}
.permission-global-only .demand-muted {
  width: 100%;
  margin: 0;
}
.required-members-toggle {
  margin: 8px 0 12px;
}
.required-subject-table {
  margin-bottom: 10px;
}
.required-summary {
  margin: 10px 0 12px;
  color: #5c6675;
  font-size: 13px;
}
.required-list-title {
  margin: 18px 0 10px;
  font-size: 15px;
}
.collection-admin-head {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 4px 0 16px;
  margin-bottom: 4px;
  border-bottom: 1px solid #ebeef5;
}
.collection-admin-head .demand-back {
  flex: 0 0 auto;
  padding: 0;
}
.collection-admin-title {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.collection-admin-title h2 {
  margin: 0;
  font-size: 20px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.collection-admin-tags {
  margin: 0;
}
.collection-admin-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.collection-admin-actions .el-button {
  margin: 0;
}
.collection-admin-tabs {
  margin-top: 4px;
}
.collection-tab-body {
  padding: 8px 2px 24px;
}
.collection-config-form {
  max-width: 760px;
}
.collection-save-bar {
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid #ebeef5;
}
.collection-data-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}
.collection-data-stat {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px;
  border: 1px solid #ebeef5;
  border-radius: 10px;
  background: #fff;
}
.collection-data-stat strong {
  font-size: 20px;
  color: #1f2d3d;
  overflow-wrap: anywhere;
}
.collection-data-stat span {
  color: #8f959e;
  font-size: 12px;
}
.collection-data-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 16px;
}
@media (max-width: 767px) {
  .collection-admin-head {
    align-items: flex-start;
  }
  .collection-admin-actions {
    width: 100%;
  }
  .collection-admin-actions .el-button {
    flex: 1 1 auto;
  }
  .collection-config-form {
    max-width: none;
  }
  .collection-data-stats {
    grid-template-columns: 1fr;
  }
}
</style>
