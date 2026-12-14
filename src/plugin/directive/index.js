import enterNumber from './tools/enterNumber'
import focus from './tools/focus'
import preventReClick from './tools/preventReClick'
import dialogWindow from './tools/dialogWindow'

const install = function (Vue) {
  Vue.directive('enterNumber', enterNumber)
  Vue.directive('focus', focus)
  Vue.directive('reClick', preventReClick)
  Vue.directive('dialogWindow', dialogWindow)
}

export default install
