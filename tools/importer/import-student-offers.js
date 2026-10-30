/* eslint-disable */
/* global WebImporter */

// PARSER IMPORTS
import heroLinesParser from './parsers/hero-lines.js';
import accordionQualifyParser from './parsers/accordion-qualify.js';
import accordionStepsParser from './parsers/accordion-steps.js';
import cardsIconsHorizontalTintedParser from './parsers/cards-icons-horizontal-tinted.js';
import columnsOrangeParser from './parsers/columns-orange.js';
import cardsIconsHorizontalParser from './parsers/cards-icons-horizontal.js';
import carouselFlipParser from './parsers/carousel-flip.js';
import carouselVantageParser from './parsers/carousel-vantage.js';
import columnsParser from './parsers/columns.js';
import columnsMobileAppParser from './parsers/columns-mobile-app.js';
import accordionSplitParser from './parsers/accordion-split.js';
import columnsRulesParser from './parsers/columns-rules.js';
import disclaimersOffersParser from './parsers/disclaimers-offers.js';

// TRANSFORMER IMPORTS (modals, then cleanup, then sections). Only this template's transformers:
// rbc-cleanup.js and rbc-sections.js belong to the article importers.
import modalsTransformer from './transformers/student-offers-modals.js';
import cleanupTransformer from './transformers/student-offers-cleanup.js';
import sectionsTransformer from './transformers/student-offers-sections.js';

// PARSER REGISTRY
const parsers = {
  'hero-lines': heroLinesParser,
  'accordion-qualify': accordionQualifyParser,
  'accordion-steps': accordionStepsParser,
  'cards-icons-horizontal-tinted': cardsIconsHorizontalTintedParser,
  'columns-orange': columnsOrangeParser,
  'cards-icons-horizontal': cardsIconsHorizontalParser,
  'carousel-flip': carouselFlipParser,
  'carousel-vantage': carouselVantageParser,
  columns: columnsParser,
  'columns-mobile-app': columnsMobileAppParser,
  'accordion-split': accordionSplitParser,
  'columns-rules': columnsRulesParser,
  'disclaimers-offers': disclaimersOffersParser,
};

