// 插件 iframe 内的能力桥。宿主在资源协议中把本文件逐字注入插件 HTML，
// 因此这里只允许 ES5/ES2017 级别语法，且不能 import 任何模块。

(function () {
  'use strict'
  var pending = new Map()
  var nextId = 1
  var state = null
  var listeners = new Map()
  var disposed = false
  var ticket = document.currentScript.dataset.ticket
  var channel = new MessageChannel()
  var port = channel.port1

  function post(type, payload) {
    if (disposed) return
    port.postMessage({ source: 'hcm-plugin', ticket: ticket, type: type, payload: payload || {} })
  }

  function emit(event, detail) {
    var set = listeners.get(event)
    if (!set) return
    set.forEach(function (listener) {
      try { listener(detail) } catch (error) { post('log', { level: 'error', message: String(error) }) }
    })
  }

  function call(capability, args) {
    if (disposed) return Promise.reject(new Error('plugin disposed'))
    var requestId = nextId++
    return new Promise(function (resolve, reject) {
      pending.set(requestId, { resolve: resolve, reject: reject })
      post('call', { requestId: requestId, capability: capability, args: args === undefined ? null : args })
      setTimeout(function () {
        if (pending.delete(requestId)) reject(new Error('capability timeout: ' + capability))
      }, 15000)
    })
  }

  window.hcm = {
    ready: function () { if (state) emit('update', state) },
    call: call,
    getState: function () { return state },
    on: function (event, listener) {
      if (!listeners.has(event)) listeners.set(event, new Set())
      listeners.get(event).add(listener)
      if (event === 'init' && state) listener(state)
      return function () { var set = listeners.get(event); if (set) set.delete(listener) }
    },
    navigate: function (pageId) { post('navigate', { pageId: String(pageId) }) },
    log: function (message) { post('log', { level: 'info', message: String(message) }) },
    toast: function (message) { return call('ui.toast', { message: String(message) }) },
    storage: {
      get: function (key) { return call('storage.get', { key: String(key) }) },
      set: function (key, value) { return call('storage.set', { key: String(key), value: value }) },
      remove: function (key) { return call('storage.remove', { key: String(key) }) }
    }
  }

  port.onmessage = function (event) {
    if (disposed || !event.data || event.data.ticket !== ticket || event.data.source !== 'hcm-host') return
    var message = event.data
    if (message.type === 'init') {
      state = message.payload || {}
      emit('init', state)
      emit('update', state)
    } else if (message.type === 'update') {
      state = message.payload || state
      emit('update', state)
    } else if (message.type === 'event') {
      emit(message.payload && message.payload.name, message.payload && message.payload.detail)
    } else if (message.type === 'result') {
      var payload = message.payload || {}
      var entry = pending.get(payload.requestId)
      if (!entry) return
      pending.delete(payload.requestId)
      if (payload.ok) entry.resolve(payload.value)
      else entry.reject(new Error(String(payload.error || 'capability denied')))
    } else if (message.type === 'dispose') {
      disposed = true
      pending.forEach(function (entry) { entry.reject(new Error('plugin disposed')) })
      pending.clear()
      emit('dispose', null)
      port.close()
    }
  }

  parent.postMessage({ source: 'hcm-plugin', type: 'ready', ticket: ticket }, '*', [channel.port2])
})();
