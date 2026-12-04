// 仅替换依赖的可见文案，保留内部标识。
// 另把标题/描述(200ms)与题目属性(100ms)的自动保存从“首个输入立即保存”改为
// “停止输入后保存最终值”，避免连续输入/删除的最后一段因前导防抖被丢弃。
// 上传组件不经过 axios 拦截器：补当前登录 token，避免需求收集单上传被判为匿名。
// 上传返回缺少 URL 时不再把“只有文件名”的附件写入答卷，改为提示失败。
const { brand } = require('../src/config/brand')
module.exports = (source) => {
  // 依赖升级后防抖写法可能变化；命中设计器保存但未命中替换时直接失败，避免静默失效。
  if (
    source.includes('saveProjectInfo') &&
    !source.includes('])(200, true, function') &&
    !source.includes('])(100, true, function')
  ) {
    throw new Error(
      'brand-form-generator-loader: 未找到设计器自动保存防抖代码，请检查 tduck-form-generator 版本'
    )
  }
  const uploadActionAnchor = [
    "  if (jsonItem.action && lodash_default.a.endsWith(jsonItem.action, 'upload/')) {",
    '    jsonItem.action += data.formKey;',
    '  }'
  ].join('\n')
  const uploadActionPatched =
    uploadActionAnchor +
    [
      '',
      "  if (typeof window !== 'undefined' && typeof window.tduckUploadHeaders === 'function') {",
      '    jsonItem.headers = Object.assign({}, jsonItem.headers, window.tduckUploadHeaders());',
      '  }'
    ].join('\n')
  if (
    source.includes('dbDataConvertForItemJson') &&
    !source.includes(uploadActionAnchor) &&
    !source.includes('tduckUploadHeaders')
  ) {
    throw new Error(
      'brand-form-generator-loader: 未找到上传地址生成代码，请检查 tduck-form-generator 版本'
    )
  }
  const uploadSuccessAnchor = [
    '    uploadSuccess: function uploadSuccess(response, file, fileList) {',
    '      if (response.code && response.code === 500) {',
    '        this.$message.error(response.msg);',
    '      }',
    '      this.changeValue.push({',
    '        name: file.name,',
    '        url: response.data',
    '      });',
    '    },'
  ].join('\n')
  const uploadSuccessPatched = [
    '    uploadSuccess: function uploadSuccess(response, file, fileList) {',
    '      if (!response || !response.data) {',
    "        this.$message.error((response && response.msg) || '附件上传失败，请重试');",
    '        return;',
    '      }',
    '      this.changeValue.push({',
    '        name: file.name,',
    '        url: response.data',
    '      });',
    '    },'
  ].join('\n')
  if (
    source.includes('uploadSuccess: function uploadSuccess') &&
    !source.includes(uploadSuccessAnchor) &&
    !source.includes('附件上传失败')
  ) {
    throw new Error(
      'brand-form-generator-loader: 未找到上传成功处理代码，请检查 tduck-form-generator 版本'
    )
  }
  return source
    .split('Powered By Tduck 填鸭表单')
    .join(brand.footer)
    .split('https://api.tduckcloud.com/xxx.json')
    .join('https://example.com/options.json')
    .split('])(200, true, function')
    .join('])(200, false, function')
    .split('])(100, true, function')
    .join('])(100, false, function')
    .split(uploadActionAnchor)
    .join(uploadActionPatched)
    .split(uploadSuccessAnchor)
    .join(uploadSuccessPatched)
}