// PAGE TEMPLATE CONFIGURATION - Embedded from page-templates.json
const PAGE_TEMPLATE = {
  "name": "student-offers",
  "urls": [
    "https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html",
    "https://www.rbcroyalbank.com/fr/comptes-bancaires/etudiants/offres/index.html"
  ],
  "representativeUrl": "https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html",
  "description": "Student bank account offers landing page",
  "blocks": [
    {
      "name": "hero-lines",
      "instances": [
        "#custom-banner"
      ]
    },
    {
      "name": "accordion-qualify",
      "instances": [
        "main > div.more-toggle"
      ]
    },
    {
      "name": "accordion-steps",
      "instances": [
        "section.get-your-100 .grid-wpr.eh-wpr"
      ]
    },
    {
      "name": "cards-icons-horizontal-tinted",
      "instances": [
        ".block-wpr.bg-cool-white.rounded-corners"
      ]
    },
    {
      "name": "columns-orange",
      "instances": [
        "#open-an-account > .section-inner > .callout"
      ]
    },
    {
      "name": "cards-icons-horizontal",
      "instances": [
        "#cdic .cdic-col"
      ]
    },
    {
      "name": "carousel-flip",
      "instances": [
        "#everyday .glider-wpr"
      ]
    },
    {
      "name": "carousel-vantage",
      "instances": [
        "#vantageCollapseContainer"
      ]
    },
    {
      "name": "columns",
      "instances": [
        "main > section:has(#select-campus) > .section-inner > .grid-wpr.eh-wpr",
        "section.cdic__apple-music .apple-music__fitness"
      ]
    },
    {
      "name": "columns-mobile-app",
      "instances": [
        ".bank-with-rbc-mobile"
      ]
    },
    {
      "name": "accordion-split",
      "instances": [
        "#faqsSet"
      ]
    },
    {
      "name": "columns-rules",
      "instances": [
        "section.open-your-rbc-student-account-today .callout"
      ]
    },
    {
      "name": "disclaimers-offers",
      "instances": [
        "section.disclaimer.canadian-students-show"
      ]
    }
  ],
  "urlPattern": "/bank-accounts/students/offers/*",
  "sections": [
    {
      "id": "rc1",
      "name": "page-title",
      "selector": [
        "main > section:has(> .section-inner > h1)",
        "#dvl-wpr > main > section:nth-of-type(1)"
      ],
      "style": null,
      "blocks": [],
      "defaultContent": [
        "h1"
      ]
    },
    {
      "id": "rc2",
      "name": "offer-hero",
      "selector": [
        "#custom-banner"
      ],
      "style": "dark-background",
      "blocks": [
        "hero-lines"
      ],
      "defaultContent": []
    },
    {
      "id": "rc3",
      "name": "qualify-toggle",
      "selector": [
        "main > div.more-toggle",
        "#dvl-wpr > main > div.more-toggle.cs.mar-tb-0.margin-auto"
      ],
      "style": "light-grey, strip",
      "blocks": [
        "accordion-qualify"
      ],
      "defaultContent": []
    },
    {
      "id": "rc4",
      "name": "how-to-get-offer",
      "selector": [
        "section.get-your-100",
        "#dvl-wpr > main > section.get-your-100.pad-t"
      ],
      "style": "light-grey",
      "blocks": [
        "accordion-steps"
      ],
      "defaultContent": [
        "h2",
        "h3",
        "p"
      ]
    },
    {
      "id": "rc5",
      "name": "ratehub-award",
      "selector": [
        "main > section:has(> .section-inner > .block-wpr.bg-cool-white)",
        "#dvl-wpr > main > section:nth-of-type(5)"
      ],
      "style": null,
      "blocks": [
        "cards-icons-horizontal-tinted"
      ],
      "defaultContent": []
    },
    {
      "id": "rc6",
      "name": "account-features",
      "selector": [
        "#open-an-account"
      ],
      "style": null,
      "blocks": [],
      "defaultContent": [
        "h2",
        "p.text-center"
      ]
    },
    {
      "id": "rc6b",
      "name": "account-card",
      "selector": [
        "#open-an-account > .section-inner > .callout"
      ],
      "style": "shadow",
      "blocks": [
        "columns-orange"
      ],
      "defaultContent": [
        "p"
      ]
    },
    {
      "id": "rc7",
      "name": "security-assurances",
      "selector": [
        "#cdic"
      ],
      "style": "light-grey",
      "blocks": [
        "cards-icons-horizontal"
      ],
      "defaultContent": []
    },
    {
      "id": "rc8",
      "name": "student-products-carousel",
      "selector": [
        "#everyday"
      ],
      "style": "dark-background",
      "blocks": [
        "carousel-flip"
      ],
      "defaultContent": [
        "h2",
        "p"
      ]
    },
    {
      "id": "rc9",
      "name": "vantage",
      "selector": [
        "main > section:has(#vantageCollapseContainer)",
        "#dvl-wpr > main > section:nth-of-type(9)"
      ],
      "style": null,
      "blocks": [
        "carousel-vantage"
      ],
      "defaultContent": []
    },
    {
      "id": "rc10",
      "name": "on-campus",
      "selector": [
        "main > section:has(#select-campus)",
        "#dvl-wpr > main > section:nth-of-type(10)"
      ],
      "style": null,
      "blocks": [
        "columns"
      ],
      "defaultContent": []
    },
    {
      "id": "rc11",
      "name": "mobile-app",
      "selector": [
        "main > section:has(> .bank-with-rbc-mobile)",
        "#dvl-wpr > main > section.pad-tb:nth-of-type(11)"
      ],
      "style": "contained-l, dark-background",
      "blocks": [
        "columns-mobile-app"
      ],
      "defaultContent": []
    },
    {
      "id": "rc12",
      "name": "apple-music",
      "selector": [
        "section.cdic__apple-music",
        "#dvl-wpr > main > section.cdic__apple-music"
      ],
      "style": null,
      "blocks": [
        "columns"
      ],
      "defaultContent": []
    },
    {
      "id": "rc13",
      "name": "faq",
      "selector": [
        "main > section:has(#faqsSet)",
        "#dvl-wpr > main > section:nth-of-type(13)"
      ],
      "style": null,
      "blocks": [
        "accordion-split"
      ],
      "defaultContent": [
        "h3.text-center"
      ]
    },
    {
      "id": "rc14",
      "name": "more-ways-to-open",
      "selector": [
        "section.open-your-rbc-student-account-today",
        "#dvl-wpr > main > section.open-your-rbc-student-account-today.is.pad-tb"
      ],
      "style": "light-grey",
      "blocks": [
        "columns-rules"
      ],
      "defaultContent": [
        "h2"
      ]
    },
    {
      "id": "rc15",
      "name": "legal-disclaimers",
      "selector": [
        "section.disclaimer.canadian-students-show",
        "#dvl-wpr > main > section.disclaimer.canadian-students-show"
      ],
      "style": null,
      "blocks": [
        "disclaimers-offers"
      ],
      "defaultContent": []
    }
  ]
};

// TRANSFORMER REGISTRY
const transformers = [
  // lifts the popups out as /modals/ fragments before cleanup removes .popup_wrapper
  modalsTransformer,
  cleanupTransformer,
  ...(PAGE_TEMPLATE.sections && PAGE_TEMPLATE.sections.length > 1 ? [sectionsTransformer] : []),
];

