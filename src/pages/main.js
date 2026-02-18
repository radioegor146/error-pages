for (const element of document.querySelectorAll('.click-to-reveal')) {
  const hiddenElement = element.querySelector('.hidden')
  const clickElement = element.querySelector('.text')

  clickElement?.addEventListener('click', () => {
    clickElement.classList.add('hidden')
    hiddenElement?.classList.remove('hidden')
  })
}
