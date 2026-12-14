const INTERACTIVE = [
  'button',
  'a',
  'input',
  'textarea',
  'select',
  'label',
  '.el-button',
  '.el-dialog__headerbtn',
  '[role="button"]',
  '[data-dialog-no-drag]'
].join(',')

const RESIZE_ZONE = 18

function dialogOf(el) {
  if (!el) return null
  return el.classList.contains('el-dialog') ? el : el.querySelector('.el-dialog')
}

function translateOf(el) {
  const transform = window.getComputedStyle(el).transform
  if (!transform || transform === 'none') return { x: 0, y: 0 }
  const matched = transform.match(/matrix\(([^)]+)\)/)
  if (!matched) return { x: 0, y: 0 }
  const parts = matched[1].split(',').map(Number)
  return { x: parts[4] || 0, y: parts[5] || 0 }
}

function numberOption(value, fallback) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : fallback
}

function optionsOf(binding) {
  const value = binding && binding.value ? binding.value : {}
  return {
    handle: value.handle || '.el-dialog__header',
    disabled: !!value.disabled,
    resetKey: value.resetKey == null ? '' : String(value.resetKey),
    resize: !!value.resize,
    center: !!value.center,
    minWidth: numberOption(value.minWidth, 360),
    minHeight: numberOption(value.minHeight, 280)
  }
}

function maxWidthOf(dialog) {
  const computed = parseFloat(window.getComputedStyle(dialog).maxWidth)
  const viewport = window.innerWidth - 16
  return Math.min(Number.isFinite(computed) ? computed : viewport, viewport)
}

function applySize(state, width, height) {
  // Vue 会重写组件根元素的 class，而不会动 data-* 属性；尺寸状态放在 wrapper 上，
  // 关闭重开时内部 .el-dialog 重建也能继续生效。
  const roundedWidth = Math.max(1, Math.round(width))
  const roundedHeight = Math.max(1, Math.round(height))
  state.root.style.setProperty('--demand-window-width', roundedWidth + 'px')
  state.root.style.setProperty('--demand-window-height', roundedHeight + 'px')
  if (state.options.resize) state.root.setAttribute('data-demand-window-resizable', '')
  state.root.setAttribute('data-demand-window-resized', '')
  state.resized = true
}

function finishInteraction(state) {
  state.mode = ''
  state.pointerId = null
  if (state.dialog) state.dialog.classList.remove('is-dragging', 'is-resizing')
  document.body.classList.remove('demand-window-dragging', 'demand-window-resizing')
}

function reset(el) {
  const state = el && el.__demandDialogWindow
  if (!state) return
  finishInteraction(state)
  const dialog = dialogOf(el)
  state.dialog = dialog
  if (dialog) dialog.style.transform = ''
}

function clampStoredSize(el) {
  const state = el && el.__demandDialogWindow
  if (!state || !state.resized || !state.options.resize) return
  const dialog = dialogOf(el)
  if (!dialog) return
  const width = parseFloat(state.root.style.getPropertyValue('--demand-window-width'))
  const height = parseFloat(state.root.style.getPropertyValue('--demand-window-height'))
  if (!Number.isFinite(width) || !Number.isFinite(height)) return
  applySize(
    state,
    Math.min(width, maxWidthOf(dialog)),
    Math.min(height, window.innerHeight - 16)
  )
}

function syncCentered(el, state) {
  // Vue 会重写组件根元素的 class，居中标记放在 data-* 属性上。
  if (state.options.center) el.setAttribute('data-demand-window-centered', '')
  else el.removeAttribute('data-demand-window-centered')
}

function syncResizeCapability(el, state) {
  if (!state.options.resize) {
    el.removeAttribute('data-demand-window-resizable')
    el.removeAttribute('data-demand-window-resized')
    el.style.removeProperty('--demand-window-width')
    el.style.removeProperty('--demand-window-height')
    state.resized = false
  } else {
    el.setAttribute('data-demand-window-resizable', '')
    if (state.resized) el.setAttribute('data-demand-window-resized', '')
  }
}

function capturePointer(element, pointerId) {
  if (element && element.setPointerCapture) {
    try {
      element.setPointerCapture(pointerId)
    } catch (error) {
      // 浏览器不支持指针捕获时仍由 window 监听兜底。
    }
  }
}

