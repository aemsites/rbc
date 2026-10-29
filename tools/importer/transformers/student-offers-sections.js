/* eslint-disable */
/* global WebImporter */

/**
 * Transformer: RBC student offers landing page sections (template "student-offers").
 *
 * Sections come from payload.template.sections (page-templates.json, student-offers):
 * each { id, name, selector[], style }. Selectors are tried in order (verified in
 * migration-work/cleaned.html: every section is a direct child of #dvl-wpr > main).
 *
 * beforeTransform (parsers have not run, every target element still exists): resolve all
 * section elements first, then walk in reverse and insert an <hr> before every non-first
 * section. Sections that need Section Metadata get their <hr> marked with
 * data-excat-section-id; a first section that needs metadata gets a temporary marked <hr>.
 * afterTransform: walk in reverse, insert a Section Metadata block after each marker (or
 * after the surviving section element), drop the marker attribute and the temporary <hr>.
 *
 * Section Metadata cells: style from page-templates.json; background / width from
 * migration-work/authoring-analysis.json sections[].sectionMetadata (page-templates.json
 * has no field for them). Background pictures are the source's CSS backdrops (original URLs
 * from migration-work/metadata.json images.mapping); the cleanup transformer removes their
 * in-flow <img> copies (#everyday > img, .bank-with-rbc-mobile > img).
 */

const H = { before: 'beforeTransform', after: 'afterTransform' };
const ATTR = 'data-excat-section-id';
const FIRST_ATTR = 'data-excat-section-first';
const ASSETS = 'https://www.rbcroyalbank.com/bank-accounts/students/offers/_assets-custom';

// authoring-analysis.json sections[].sectionMetadata, keyed by section id.
const EXTRAS = {
  rc2: { background: { image: `${ASSETS}/images/2026/custom-banner-bg.png`, alt: '' } },
  rc3: { background: '#fafafa' },
  rc4: { background: '#f3f7f8' },
  // the account card sits in a shadow section, as on the FR page (the steps stay in rc4,
  // per the author's DA edit of 2026-10-28)
  rc6b: { background: '#ffffff', width: 'm' },
  rc5: { width: 's' },
  rc7: { background: '#fafafa' },
  rc8: { background: { image: `${ASSETS}/img/bank_perk_backgrounds.png`, alt: '' } },
  rc11: { background: { image: `${ASSETS}/img/mobile_app_background.png`, alt: '' } },
  rc14: { background: '#fafafa' },
};

function getSections(payload) {
  return (payload && payload.template && payload.template.sections) || [];
}

function findSection(root, section) {
  const selectors = Array.isArray(section.selector) ? section.selector : [section.selector];
  for (const sel of selectors) {
    if (!sel) continue;
    try {
      const el = root.querySelector(sel);
      if (el) return el;
    } catch (e) {
      // unsupported selector in this DOM: try the next one
    }
  }
  return null;
}

function metadataCells(doc, section) {
  const extra = EXTRAS[section.id] || {};
  const cells = {};
  if (section.style) cells.style = section.style;
  const bg = section.background || extra.background;
  if (bg && typeof bg === 'object' && bg.image) {
    const img = doc.createElement('img');
    img.setAttribute('src', bg.image);
    img.setAttribute('alt', bg.alt || '');
    cells.background = img;
  } else if (bg) {
    cells.background = bg;
  }
  const width = section.width || extra.width;
  if (width) cells.width = width;
  return cells;
}

function needsMetadata(doc, section) {
  return Object.keys(metadataCells(doc, section)).length > 0;
}

export default function transform(hookName, element, payload) {
  const doc = (payload && payload.document) || element.ownerDocument || document;
  const sections = getSections(payload);
  if (sections.length < 2) return;

  if (hookName === H.before) {
    const targets = sections.map((s) => findSection(element, s));
    for (let i = sections.length - 1; i >= 0; i -= 1) {
      const section = sections[i];
      const el = targets[i];
      if (!el || !el.parentNode) continue;
      const styled = needsMetadata(doc, section);
      if (i > 0) {
        const hr = doc.createElement('hr');
        if (styled) hr.setAttribute(ATTR, section.id);
        el.before(hr);
      } else if (styled) {
        const hr = doc.createElement('hr');
        hr.setAttribute(ATTR, section.id);
        hr.setAttribute(FIRST_ATTR, '');
        el.before(hr);
      }
    }
  }

  if (hookName === H.after) {
    for (let i = sections.length - 1; i >= 0; i -= 1) {
      const section = sections[i];
      if (!needsMetadata(doc, section)) continue;
      const block = WebImporter.Blocks.createBlock(doc, {
        name: 'Section Metadata',
        cells: metadataCells(doc, section),
      });
      const marker = element.querySelector(`hr[${ATTR}="${section.id}"]`);
      if (marker) {
        marker.after(block);
        marker.removeAttribute(ATTR);
        if (marker.hasAttribute(FIRST_ATTR)) marker.remove();
      } else {
        const el = findSection(element, section);
        if (el) el.after(block);
      }
    }
  }
}
