// config blocks: rows are `key | value`; the template holds the defaults on [data-key] elements
export default function applyConfig(block, template) {
  const config = {};
  [...block.children].forEach((row) => {
    const [key, value] = row.children;
    if (key && value) config[key.textContent.trim().toLowerCase()] = value;
  });
  const text = Object.fromEntries(Object.entries(config)
    .map(([k, v]) => [k, v.textContent.trim()]));
  block.innerHTML = template;
  const placed = new Map();
  block.querySelectorAll('[data-key]').forEach((el) => {
    const { key } = el.dataset;
    const value = config[key];
    if (!value) return;
    const link = value.querySelector('a');
    if (el.tagName === 'A' && link) {
      el.href = link.href;
      el.textContent = link.textContent;
      return;
    }
    if (placed.has(key)) {
      el.innerHTML = placed.get(key).innerHTML;
      return;
    }
    // move rather than copy: tooltips in the value fill their popovers after this runs
    const single = value.children.length === 1 && value.firstElementChild.tagName === 'P';
    el.replaceChildren(...(single ? value.firstElementChild : value).childNodes);
    placed.set(key, el);
  });
  return text;
}