export default {
  inserted(el, binding) {
    // el 是 el-dialog 组件根（wrapper），不随 destroy-on-close 重建；
    // 内部 .el-dialog 会在关闭时被 Element 换掉，因此监听留在 wrapper，按下时实时解析。
    const state = (el.__demandDialogWindow = {
      root: el,
      dialog: dialogOf(el),
      options: optionsOf(binding),
      mode: '',
      resized: false,
      pointerId: null,
      startX: 0,
      startY: 0,
      startLeft: 0,
      startTop: 0,
      baseX: 0,
      baseY: 0,
      startWidth: 0,
      startHeight: 0
    })
    syncResizeCapability(el, state)
    syncCentered(el, state)

    state.onPointerDown = (event) => {
      if (state.options.disabled || event.button !== 0) return
      const dialog = dialogOf(el)
      state.dialog = dialog
      if (!dialog || !dialog.contains(event.target)) return

      const rect = dialog.getBoundingClientRect()

      if (
        state.options.resize &&
        !dialog.classList.contains('is-fullscreen') &&
        event.target === dialog &&
        event.clientX >= rect.right - RESIZE_ZONE &&
        event.clientY >= rect.bottom - RESIZE_ZONE
      ) {
        state.mode = 'resize'
        state.pointerId = event.pointerId
        state.startX = event.clientX
        state.startY = event.clientY
        state.startLeft = rect.left
        state.startTop = rect.top
        state.startWidth = rect.width
        state.startHeight = rect.height
        state.baseX = translateOf(dialog).x
        state.baseY = translateOf(dialog).y
        applySize(state, rect.width, rect.height)
        dialog.classList.add('is-resizing')
        document.body.classList.add('demand-window-resizing')
        capturePointer(dialog, event.pointerId)
        event.preventDefault()
        return
      }

      const handle = event.target && event.target.closest(state.options.handle)
      if (!handle || !dialog.contains(handle)) return
      if (event.target.closest(INTERACTIVE)) return

      state.mode = 'drag'
      state.pointerId = event.pointerId
      state.startX = event.clientX
      state.startY = event.clientY
      state.startLeft = rect.left
      state.startTop = rect.top
      state.baseX = translateOf(dialog).x
      state.baseY = translateOf(dialog).y
      state.startWidth = rect.width
      state.startHeight = rect.height
      dialog.classList.add('is-dragging')
      document.body.classList.add('demand-window-dragging')
      capturePointer(handle, event.pointerId)
      event.preventDefault()
    }

    state.onPointerMove = (event) => {
      if (!state.mode || event.pointerId !== state.pointerId) return
      const dialog = state.dialog
      if (!dialog) return

      if (state.mode === 'resize') {
        const maxWidth = Math.max(
          320,
          Math.min(maxWidthOf(dialog), window.innerWidth - state.startLeft - 8)
        )
        const maxHeight = Math.max(240, window.innerHeight - state.startTop - 8)
        const width = Math.min(
          maxWidth,
          Math.max(state.options.minWidth, state.startWidth + event.clientX - state.startX)
        )
        const height = Math.min(
          maxHeight,
          Math.max(state.options.minHeight, state.startHeight + event.clientY - state.startY)
        )
        applySize(state, width, height)

        // 宽度变化时 margin:auto / 居中布局会让窗口向两侧同时扩张，用 transform 补回左上角。
        const rect = dialog.getBoundingClientRect()
        const shiftX = state.startLeft - rect.left
        const shiftY = state.startTop - rect.top
        if (Math.abs(shiftX) > 0.5 || Math.abs(shiftY) > 0.5) {
          const current = translateOf(dialog)
          dialog.style.transform = `translate3d(${Math.round(current.x + shiftX)}px, ${Math.round(
            current.y + shiftY
          )}px, 0)`
        }
        event.preventDefault()
        return
      }

      const margin = 8
      let left = state.startLeft + event.clientX - state.startX
      let top = state.startTop + event.clientY - state.startY
      if (state.startWidth <= window.innerWidth - margin * 2) {
        left = Math.min(Math.max(left, margin), window.innerWidth - state.startWidth - margin)
      } else {
        left = Math.min(Math.max(left, window.innerWidth - state.startWidth - margin), margin)
      }
      if (state.startHeight <= window.innerHeight - margin * 2) {
        top = Math.min(Math.max(top, margin), window.innerHeight - state.startHeight - margin)
      } else {
        top = Math.min(Math.max(top, margin), window.innerHeight - 48)
      }
      const x = state.baseX + left - state.startLeft
      const y = state.baseY + top - state.startTop
      dialog.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`
    }

    state.onPointerUp = (event) => {
      if (!state.mode || (event.pointerId != null && event.pointerId !== state.pointerId)) return
      finishInteraction(state)
    }

    state.onWindowResize = () => {
      reset(el)
      clampStoredSize(el)
    }

    el.addEventListener('pointerdown', state.onPointerDown)
    window.addEventListener('pointermove', state.onPointerMove, true)
    window.addEventListener('pointerup', state.onPointerUp, true)
    window.addEventListener('pointercancel', state.onPointerUp, true)
    window.addEventListener('blur', state.onWindowResize)
    window.addEventListener('resize', state.onWindowResize)
  },
  update(el, binding) {
    const state = el.__demandDialogWindow
    if (!state) return
    const previous = state.options
    const next = optionsOf(binding)
    state.options = next
    state.dialog = dialogOf(el)
    syncResizeCapability(el, state)
    syncCentered(el, state)
    if (next.disabled || next.resetKey !== previous.resetKey) reset(el)
  },
  componentUpdated(el) {
    const state = el.__demandDialogWindow
    if (!state) return
    state.dialog = dialogOf(el)
    if (state.options.resize) {
      el.setAttribute('data-demand-window-resizable', '')
      if (state.resized) el.setAttribute('data-demand-window-resized', '')
    }
  },
  unbind(el) {
    const state = el.__demandDialogWindow
    if (!state) return
    el.removeEventListener('pointerdown', state.onPointerDown)
    window.removeEventListener('pointermove', state.onPointerMove, true)
    window.removeEventListener('pointerup', state.onPointerUp, true)
    window.removeEventListener('pointercancel', state.onPointerUp, true)
    window.removeEventListener('blur', state.onWindowResize)
    window.removeEventListener('resize', state.onWindowResize)
    reset(el)
    el.removeAttribute('data-demand-window-resizable')
    el.removeAttribute('data-demand-window-resized')
    el.removeAttribute('data-demand-window-centered')
    el.style.removeProperty('--demand-window-width')
    el.style.removeProperty('--demand-window-height')
    delete el.__demandDialogWindow
  }
}
