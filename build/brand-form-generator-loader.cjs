// 仅替换依赖的可见文案，保留内部标识。
// 另把标题/描述(200ms)与题目属性(100ms)的自动保存从“首个输入立即保存”改为
// “停止输入后保存最终值”，避免连续输入/删除的最后一段因前导防抖被丢弃。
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
  return source
    .split('Powered By Tduck 填鸭表单')
    .join(brand.footer)
    .split('https://api.tduckcloud.com/xxx.json')
    .join('https://example.com/options.json')
    .split('])(200, true, function')
    .join('])(200, false, function')
    .split('])(100, true, function')
    .join('])(100, false, function')
}
