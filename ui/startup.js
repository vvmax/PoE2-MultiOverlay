(() => {
  const app = document.querySelector('#app')
  function showError(error) {
    const message = document.createElement('p')
    message.textContent = 'Не удалось открыть All-in-One. ' + error.message
    const retry = document.createElement('button')
    retry.className = 'btn'
    retry.textContent = 'Повторить'
    retry.addEventListener('click', () => location.reload())
    const panel = document.createElement('div')
    panel.className = 'loading'
    panel.append(message, retry)
    app.replaceChildren(panel)
  }

  let timeout
  const deadline = new Promise((_, reject) => {
    timeout = setTimeout(() => reject(new Error('Превышено время запуска.')), 10000)
  })
  Promise.race([import('./app.mjs').then(module => module.start()), deadline])
    .catch(showError)
    .finally(() => clearTimeout(timeout))
})()
