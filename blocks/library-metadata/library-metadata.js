export default function decorate(block) {
  document.body.classList.add('library-page');
  [...block.children].forEach((row) => {
    const [key, value] = row.children;
    if (value && key.textContent.trim().toLowerCase() === 'design-guidance') {
      key.textContent = 'Design guidance';
    }
  });
}