/**
 * Execute all page transformers for a specific hook
 * @param {string} hookName - 'beforeTransform' or 'afterTransform'
 * @param {Element} element - The DOM element to transform
 * @param {Object} payload - { document, url, html, params }
 */
function executeTransformers(hookName, element, payload) {
  const enhancedPayload = { ...payload, template: PAGE_TEMPLATE };
  transformers.forEach((transformerFn) => {
    try {
      transformerFn.call(null, hookName, element, enhancedPayload);
    } catch (e) {
      console.error(`Transformer failed at ${hookName}:`, e);
    }
  });
}

/**
 * Find all blocks on the page based on the embedded template configuration
 * @param {Document} document - The DOM document
 * @param {Object} template - The embedded PAGE_TEMPLATE object
 * @returns {Array} block instances found on the page
 */
function findBlocksOnPage(document, template) {
  const pageBlocks = [];
  template.blocks.forEach((blockDef) => {
    blockDef.instances.forEach((selector) => {
      const elements = document.querySelectorAll(selector);
      if (elements.length === 0) {
        console.warn(`Block "${blockDef.name}" selector not found: ${selector}`);
      }
      elements.forEach((element) => {
        pageBlocks.push({ name: blockDef.name, selector, element });
      });
    });
  });
  console.log(`Found ${pageBlocks.length} block instances on page`);
  return pageBlocks;
}

export default {
  // The transform gets the page without its <script> tags, so copy live's JSON-LD into a head
  // meta first; the cleanup transformer turns it into the json-ld metadata row.
  onLoad: ({ document }) => {
    const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent.trim()).filter(Boolean);
    if (!ld.length || document.querySelector('meta[name="excat-json-ld"]')) return;
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'excat-json-ld');
    meta.setAttribute('content', JSON.stringify(ld));
    document.head.append(meta);
  },

  transform: (payload) => {
    const { document, url, params } = payload;
    const main = document.body;

    // 1. Popups -> fragments (on params.fragments), initial cleanup (also builds the Metadata
    // block) and section markers
    params.fragments = [];
    executeTransformers('beforeTransform', main, payload);

    // 2-3. Find and parse blocks; skip elements a prior parser already replaced
    const pageBlocks = findBlocksOnPage(document, PAGE_TEMPLATE);
    pageBlocks.forEach((block) => {
      if (!block.element.parentNode) return;
      const parser = parsers[block.name];
      if (parser) {
        try {
          parser(block.element, { document, url, params });
        } catch (e) {
          console.error(`Failed to parse ${block.name} (${block.selector}):`, e);
        }
      } else {
        console.warn(`No parser found for block: ${block.name}`);
      }
    });

    // 4. Final cleanup + section breaks/metadata
    executeTransformers('afterTransform', main, payload);

    // 5. Built-in rules. The cleanup transformer already built the Metadata block (and stripped
    // the head tags createMetadata reads), so no extra <hr> here. convertIcons is deliberately
    // not called: SVG images stay images.
    WebImporter.rules.createMetadata(main, document);
    WebImporter.rules.transformBackgroundImages(main, document);
    WebImporter.rules.adjustImageUrls(main, url, params.originalURL);

    // 6. Document path mirrors the source path without the extension or a trailing /index
    const rawPath = new URL(params.originalURL).pathname
      .replace(/\/$/, '')
      .replace(/\.html?$/, '')
      .replace(/\/index$/, '');
    const path = WebImporter.FileUtils.sanitizePath(rawPath === '' ? '/index' : rawPath);

    // 7. Modal fragments. The bulk importer saves one document per URL, so each fragment has its
    // own URL in urls-student-offers(-fr).txt: the page URL plus ?modal=<name> returns only
    // [/fr]/modals/<name>. A fragment's legal list gets the same parser as the page's.
    const modal = new URL(params.originalURL).searchParams.get('modal');
    const fragments = params.fragments.filter((f) => f.path.endsWith(`/modals/${modal}`)).map(({ path: fragmentPath, element }) => {
      element.querySelectorAll('section.disclaimer').forEach((legal) => {
        try {
          parsers['disclaimers-offers'](legal, { document, url, params });
        } catch (e) {
          console.error(`Failed to parse disclaimers-offers in ${fragmentPath}:`, e);
        }
      });
      return {
        element,
        path: fragmentPath,
        report: { title: fragmentPath, template: `${PAGE_TEMPLATE.name} (modal)`, blocks: ['table', 'disclaimers-offers'] },
      };
    });

    if (modal) {
      if (!fragments.length) throw new Error(`No popup on this page for modal "${modal}"`);
      return fragments;
    }

    return [{
      element: main,
      path,
      report: {
        title: document.title,
        template: PAGE_TEMPLATE.name,
        blocks: pageBlocks.map((b) => b.name),
      },
    }];
  },
};
