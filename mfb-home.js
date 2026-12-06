(() => {
  const dialog = document.querySelector('#chat');
  if (typeof dialog.showModal !== 'function') return;

  const form = document.querySelector('#chat-form');
  const concernFields = document.querySelector('#concern-fields');
  const title = document.querySelector('#chat-title');
  const name = form.elements.namedItem('name');
  const locality = form.elements.namedItem('locality');
  const issue = form.elements.namedItem('issue');
  const intentCopy = {
    general: ['Chat with MyFarmBox', 'I’d like to know more about MyFarmBox.'],
    delivery: ['Check delivery in your area', 'Do you deliver to my area?'],
    community: ['Ask about the community', 'I’d like to know more about the MyFarmBox community.'],
    concern: ['Report an order concern', 'I need help with an order.']
  };
  let activeLink;

  document.querySelectorAll('[data-chat]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      activeLink = link;
      const intent = link.dataset.chat;
      const isConcern = intent === 'concern';
      title.textContent = intentCopy[intent][0];
      concernFields.hidden = !isConcern;
      concernFields.disabled = !isConcern;
      dialog.showModal();
      name.focus();
    });
  });

  for (const input of [name, locality, issue]) {
    input.addEventListener('input', () => input.setCustomValidity(''));
  }
  document.querySelector('#close-chat').addEventListener('click', () => dialog.close());

  form.addEventListener('submit', event => {
    event.preventDefault();
    const intent = activeLink.dataset.chat;
    const isConcern = intent === 'concern';
    for (const input of isConcern ? [name, locality, issue] : [name, locality]) {
      if (input.value.trim()) continue;
      input.setCustomValidity('Please fill in this field.');
      input.reportValidity();
      return;
    }
    let message = `Hi MyFarmBox, I’m ${name.value.trim()} from ${locality.value.trim()}. ${intentCopy[intent][1]}`;
    if (isConcern) {
      const order = form.elements.namedItem('order').value.trim();
      if (order) message += `\nOrder number: ${order}`;
      message += `\nConcern: ${issue.value.trim()}`;
    }
    const target = new URL(activeLink.href);
    target.searchParams.set('text', message);
    dialog.close();
    window.location.assign(target.href);
  });
})();
