// The design-to-code manifest (spec 11, section 4; D-092): one entry per board of the pinned
// canvas (design/source/canvas/canvas.json). `pnpm design:source --check` fails when a board is
// missing or extra. Each board names its owner (the task or issue that makes it pass) and its
// status; an active board names the route that shows its state and its regions, each `enforced` or
// `expected-fail` with the issue that owns it. Imported by Node (type stripping) and Playwright, so
// it uses only erasable TypeScript and imports nothing.

/** The browser for references and tests (spec 11, section 3.1): `@playwright/test`'s version. */
export const DESIGN_IMAGE =
  "mcr.microsoft.com/playwright:v1.65.1-noble@sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579";

export type CanvasPage =
  | "home"
  | "category"
  | "product"
  | "cart"
  | "search"
  | "checkout"
  | "account"
  | "content"
  | "emails"
  | "templates"
  | "shell";

/** A roadmap task and its issue in shubooff/magento-next-storefront. */
export type Owner = { task: string; issue: number };

export type RegionStatus = "enforced" | "expected-fail";

export type Region = {
  name: string;
  /** Selector of the region's root on the board. */
  board: string;
  /** Selector of the region's root on the storefront page. */
  page: string;
  owner: Owner;
  status: RegionStatus;
  /** The issue that owns an expected-fail region. */
  issue?: number;
  /**
   * Elements inside this region whose pixels and text are not compared, on either side (selectors
   * relative to the region's root): an area another task owns. Their boxes still are.
   */
  mask?: { board: string[]; page: string[]; reason?: string };
  /** Pairs that hold for this region only (the board's `pairs` hold for all of them). */
  pairs?: Pair[];
  /** Waivers that hold for this region only (the board's `waived` hold for all of them). */
  waived?: Waiver[];
  /** Page elements this region has and the board does not draw (the board's `extra` hold for all). */
  extra?: Extra[];
  /**
   * Compare only the region's top `height` px, on both sides, where the rest of its box follows an
   * area another task owns (a grid row stretched by a column that is not built yet), with why.
   */
  crop?: { height: number; reason: string };
  /**
   * Page elements the shop has and the board does not, taken out of this region's checks as if they
   * were not there (hidden before the region is screenshotted and extracted, so what follows them
   * moves up to where the board draws it), each with the decision that keeps them. A waiver cannot
   * do this: a waived element still takes its room, and everything after it would differ.
   */
  omit?: { page: string[]; reason: string; decision: string };
  /**
   * The visual check puts the page region on the board region's sub-pixel phase before its
   * screenshot (a relative shift of under half a pixel, undone right after), for a region that
   * follows an area the board draws at another height than the page (spec 11 section 6). The
   * tolerance stays the same; off by default.
   */
  alignSubpixel?: { reason: string };
};

/** Board element ↔ storefront element where role or accessible name differ (keys, spec 11 §5.2). */
export type Pair = { board: string; page: string; reason: string };
/** A storefront element the board does not draw. */
export type Extra = { page: string; reason: string };
/** An element (or one property of it) not compared, with what holds it. */
export type Waiver = {
  element: string;
  property?: string;
  reason: string;
  decision: string;
  approved?: string;
};

export type Interaction = {
  name: string;
  /** The motion check's status. */
  status: RegionStatus;
  issue?: number;
  /** The reduced-motion check's status, when it differs (it can pass while the motion does not). */
  reducedMotion?: RegionStatus;
  /** The status of axe on its end state, when it is expected to fail, with the issue that owns it. */
  axe?: RegionStatus;
  axeIssue?: number;
  route: string;
  viewport: { width: number; height: number };
  /**
   * The one page whose prefetches the check lets through (every other prefetch is refused, as in
   * every interaction check): the card-to-product morph needs its product page prefetched.
   */
  prefetch?: string;
};

export type Board = {
  board: string;
  page: CanvasPage;
  title: string;
  owner: Owner;
  width: number;
  height: number;
  /** The scheme the board renders in by default. */
  theme: "light" | "dark";
  /** The board has a `theme` prop, so the export renders it in the other scheme too. */
  themeProp: boolean;
  status: "pending" | "active" | "template";
  reason?: string;
  /**
   * "grayscale": references and tests render text without LCD anti-aliasing (spec 11, section 3.1),
   * for a board whose state is an overlay: in the shop the overlay is a composited layer, which
   * Chromium draws without it, where the board draws a plain element.
   */
  antialias?: "grayscale";
  route?: string;
  origin?: "fixtures" | "magento";
  /**
   * An e-mail's board (P6-16): the name of its copy in `tests/fixtures/emails/`, the HTML Magento
   * sent, which the tests serve at `route` in place of a page of the app
   * (`tests/design/support/emails.ts`).
   */
  email?: string;
  /**
   * A signed-in state (`tests/design/interactions/account-states.ts`): the session cookie and the
   * customer's reads the fixture origin answers, set before the route loads (P5-4).
   */
  account?: string;
  /** The masked ID of a fixture cart (Shubo_E2eFixtures' board carts) the cart cookie names. */
  cart?: string;
  setup?: string[];
  regions?: Region[];
  /** Elements whose pixels and text are not compared on either side; their boxes still are. */
  mask?: { board: string[]; page: string[] };
  pairs?: Pair[];
  extra?: Extra[];
  waived?: Waiver[];
  interactions?: Interaction[];
};

const DS5: Owner = { task: "DS-5", issue: 247 };
const DS6: Owner = { task: "DS-6", issue: 248 };
const DS7: Owner = { task: "DS-7", issue: 249 };
const DS8: Owner = { task: "DS-8", issue: 250 };
const DS9: Owner = { task: "DS-9", issue: 251 };
const DS10: Owner = { task: "DS-10", issue: 252 };
const DS11: Owner = { task: "DS-11", issue: 253 };
const D196: Owner = { task: "#549 (D-196)", issue: 549 };
const P5_1: Owner = { task: "P5-1", issue: 53 };
const P5_8: Owner = { task: "P5-8", issue: 58 };
const P5_2: Owner = { task: "P5-2", issue: 54 };
const P5_4: Owner = { task: "P5-4", issue: 56 };
const P5_7: Owner = { task: "P5-7", issue: 59 };
const P5_9: Owner = { task: "P5-9", issue: 224 };
const P6_5: Owner = { task: "P6-5", issue: 67 };
const P6_6: Owner = { task: "P6-6", issue: 68 };
const P6_7: Owner = { task: "P6-7", issue: 69 };
const P6_8: Owner = { task: "P6-8", issue: 70 };
const P6_9: Owner = { task: "P6-9", issue: 71 };
/** Magento's cancellation link as the proxy hands it on; its order is `guest-order.ts`'s. */
const GUEST_CANCELLATION_ROUTE =
  "/sales/guest/cancel?order_id=NDI%3D&confirmation_key=E2EcancellationKey00000000000000&orderRef=0%3A3%3Ae2e-cancel-order-token&action=cancel";
const P6_11: Owner = { task: "P6-11", issue: 73 };
const P6_13: Owner = { task: "P6-13", issue: 66 };
const P6_16: Owner = { task: "P6-16", issue: 223 };
const P7_7: Owner = { task: "P7-7", issue: 81 };
const P7_8: Owner = { task: "P7-8", issue: 82 };

const P3_9: Owner = { task: "P3-9", issue: 50 };
/** A line's options edited in place (#547, D-197): not a roadmap task, its issue owns its boards. */
const EDIT_LINE: Owner = { task: "#547", issue: 547 };
const TOASTS: Owner = { task: "#546", issue: 546 };
const CART_TOASTS: Owner = { task: "#579", issue: 579 };

// The shell regions every shop board shares (DS-6, spec 11). The header board is one component on
// every page board (`[data-sc-name="Header"]`), drawn with the announcement bar above the header:
// the bar is P3-9's (its text is the CMS block `storefront-announcement`), so it is a region of its
// own. The footer's link columns after the first are the CMS block `storefront-footer`, P3-9's too:
// their own region.
const BOARD_ANNOUNCEMENT = '[data-sc-name="Header"] > .wf > div:first-child';
const BOARD_HEADER = '[data-sc-name="Header"] header';
const BOARD_FOOTER = '[data-sc-name="Footer"] footer';
const BOARD_FOOTER_COLUMNS = '[data-sc-name="Footer"] footer .cols-4';
const PAGE_ANNOUNCEMENT = '[data-slot="announcement"]';
const PAGE_HEADER = 'header[data-slot="header"]';
const PAGE_FOOTER = 'footer[data-slot="footer"]';
const PAGE_FOOTER_COLUMNS = 'footer[data-slot="footer"] [data-slot="footer-columns"]';

/**
 * The footer's last link: the board writes "[Terms and conditions]", its brackets the canvas's
 * placeholder notation; the demo links its own terms page with the real text (P3-9). Paired, its text
 * waived and its pixels masked; its box is still compared.
 */
// The whole list item: as wide as its column on both sides, so the masks cover the same area.
const TERMS_LINK = "nav:nth-child(4) li:nth-child(2)";
const TERMS: { pairs: Pair[]; waived: Waiver[] } = {
  pairs: ["link", "listitem"].map((role) => ({
    board: `${role} "[Terms and conditions]"`,
    page: `${role} "Terms and conditions"`,
    reason: "the board's brackets are placeholder notation; the demo's terms page",
  })),
  waived: ["link", "listitem"].map((role) => ({
    element: `${role} "[Terms and conditions]"`,
    reason: "the board's brackets are placeholder notation; real link text",
    decision: "coordinator, 2026-11-22 (P3-9, #50)",
  })),
};

/** The header's elements whose role or name the board draws differently. */
const HEADER_PAIRS: Pair[] = [
  ...["Women", "Men", "Accessories", "Studio"].map((name) => ({
    board: `link "${name}"`,
    page: `button "${name}"`,
    reason: "a top category with children opens its panel: Base UI's disclosure trigger, a button",
  })),
  {
    board: 'link "Search ⌘K"',
    page: 'link "Search"',
    reason: "the key cap is hidden from assistive technology; aria-keyshortcuts names the shortcut",
  },
  {
    board: 'link "Cart, 3 items"',
    page: 'link "Cart, 0 items"',
    reason: "the board's count is illustrative; the fixtures have no cart (its digit is masked)",
  },
];

/** The cart count's digit is illustrative on the board (spec 11 section 7): masked, its box kept. */
const HEADER_MASK = {
  board: ['a[aria-label^="Cart"] .figure'],
  page: ['[data-slot="cart-count"]'],
};

function shellRegions(
  options: {
    header?: boolean;
    footer?: boolean;
    cartCount?: number;
    footerCrop?: Region["crop"];
  } = {},
): Region[] {
  // A state with a cart names the badge with its count (the cart boards, P5-1).
  const headerPairs =
    options.cartCount === undefined
      ? HEADER_PAIRS
      : HEADER_PAIRS.map((pair) =>
          pair.board === 'link "Cart, 3 items"'
            ? {
                ...pair,
                page: `link "Cart, ${options.cartCount} items"`,
                reason: "the fixture cart's count (its digit is masked)",
              }
            : pair,
        );
  const regions: Region[] = [];
  if (options.header !== false) {
    regions.push(
      {
        name: "announcement",
        board: BOARD_ANNOUNCEMENT,
        page: PAGE_ANNOUNCEMENT,
        owner: P3_9,
        status: "enforced",
      },
      {
        name: "header",
        board: BOARD_HEADER,
        page: PAGE_HEADER,
        owner: DS6,
        status: "enforced",
        mask: HEADER_MASK,
        pairs: headerPairs,
      },
    );
  }
  if (options.footer) {
    regions.push(
      {
        name: "footer",
        board: BOARD_FOOTER,
        page: PAGE_FOOTER,
        owner: DS6,
        status: "enforced",
        mask: {
          board: [`.cols-4 ${TERMS_LINK}`],
          page: [`[data-slot="footer-columns"] ${TERMS_LINK}`],
          reason: "the board writes the terms link as a placeholder, [Terms and conditions] (P3-9)",
        },
        ...TERMS,
        ...(options.footerCrop ? { crop: options.footerCrop } : {}),
      },
      {
        name: "footer-columns",
        board: BOARD_FOOTER_COLUMNS,
        page: PAGE_FOOTER_COLUMNS,
        owner: P3_9,
        status: "enforced",
        mask: {
          board: [TERMS_LINK],
          page: [TERMS_LINK],
          reason: "the board writes the terms link as a placeholder, [Terms and conditions] (P3-9)",
        },
        ...TERMS,
      },
    );
  }
  return regions;
}

function board(
  file: string,
  page: CanvasPage,
  title: string,
  owner: Owner,
  width: number,
  height: number,
  theme: "light" | "dark",
  themeProp: boolean,
  details: Partial<Board> = {},
): Board {
  return {
    board: file,
    page,
    title,
    owner,
    width,
    height,
    theme,
    themeProp,
    status: page === "templates" ? "template" : "pending",
    ...(page === "templates"
      ? { reason: "Template: exported for reference; its states are covered by the page boards" }
      : {}),
    ...details,
  };
}

/** The 404 page (DS-5's proving board): its `main` (DS-5) and the shell (DS-6) are enforced. */
const NOT_FOUND: Partial<Board> = {
  status: "active",
  route: "/e2e-no-such-page",
  origin: "fixtures",
  pairs: [
    {
      board: 'textbox "Search products"',
      page: 'searchbox "Search products"',
      reason: "type=search keeps the browser's search semantics; the board's input has no type",
    },
  ],
  extra: [
    {
      page: 'navigation "Shop by category"',
      reason: "a named landmark around the category links (screen readers list it); it adds no box",
    },
  ],
  regions: [
    ...shellRegions(),
    {
      name: "main",
      board: "main",
      page: 'main[data-template="not-found"]',
      owner: DS5,
      status: "enforced",
    },
    ...shellRegions({ header: false, footer: true }),
  ],
};

/**
 * "404 · mobile": its header (DS-6) and `main` (DS-10) are enforced, and its footer with P3-9's link
 * columns, two rows of two on phones.
 */
const NOT_FOUND_MOBILE: Partial<Board> = {
  status: "active",
  route: "/e2e-no-such-page",
  origin: "fixtures",
  pairs: NOT_FOUND.pairs,
  extra: NOT_FOUND.extra,
  regions: [
    ...shellRegions(),
    {
      name: "main",
      board: "main",
      page: 'main[data-template="not-found"]',
      owner: DS10,
      status: "enforced",
      // The search field is 16 px on phones, not the board's 14 px (owner, 2026-11-23: iOS zooms in
      // on focus below 16 px; spec 07 section 6). Its glyphs are masked and its text style waived;
      // its box (36 px), edge, radius and colours are still compared.
      mask: {
        board: ["#nf-q"],
        page: ['[data-slot="input"]'],
        reason: "Owner, 2026-11-23: search fields are 16 px on phones (iOS focus zoom)",
      },
      waived: ["fontSize", "lineHeight", "paddingTop", "paddingBottom"].map((property) => ({
        element: "slot",
        property,
        reason: "16 px with a 24 px line on phones, its padding 5 px so the box stays 36 px",
        decision:
          "Owner: search fields are 16 px on phones, where iOS zooms in on focus below 16 px",
        approved: "2026-11-23",
      })),
    },
    ...shellRegions({ header: false, footer: true }),
  ],
};

/**
 * "Error · desktop, with a failed region" (DS-10): the board draws the page-level error and, under
 * a heading, a failed region's box. The test page (tests/e2e/pages/error-board.test) renders the
 * error view's message and a hole whose component fails at request time, inside the shop layout.
 */
const ERROR_PAGE: Partial<Board> = {
  status: "active",
  route: "/default/e2e/error-board.test",
  origin: "fixtures",
  pairs: [
    {
      board: 'button "Go to the home page"',
      page: 'link "Go to the home page"',
      reason: "it navigates, so it is a link; the board draws the design system's ghost button",
    },
  ],
  regions: [
    ...shellRegions(),
    {
      name: "main",
      board: "main",
      page: 'main[data-template="error"]',
      owner: DS10,
      status: "enforced",
      // Only the label's glyphs are not compared: its box, type style and colour still are.
      mask: {
        board: ["p.figure"],
        page: ['[data-slot="status-label"]'],
        reason:
          'Owner, 2026-11-22: a neutral label ("ERR") in the board\'s "500" figure\'s place, same box and style; spec 02 §8: no status figure, because a streamed error is sent with HTTP 200',
      },
    },
    ...shellRegions({ header: false, footer: true }),
  ],
};

/** "Shop unavailable · mobile" (P7-7): the 503 page, which has no menu and no footer. */
const UNAVAILABLE: Partial<Board> = {
  status: "active",
  route: "/default/e2e/unavailable-board.test",
  origin: "fixtures",
  regions: [
    { name: "header", board: "header", page: "header", owner: P7_7, status: "enforced" },
    {
      name: "main",
      board: "main",
      page: 'main[data-template="unavailable"]',
      owner: P7_7,
      status: "enforced",
    },
  ],
};

/** The route the shell boards are checked on: any shop page carries the header and footer. */
const SHELL_ROUTE = "/e2e-no-such-page";

/** "Shell · header with announcement bar". */
const HEADER: Partial<Board> = {
  status: "active",
  route: SHELL_ROUTE,
  origin: "fixtures",
  regions: shellRegions(),
};

/** "Shell · footer". */
const FOOTER: Partial<Board> = {
  status: "active",
  route: SHELL_ROUTE,
  origin: "fixtures",
  regions: shellRegions({ header: false, footer: true }),
};

/** The mega menu's panel on the board, and its columns. */
const BOARD_MEGA = '[data-sc-name="Header"] .wf > div[style*="--popover"]';
const PAGE_MEGA = '[data-slot="navigation-menu-panel"]';

/**
 * "Header · desktop · mega menu open" (Women's panel). The panel's first column also holds the
 * extra links of the CMS block `storefront-nav-extra`, and its fourth the promotion (both P3-9's);
 * the whole panel is a region, and its columns are checked one by one: "All Women", Clothing and
 * Shoes.
 */
const HEADER_MEGA: Partial<Board> = {
  status: "active",
  antialias: "grayscale",
  route: SHELL_ROUTE,
  origin: "fixtures",
  setup: ["open-mega-menu"],
  regions: [
    ...shellRegions(),
    {
      name: "mega",
      board: BOARD_MEGA,
      page: PAGE_MEGA,
      owner: P3_9,
      status: "enforced",
    },
    {
      name: "mega-all",
      board: `${BOARD_MEGA} .wf-page > div:nth-child(1) > a:first-child`,
      page: `${PAGE_MEGA} [data-slot="mega-column"]:nth-child(1) > a:first-child`,
      owner: DS6,
      status: "enforced",
    },
    ...(
      [
        ["mega-clothing", 2, 200],
        ["mega-shoes", 3, 20],
      ] as const
    ).map(([name, column, height]) => ({
      name,
      board: `${BOARD_MEGA} .wf-page > div:nth-child(${column})`,
      page: `${PAGE_MEGA} [data-slot="mega-column"]:nth-child(${column})`,
      owner: DS6,
      status: "enforced" as const,
      crop: {
        height,
        reason:
          "the panel's grid row is as tall as its promotion (P3-9, #50); the column's links are compared",
      },
    })),
  ],
  interactions: [
    {
      name: "mega-menu",
      status: "enforced",
      route: SHELL_ROUTE,
      viewport: { width: 1440, height: 560 },
    },
  ],
};

const BOARD_DRAWER = '[data-sc-name="Header"] [role="dialog"]';
const PAGE_DRAWER = '[role="dialog"][data-slot="sheet-content"]';

/** "Menu drawer · mobile · guest": open, its first category ("Women") expanded. */
const MENU_DRAWER: Partial<Board> = {
  status: "active",
  antialias: "grayscale",
  route: SHELL_ROUTE,
  origin: "fixtures",
  setup: ["open-menu-drawer", "expand-first-category"],
  pairs: [
    ...["Men", "Accessories", "Studio"].map((name) => ({
      board: `link "${name}"`,
      page: `button "${name}"`,
      reason: "a top category with children opens its links in place: a disclosure button",
    })),
    ...["Sign in", "Create account"].map((name) => ({
      board: `button "${name}"`,
      page: `link "${name}"`,
      reason: "they go to the sign-in and registration pages (P5-2): links styled as buttons",
    })),
  ],
  // The drawer in three parts: its top row (DS-6), its list, which also links a child category
  // that has its own children where the board does not (decided 2026-11-23: it stays, #271,
  // D-097; left out of the list's checks), and its foot (P5-2): Sign in, Create account and Find a
  // guest order, whose page P6-9 builds.
  regions: [
    {
      name: "drawer-top",
      board: `${BOARD_DRAWER} > div:first-child`,
      page: `${PAGE_DRAWER} > div:first-child`,
      owner: DS6,
      status: "enforced",
    },
    {
      name: "drawer-list",
      board: `${BOARD_DRAWER} nav > ul`,
      page: `${PAGE_DRAWER} nav > ul`,
      owner: DS7,
      status: "enforced",
      omit: {
        page: ['[data-slot="drawer-parent-link"]', '[data-slot="drawer-extra-link"]'],
        reason:
          'the drawer links Clothing, a child category with children, before its children (#271), and the extra links of `storefront-nav-extra` after "All Women" (P3-9); the board draws neither',
        decision:
          "#271: coordinator on the owner's delegation, 2026-11-23 (D-097), every category stays reachable on phones; the extra links: spec 04 section 4.6 and check 16 (P3-9, D-095)",
      },
    },
    {
      name: "drawer-foot",
      board: `${BOARD_DRAWER} > div:last-child`,
      page: `${PAGE_DRAWER} > [data-slot="drawer-foot"]`,
      owner: P5_2,
      status: "enforced",
    },
  ],
  interactions: [
    {
      name: "menu-drawer",
      status: "enforced",
      route: SHELL_ROUTE,
      viewport: { width: 390, height: 844 },
    },
  ],
};

/**
 * "Menu drawer · mobile · signed in" (P5-2): the guest's drawer with the customer's name and the
 * account's links in its foot; Sign out signs out, so it is a button.
 */
const MENU_DRAWER_SIGNED_IN: Partial<Board> = {
  ...MENU_DRAWER,
  setup: ["open-menu-drawer-signed-in", "expand-first-category"],
  pairs: [
    ...(MENU_DRAWER.pairs ?? []).filter((pair) => !/Sign in|Create account/.test(pair.board)),
    {
      board: 'link "Sign out"',
      page: 'button "Sign out"',
      reason: "signing out is an action (P5-2): a button styled as the board's link",
    },
  ],
};

// ---- Account: sign in, register and the password (P5-2, #54) -------------------------------------

const BOARD_ACCOUNT_MAIN = "main";

/**
 * On phones the account forms' `count` text fields are 16 px (owner, 2026-11-23: iOS zooms in on
 * focus below 16 px, as DS-8's and the 404's fields): their glyphs masked, their text size waived.
 */
function phoneFields(count: number): Pick<Region, "mask" | "waived"> {
  return {
    mask: {
      board: ['input[type="email"]', 'input[type="password"]', "input:not([type])"],
      page: ['[data-slot="input"]'],
      reason: "Owner, 2026-11-23: form fields are 16 px on phones (iOS focus zoom)",
    },
    waived: Array.from({ length: count }, (_, index) =>
      index === 0 ? "slot" : `slot #${index + 1}`,
    ).flatMap((element) =>
      ["fontSize", "lineHeight", "paddingTop", "paddingBottom"].map((property) => ({
        element,
        property,
        reason: "16 px with a 24 px line on phones, its padding 5 px so the box stays 36 px",
        decision: "Owner: form fields are 16 px on phones, where iOS zooms in on focus below 16 px",
        approved: "2026-11-23",
      })),
    ),
  };
}

/**
 * A field refused by the form's rules: the design system's invalid edge (`nl-input[aria-invalid]`,
 * 2 px destructive, its padding 1 px less), which the canvas does not apply to a nested input.
 */
function refusedEdge(elements: string[]): Waiver[] {
  return elements.flatMap((element) =>
    ["Top", "Right", "Bottom", "Left"]
      .flatMap((side) => [`border${side}Width`, `border${side}Color`, `padding${side}`])
      .map((property) => ({
        element,
        property,
        reason:
          "a refused field: the design system's invalid state (`nl-input[aria-invalid]`), which the canvas does not apply to a nested input",
        decision: "spec 11 §1 item 6: states a board does not draw come from the design system",
      })),
  );
}

/** The phone-size waivers of `phoneFields` for the masked slots at these places. */
function phoneSlots(places: number[]): Waiver[] {
  return places.flatMap((place) =>
    ["fontSize", "lineHeight", "paddingTop", "paddingBottom"].map((property) => ({
      element: place === 1 ? "slot" : `slot #${place}`,
      property,
      reason: "16 px with a 24 px line on phones, its padding 5 px so the box stays 36 px",
      decision: "Owner: form fields are 16 px on phones, where iOS zooms in on focus below 16 px",
      approved: "2026-11-23",
    })),
  );
}

/** The board's fields have no accessible name (its labels are not tied to them); the shop's do. */
function namedFields(names: string[]): Pair[] {
  return names.map((name, index) => ({
    board: index === 0 ? "textbox" : `textbox #${index + 1}`,
    page: `textbox "${name}"`,
    reason: "each field is named by its label, which the board's markup does not tie to it",
  }));
}

/**
 * The shop's sending spinner turns, under reduced motion too; the board's stands still there
 * (AuthForm's own rule), so the region masks it on both sides.
 */
const SPINNER_MASK = {
  board: [".nl-spin"],
  page: ['[data-slot="spinner"]'],
  reason: "the sending button's spinner turns (#555): its frame differs from run to run",
};

/**
 * One of the account card's pages (the AuthCard boards; #555, D-195): the card (`main > section`,
 * the shop's `[data-slot]` section) and the guest order line under it. On a phone the card's
 * `fields` text fields are 16 px (`phoneFields`).
 */
function accountCardBoard(
  route: string,
  setup: string[],
  slot: string,
  fields: number,
  options: {
    pairs?: Pair[];
    /** The card region's own pairs (the switch's is added for sign-in and registration). */
    cardPairs?: Pair[];
    /** The card's fields refused by the form's rules: the design system's invalid edge. */
    refused?: string[];
    mask?: { board: string[]; page: string[]; reason: string };
  } = {},
) {
  const phone = fields > 0 ? phoneFields(fields) : {};
  // Sign-in and registration link to each other: a link styled as the board's outline button.
  const other = { "sign-in": "Create an account", register: "Sign in" }[slot];
  const switchPair: Pair[] = other
    ? [
        {
          board: `button "${other}"`,
          page: `link "${other}"`,
          reason: "it goes to the other page (D-195): a link styled as the board's outline button",
        },
      ]
    : [];
  const mask =
    options.mask &&
    (phone.mask
      ? {
          board: [...phone.mask.board, ...options.mask.board],
          page: [...phone.mask.page, ...options.mask.page],
          reason: `${options.mask.reason}. ${phone.mask.reason}`,
        }
      : options.mask);
  return {
    status: "active",
    route,
    origin: "fixtures",
    setup,
    pairs: options.pairs ?? [],
    regions: [
      ...shellRegions(),
      {
        name: "card",
        ...((options.cardPairs ?? switchPair.length)
          ? { pairs: [...switchPair, ...(options.cardPairs ?? [])] }
          : {}),
        board: `${BOARD_ACCOUNT_MAIN} > section`,
        page: `main [data-slot="${slot}"]`,
        owner: P5_2,
        status: "enforced",
        ...phone,
        ...(mask && { mask }),
        ...(options.refused && {
          waived: [
            ...(phone.waived ?? []),
            ...options.refused.flatMap((element) =>
              ["Top", "Right", "Bottom", "Left"]
                .flatMap((side) => [`border${side}Width`, `border${side}Color`, `padding${side}`])
                .map((property) => ({
                  element,
                  property,
                  reason:
                    "a refused field: the design system's invalid state (`nl-input[aria-invalid]`), which the canvas does not apply to a nested input",
                  decision:
                    "spec 11 §1 item 6: states a board does not draw come from the design system",
                })),
            ),
          ],
        }),
      },
      {
        name: "guest-order",
        board: `${BOARD_ACCOUNT_MAIN} > p`,
        page: 'main [data-slot="guest-order"]',
        owner: P5_2,
        status: "enforced",
      },
      ...shellRegions({ header: false, footer: true }),
    ],
  } satisfies Partial<Board>;
}

// ---- Account: the overview and its pages (P5-4, #56) ---------------------------------------------

const PAGE_ACCOUNT = 'main[data-template="account"]';
const BOARD_CONTENT = "main > div > div";
const PAGE_CONTENT = `${PAGE_ACCOUNT} [data-slot="account-page"]`;

/** Sign out is an action: a button drawn as the board's link (P5-2's, in the account menu). */
const SIGN_OUT_PAIR: Pair = {
  board: 'link "Sign out"',
  page: 'button "Sign out"',
  reason: "signing out is an action (P5-2): a button drawn as the board's link",
};

/** The menu's Downloads entry (#441), which no board draws. */
const NO_DOWNLOADS_ENTRY: NonNullable<Region["omit"]> = {
  page: ['li[data-account-entry="downloads"]'],
  reason: "the boards' account menu has no Downloads entry; the shop lists purchased files there",
  decision:
    "D-178 (#441): the purchased downloads have their own account page, in the menu after Orders; kept without a board, #82 (2026-12-21)",
};

/**
 * The account menu: the list from `md`, the row that expands on phones (D-087). The AccountPages
 * boards (`withList` false) draw the closed row without its list; the Account board draws both.
 */
function accountMenuRegion(phone: boolean, withList = true): Region {
  return phone
    ? {
        name: "menu",
        board: "main nav.narrow",
        page: `${PAGE_ACCOUNT} [data-slot="account-menu-narrow"]`,
        owner: P5_4,
        status: "enforced",
        omit: withList
          ? NO_DOWNLOADS_ENTRY
          : {
              page: ["details > ul"],
              reason:
                "the AccountPages boards draw the closed row alone; the Account board draws its list",
              decision:
                "D-087: on phones the account menu is one row that expands, collapsed by default",
            },
      }
    : {
        name: "menu",
        board: "main nav.wide",
        page: `${PAGE_ACCOUNT} [data-slot="account-menu"]`,
        owner: P5_4,
        status: "enforced",
        pairs: [SIGN_OUT_PAIR],
        omit: NO_DOWNLOADS_ENTRY,
      };
}

const ACCOUNT_BREADCRUMB: Region = {
  name: "breadcrumb",
  board: 'main nav[aria-label="Breadcrumb"]',
  page: `${PAGE_ACCOUNT} nav[aria-label="Breadcrumb"]`,
  owner: P5_4,
  status: "enforced",
};

/** A page's heading, the `h1` of its column. */
const ACCOUNT_PAGE_HEADING: Region = {
  name: "heading",
  board: `${BOARD_CONTENT} > h1`,
  page: `${PAGE_CONTENT} > h1`,
  owner: P5_4,
  status: "enforced",
};

/** A section with a heading is a named region in the shop (`aria-labelledby`); the board's is not. */
const SECTION_NAMED =
  "the section is named by its heading (aria-labelledby), which the board leaves out";

/** The boards' bracketed order numbers, dates and amounts are placeholders: glyphs masked. */
const ORDER_FIGURES =
  "the board's order numbers, dates, amounts and tracking numbers are placeholders ([000000031], [12 Nov 2026], [$198.00]); the test's data has the same widths (account-states.ts)";

/** An account board: the shell, the trail and the menu around its own regions. */
function accountBoard(
  account: string,
  route: string,
  phone: boolean,
  regions: Region[],
  extra: Partial<Board> = {},
): Partial<Board> {
  return {
    status: "active",
    route,
    origin: "fixtures",
    account,
    ...extra,
    regions: [
      ...shellRegions(),
      ...(regions.some((region) => region.name === "breadcrumb") ? [] : [ACCOUNT_BREADCRUMB]),
      accountMenuRegion(phone, false),
      ...regions,
      ...shellRegions({ header: false, footer: true }),
    ],
  };
}

/**
 * The switch draws no text: the board's `<button>` keeps the browser's own font and colour, which
 * nothing shows; the shop's takes the page's.
 */
const SWITCH_TEXT: Waiver[] = ["fontFamily", "fontSize", "lineHeight", "color"].map((property) => ({
  element: "switch",
  property,
  reason:
    "the switch has no text: the board's button keeps the browser's font, which nothing draws",
  decision: "spec 11 §1 item 6: what a board does not draw comes from the design system",
}));

function withPairs(region: Region, pairs: Pair[]): Region {
  return { ...region, pairs: [...(region.pairs ?? []), ...pairs] };
}

/**
 * "Guest order lookup · not found" (P6-9, #71): the AccountPages boards' lookup, outside the account
 * (no trail, no menu), with the board's three details sent and no order found.
 */
function guestOrderLookup(phone: boolean): Partial<Board> {
  return {
    status: "active",
    route: "/sales/guest/view",
    origin: "fixtures",
    setup: ["lookup-not-found"],
    regions: [
      ...shellRegions(),
      {
        name: "lookup",
        board: "main section:has(> h1)",
        page: 'main[data-template="guest-order"] [data-slot="guest-order-lookup"]',
        owner: P6_9,
        status: "enforced",
        // On phones the three fields are 16 px (the owner's rule, as the other account forms).
        ...(phone
          ? phoneFields(3)
          : { pairs: namedFields(["Order number", "Email", "Billing last name"]) }),
      },
      ...shellRegions({ header: false, footer: true }),
    ],
  };
}

/**
 * "Guest order cancellation" (P6-9, #71, D-208): the page Magento's cancellation e-mail opens, with
 * the board's order answered for the link's token (`guest-cancellation…`), and the button pressed
 * for the two answers it brings (`setup`).
 */
function guestCancellation(
  account: "guest-cancellation" | "guest-cancellation-canceled" | "guest-cancellation-closed",
  setup: string[] = [],
): Partial<Board> {
  const link = (name: string, goes: string): Pair => ({
    board: `button "${name}"`,
    page: `link "${name}"`,
    reason: `it goes to ${goes}: a link drawn as the board's button`,
  });
  return {
    status: "active",
    route: GUEST_CANCELLATION_ROUTE,
    origin: "fixtures",
    account,
    setup,
    regions: [
      ...shellRegions(),
      {
        name: "cancellation",
        board: "main section:has(> h1)",
        page: 'main[data-template="guest-cancel"] [data-slot="guest-cancellation"]',
        owner: P6_9,
        status: "enforced",
        pairs: [
          account === "guest-cancellation"
            ? link("Keep the order", "the guest order lookup")
            : account === "guest-cancellation-canceled"
              ? link("Continue shopping", "the home page")
              : link("Find a guest order", "the guest order lookup"),
        ],
      },
      ...shellRegions({ header: false, footer: true }),
    ],
  };
}

/** "Account · overview" (`Account`): the greeting row, the menu and the three sections. */
function accountOverviewBoard(phone: boolean): Partial<Board> {
  const section = (name: string, board: string, page: string, mask?: Region["mask"]): Region => ({
    name,
    board: `main section[aria-labelledby="${board}"]`,
    page: `${PAGE_ACCOUNT} [data-slot="${page}"]`,
    owner: P5_4,
    status: "enforced",
    ...(mask && { mask }),
  });
  return {
    status: "active",
    route: "/account",
    origin: "fixtures",
    account: "overview",
    regions: [
      ...shellRegions(),
      {
        name: "heading",
        board: "main > div:first-child",
        page: `${PAGE_ACCOUNT} [data-slot="account-heading"]`,
        owner: P5_4,
        status: "enforced",
        pairs: [SIGN_OUT_PAIR],
      },
      accountMenuRegion(phone),
      withPairs(
        section("orders", "orders-title", "recent-orders", {
          board: [".figure", "li > div:first-child > span", "li > div:nth-child(4)", ".wf-img"],
          page: [
            ".figure",
            '[data-slot="order-row"] > div:first-child > span',
            '[data-slot="order-row"] > div:nth-child(4)',
            '[data-slot="order-image"]',
          ],
          reason: ORDER_FIGURES,
        }),
        [
          {
            board:
              'listitem "[000000031] [12 Nov 2026] Shipped Tracking [1Z 999 AA1 01 2345 6784] [$198.00] Reorder"',
            page: 'listitem "00000000031 [12 Nov 2026] Shipped Tracking [1Z 999 AA1 01 2345 6784] $1,198.00 Reorder"',
            reason: ORDER_FIGURES,
          },
          {
            board: 'listitem "[000000027] [3 Oct 2026] Refunded [$89.00] View"',
            page: 'listitem "00000000027 [3 Oct 2026] Refunded CA$89.00 View"',
            reason: ORDER_FIGURES,
          },
          {
            board: 'button "Reorder"',
            page: 'button "Reorder order 00000000031"',
            reason: "reordering is an action (P5-4); its name says which order",
          },
          {
            board: 'button "View"',
            page: 'link "View order 00000000027"',
            reason:
              "it opens the order's page: a link drawn as the board's button, naming its order",
          },
        ],
      ),
      section("addresses", "addr-title", "default-addresses", {
        board: ["div:nth-child(2) > p.wf-muted"],
        page: ['[data-slot="address-card"]:nth-child(2) > p:nth-of-type(2)'],
        reason:
          "the board's billing address is a placeholder ([Second address], [City, State ZIP])",
      }),
      {
        ...section("profile", "prof-title", "profile-section"),
        pairs: [
          {
            board: "switch",
            page: 'switch "Email me about new arrivals and offers"',
            reason: "the switch is named by its label, which the board's markup does not tie to it",
          },
        ],
        extra: [
          {
            page: 'checkbox "Email me about new arrivals and offers"',
            reason: "Base UI's Switch keeps a visually hidden input for forms beside the switch",
          },
        ],
        waived: SWITCH_TEXT,
      },
      ...shellRegions({ header: false, footer: true }),
    ],
  };
}

/** "Account · orders" (`Account-orders`): four orders, page 1 of 2. */
const ACCOUNT_ORDERS_BOARD = accountBoard("orders", "/account/orders", false, [
  ACCOUNT_PAGE_HEADING,
  {
    name: "table",
    board: `${BOARD_CONTENT} > div:has(> table)`,
    page: `${PAGE_CONTENT} [data-slot="orders"] > div:has(> table)`,
    owner: P5_4,
    status: "enforced",
    mask: { board: [".figure"], page: [".figure"], reason: ORDER_FIGURES },
    pairs: ["00000000042", "00000000031", "00000000027", "00000000019"].flatMap((number, index) => {
      const nth = index === 0 ? "" : ` #${index + 1}`;
      return [
        {
          board: `link "View"${nth}`,
          page: `link "View order ${number}"`,
          reason: "each View names its order",
        },
        {
          board: `link "Reorder"${nth}`,
          page: `button "Reorder order ${number}"`,
          reason:
            "reordering is an action (P5-4): a button drawn as the board's link, naming its order",
        },
      ];
    }),
  },
  {
    name: "pagination",
    board: `${BOARD_CONTENT} nav.nl-pagination`,
    page: `${PAGE_CONTENT} nav[data-slot="pagination"]`,
    owner: P5_4,
    status: "enforced",
    pairs: [1, 2].map((number) => ({
      board: `link "${number}"`,
      page: `link "Page ${number}"`,
      reason: "each page link is named for assistive technology, as the listing's are (DS-7)",
    })),
    // As the category board's (DS-7): page 1's Previous in the design system's disabled state.
    mask: {
      board: ['a[aria-label="Go to the previous page"]'],
      page: ['[data-slot="pagination-previous"]'],
      reason: "page 1's Previous is disabled in the shop (the design system's disabled state)",
    },
    waived: [
      {
        element: "slot",
        property: "opacity",
        reason: "the design system's disabled state: a previous page that does not exist",
        decision: "spec 11 §1 item 6: states a board does not draw come from the design system",
      },
    ],
  },
]);

/** "Account · mobile · orders, empty" (`Account-orders-empty-mobile`). */
const ACCOUNT_ORDERS_EMPTY_BOARD = accountBoard("orders-empty", "/account/orders", true, [
  ACCOUNT_PAGE_HEADING,
  {
    name: "empty",
    board: `${BOARD_CONTENT} > div`,
    page: `${PAGE_CONTENT} [data-slot="orders-empty"]`,
    owner: P5_4,
    status: "enforced",
    pairs: [
      {
        board: 'button "Start shopping"',
        page: 'link "Start shopping"',
        reason: "it goes to the home page: a link drawn as the board's button",
      },
      {
        board: 'button "Find a guest order"',
        page: 'link "Find a guest order"',
        reason: "it goes to the guest order lookup (P6-9): a link drawn as the board's button",
      },
    ],
  },
]);

/** "Account · order detail" (`Account-order`, `Account-order-mobile`): the shipped order. */
function accountOrderBoard(phone: boolean): Partial<Board> {
  return accountBoard("order", "/account/orders/00000000031", phone, [
    {
      // The trail's last crumb names the order: its number is the board's placeholder.
      ...ACCOUNT_BREADCRUMB,
      name: "breadcrumb",
      // The last crumb's placeholder number is 7 px narrower in Archivo than a real one, so its
      // mask would differ by that much: the trail's pixels are compared on the orders board, whose
      // trail is the same but the last crumb, and its boxes here.
      mask: {
        board: ["ol"],
        page: ["ol"],
        reason: `${ORDER_FIGURES}; the same trail's pixels are compared on Account-orders`,
      },
      pairs: ["listitem", "slot"].map((role) => ({
        board: `${role} "Order [000000031]"`,
        page: `${role} "Order 00000000031"`,
        reason: ORDER_FIGURES,
      })),
      // The last crumb is set in Archivo, where the board's brackets are narrower than digits.
      waived: ['listitem "Order [000000031]"', "slot"].map((element) => ({
        element,
        property: "width",
        reason: "the board's brackets are placeholder notation; the number's own digits",
        decision:
          "D-087: order numbers in brackets are placeholders (as the footer's [Terms and conditions])",
      })),
    },
    {
      name: "heading",
      board: `${BOARD_CONTENT} > header`,
      page: `${PAGE_CONTENT} [data-slot="order"] > header`,
      owner: P5_4,
      status: "enforced",
      mask: { board: [".figure"], page: [".figure"], reason: ORDER_FIGURES },
      pairs: [
        {
          board: 'heading[1] "Order [000000031]"',
          page: 'heading[1] "Order 00000000031"',
          reason: ORDER_FIGURES,
        },
      ],
    },
    {
      // Reorder and Request cancellation (#401). The board draws both on its shipped order; the
      // state answers that order with Magento's `CANCEL` as well, which Magento itself gives only
      // before shipping (`magento/order-cancel.spec.ts`).
      name: "actions",
      board: `${BOARD_CONTENT} > header + div`,
      page: `${PAGE_CONTENT} [data-slot="order-actions"]`,
      owner: P5_4,
      status: "enforced",
      pairs: [
        {
          board: 'button "Reorder"',
          page: 'button "Reorder order 00000000031"',
          reason: "reordering is an action (P5-4); its name says which order",
        },
        {
          board: 'button "Request cancellation"',
          page: 'button "Request cancellation of order 00000000031"',
          reason: "it opens the cancellation's dialog (#401); its name says which order",
        },
      ],
    },
    {
      name: "shipment",
      board: `${BOARD_CONTENT} > section`,
      page: `${PAGE_CONTENT} [data-slot="order-shipment"]`,
      owner: P6_11,
      status: "expected-fail",
      issue: 73,
    },
    {
      name: "lines",
      board: `${BOARD_CONTENT} > ul`,
      page: `${PAGE_CONTENT} [data-slot="order"] > ul`,
      owner: P5_4,
      status: "enforced",
      mask: {
        board: [".figure", ".wf-img"],
        page: [".figure", '[data-slot="order-image"]'],
        reason: `${ORDER_FIGURES}; the product images are DS-4's`,
      },
      pairs: [
        {
          board:
            'listitem "Fisherman Jumper Colour: Ivory · Size: M · SKU W-KNT-05-IVORY-M Qty 1 · [$149.00] each [$149.00]"',
          page: 'listitem "Fisherman Jumper Colour: Ivory · Size: M · SKU W-KNT-05-IVORY-M Qty 1 · $1,149.00 each $1,149.00"',
          reason: ORDER_FIGURES,
        },
      ],
    },
    {
      name: "summary",
      board: `${BOARD_CONTENT} > div:last-of-type`,
      page: `${PAGE_CONTENT} [data-slot="order"] > div:last-child`,
      owner: P5_4,
      status: "enforced",
      mask: { board: [".figure"], page: [".figure"], reason: ORDER_FIGURES },
    },
  ]);
}

/** "Account · addresses" (`Account-addresses`, `Account-addresses-empty-mobile`). */
function accountAddressesBoard(empty: boolean): Partial<Board> {
  return accountBoard(empty ? "addresses-empty" : "addresses", "/account/addresses", empty, [
    {
      name: "heading",
      board: `${BOARD_CONTENT} > div:first-child`,
      page: `${PAGE_CONTENT} > div:first-child`,
      owner: P5_4,
      status: "enforced",
      pairs: [
        {
          board: 'button "Add an address"',
          page: 'link "Add an address"',
          reason: "it opens the address form's page: a link drawn as the board's button",
        },
      ],
    },
    empty
      ? {
          name: "empty",
          board: `${BOARD_CONTENT} > div:nth-child(2)`,
          page: `${PAGE_CONTENT} [data-slot="addresses-empty"]`,
          owner: P5_4,
          status: "enforced",
        }
      : {
          name: "list",
          board: `${BOARD_CONTENT} > div.cols-3`,
          page: `${PAGE_CONTENT} [data-slot="addresses"]`,
          owner: P5_4,
          status: "enforced",
          mask: {
            board: ["div:nth-child(3) > p"],
            page: ['[data-slot="address-card"]:nth-child(3) > p'],
            reason:
              "the board's third address is a placeholder ([Third address], [City, postcode])",
          },
          pairs: [
            ...[
              "24 Harbour Street, Portland",
              "Lindenstraße 12, Berlin",
              "8 Marlowe Road, London",
            ].map((name, index) => ({
              board: `link "Edit"${index === 0 ? "" : ` #${index + 1}`}`,
              page: `link "Edit the address ${name}"`,
              reason: "each Edit names its address",
            })),
            {
              board: 'link "Delete"',
              page: 'button "Delete the address 8 Marlowe Road, London"',
              reason:
                "deleting is an action: a button drawn as the board's link, naming its address",
            },
          ],
        },
  ]);
}

/**
 * "Account · wishlist" (`Account-wishlist`, `Account-wishlist-empty-mobile`; P5-7, D-165): the kept
 * products as the listing's cards with their stock and actions, or the empty box. The cards' data is
 * the board's own (`account-states.ts`).
 */
function accountWishlistBoard(empty: boolean): Partial<Board> {
  return accountBoard(empty ? "wishlist-empty" : "wishlist", "/account/wishlist", empty, [
    { ...ACCOUNT_PAGE_HEADING, owner: P5_7 },
    ...(empty
      ? [
          {
            name: "empty",
            board: `${BOARD_CONTENT} > div`,
            page: `${PAGE_CONTENT} [data-slot="wishlist-empty"]`,
            owner: P5_7,
            status: "enforced" as const,
          },
        ]
      : wishlistCards()),
  ]);
}

/**
 * The wishlist's cards, one region each (#497): the board does not stretch a card to its row, so
 * each card's buttons follow its own content. The fourth card is the reduced price, whose board
 * draws a discount badge the shop's tiles do not draw yet (#285): the badge widens the
 * price and wraps the stock badge onto a second row, 26 px the shop's card cannot match, so that
 * card is expected-fail on #285. Each card masks its image (DS-4's), as every card region does.
 */
function wishlistCards(): Region[] {
  const card = (index: number, extra: Partial<Region> = {}): Region => ({
    name: `card-${index}`,
    board: `${BOARD_CONTENT} > div.nl-cards > div:nth-child(${index})`,
    page: `${PAGE_CONTENT} [data-slot="wishlist"] > [data-slot="wishlist-item"]:nth-child(${index})`,
    owner: P5_7,
    status: "enforced",
    mask: {
      board: [".nl-img"],
      page: ['[data-slot="product-card-image"]'],
      reason: "the image is DS-4's",
    },
    // A card is as tall as its row, and the board's row is card 4's: its discount badge wraps the
    // stock badge onto a second row (#285), 4 px taller than the shop's tallest card. The cards are
    // compared above that, without their last 5 px rows: the bottom edge, so the card's bottom
    // hairline (`border-b` on `wishlist-item`) is compared by nothing on this board until #285.
    crop: {
      height: 479,
      reason: "the row's height is card 4's, whose board draws the discount badge (#285)",
    },
    ...extra,
  });
  return [
    card(1, {
      pairs: [
        {
          board: 'button "Choose options"',
          page: 'link "Choose options"',
          reason:
            "it opens the product page to choose the options: a link drawn as the board's button",
        },
      ],
    }),
    card(2),
    card(3, {
      pairs: [
        {
          board: 'button "View"',
          page: 'link "View"',
          reason: "it opens the sold-out product's page: a link drawn as the board's button",
        },
      ],
    }),
    card(4, {
      crop: undefined,
      status: "expected-fail",
      issue: 285,
      mask: {
        board: [".nl-img", ".nl-price"],
        page: ['[data-slot="product-card-image"]', '[data-slot="tile-price"]'],
        reason:
          "the image is DS-4's; the reduced price: the shop's tiles draw no discount badge yet (#285), the board's '−40 %'",
      },
      waived: [
        {
          element: 'status "−40 %"',
          reason: "the tiles draw no discount badge: the regular price struck through says it",
          decision: "#285: the tiles' discount badge is not built yet",
        },
      ],
    }),
  ];
}

/**
 * "Account · mobile · address form, error" (P6-5): Anna Berg's Berlin address in the checkout's
 * address form (spec 06 §3; Germany asks for no region), its phone number refused by the browser's
 * check (`refuse-address-phone`).
 */
const ACCOUNT_ADDRESS_FORM_BOARD = accountBoard(
  "addresses",
  "/account/addresses/2",
  true,
  [
    ACCOUNT_PAGE_HEADING,
    {
      name: "fields",
      board: `${BOARD_CONTENT} > div.cols-2`,
      page: `${PAGE_CONTENT} [data-slot="address-fields"]`,
      owner: P6_5,
      status: "enforced",
      pairs: [
        ...namedFields(["First name", "Last name", "Company (optional)", "Street address"]),
        { board: "textbox #5", page: 'textbox "Postcode"', reason: "named by its label" },
        { board: "textbox #6", page: 'textbox "City"', reason: "named by its label" },
        { board: "textbox #7", page: 'textbox "Phone"', reason: "named by its label" },
        { board: "combobox", page: 'combobox "Country"', reason: "named by its label" },
        {
          board: 'paragraph "Enter a phone number with digits, spaces, + or -."',
          page: "alert",
          reason:
            "the field's error is announced (FieldError, D-121), where the board draws a paragraph",
        },
      ],
      // Spec 06 §3: every street line the store takes, also on an edited address (owner,
      // 2026-12-19, #67); the board draws one.
      omit: {
        page: [
          // Relative to the region's root, the fields' grid.
          '[data-slot="account-field"]:has(input[autocomplete="address-line2"])',
        ],
        reason: "the store's second street line, which the board does not draw",
        decision:
          "owner, 2026-12-19 (#67): every street line the store takes, also on an edited address",
      },
      waived: [...(phoneFields(8).waived ?? []), ...refusedEdge(["slot #8"])],
      mask: {
        board: ["input:not([type])", 'input[type="tel"]', "select"],
        page: ['[data-slot="input"]', '[data-slot="native-select"]'],
        reason:
          "Owner, 2026-11-23: form fields are 16 px on phones (iOS focus zoom); the refused field's edge is the design system's invalid state, which the canvas does not apply to a nested input",
      },
    },
    {
      name: "actions",
      board: `${BOARD_CONTENT} > div.cols-2 ~ div`,
      page: `${PAGE_CONTENT} [data-slot="address-form"] > div:last-child`,
      owner: P6_5,
      status: "enforced",
      pairs: [
        {
          board: 'button "Cancel"',
          page: 'link "Cancel"',
          reason: "it goes back to the address book: a link drawn as the board's ghost button",
        },
      ],
    },
  ],
  { setup: ["refuse-address-phone"] },
);

/** "Account · profile and password" (`Account-profile`): saved, then a wrong current password. */
const ACCOUNT_PROFILE_BOARD = toastOverFooter(
  accountBoard(
    "profile",
    "/account/profile",
    false,
    [
      ACCOUNT_PAGE_HEADING,
      {
        name: "details",
        board: `${BOARD_CONTENT} > div.cols-2 > section:nth-child(1)`,
        page: `${PAGE_CONTENT} section[data-slot="profile-details"]`,
        owner: P5_4,
        status: "enforced",
        pairs: namedFields(["First name", "Last name", "Email"]),
        extra: [{ page: 'region "Your details"', reason: SECTION_NAMED }],
      },
      {
        // Not "password": the reference index would pair that name with a hash (a secret scan's
        // false positive).
        name: "change",
        board: `${BOARD_CONTENT} > div.cols-2 > section:nth-child(2)`,
        page: `${PAGE_CONTENT} section[data-slot="profile-password"]`,
        owner: P5_4,
        status: "enforced",
        pairs: [
          ...namedFields(["Current password", "New password"]),
          {
            board: 'paragraph "The current password is not correct."',
            page: "alert",
            reason:
              "the field's error is announced (FieldError, D-121), where the board draws a paragraph",
          },
        ],
        extra: [{ page: 'region "Change password"', reason: SECTION_NAMED }],
        // The refused field's edge: the design system's `nl-input[aria-invalid]` (2 px destructive,
        // its padding 1 px less), which the board's canvas does not apply to a nested input.
        mask: {
          board: ['input[type="password"]'],
          page: ['input[type="password"]'],
          reason:
            "the refused field's edge is the design system's invalid state; the passwords' dots",
        },
        waived: ["Top", "Right", "Bottom", "Left"]
          .flatMap((side) => [`border${side}Width`, `border${side}Color`, `padding${side}`])
          .map((property) => ({
            element: "slot",
            property,
            reason: "a refused field: the design system's invalid state (`nl-input[aria-invalid]`)",
            decision: "spec 11 §1 item 6: states a board does not draw come from the design system",
          })),
      },
      toastRegion(["Your details were saved."]),
    ],
    { setup: ["profile-saved-and-refused"] },
  ),
);

// ---- Category (DS-7, #249) ----------------------------------------------------------------------

const BOARD_MAIN = "main";
const PAGE_MAIN = 'main[data-template="category"]';
const BOARD_DIALOG = '[role="dialog"]';
const PAGE_DIALOG = '[role="dialog"][data-slot="filter-drawer"]';

/** Women › Clothing in the fixtures: the category the boards draw. */
const CATEGORY_ROUTE = "/women/clothing";
/** The refine view the mobile boards draw: Colour: Black. */
const CATEGORY_BLACK = `${CATEGORY_ROUTE}?color=4`;
/** "No products match": Category: Trousers & jeans and Colour: Lilac, which Magento counts 0. */
const CATEGORY_NO_MATCH = `${CATEGORY_ROUTE}?category_uid=OQ%3D%3D&color=22`;

/** The breadcrumb, from "Home" as the boards draw it (owner, 2026-11-23, D-101). */
const CATEGORY_BREADCRUMB: Region = {
  name: "breadcrumb",
  board: `${BOARD_MAIN} nav[aria-label="Breadcrumb"]`,
  page: `${PAGE_MAIN} nav[aria-label="Breadcrumb"]`,
  owner: DS7,
  status: "enforced",
};

const CATEGORY_HEADING: Region = {
  name: "heading",
  board: `${BOARD_MAIN} > header`,
  page: `${PAGE_MAIN} > header[data-slot="category-header"]`,
  owner: DS7,
  status: "enforced",
};

const CATEGORY_TOOLBAR: Region = {
  name: "toolbar",
  board: `${BOARD_MAIN} > div[style*="border-block"]`,
  page: `${PAGE_MAIN} [data-slot="listing-toolbar"]`,
  owner: DS7,
  status: "enforced",
  extra: [
    {
      page: "paragraph",
      reason:
        "the count's live region for screen readers (visually hidden, empty until a listing link is followed)",
    },
  ],
};

const CATEGORY_CHIPS: Region = {
  name: "chips",
  board: `${BOARD_MAIN} [role="group"][aria-label="Active filters"]`,
  page: `${PAGE_MAIN} [data-slot="active-filters"]`,
  owner: DS7,
  status: "enforced",
};

/** A chip is the design system's FilterChip, a button; the shop's removes the filter by its link. */
function chipPairs(chips: string[]): Pair[] {
  return chips.map((chip) => ({
    board: `button "Remove filter ${chip}"`,
    page: `link "Remove filter ${chip}"`,
    reason: "removing a filter loads the listing without it, so it is a link (spec 03 §3.2)",
  }));
}

/** The card's image slot and its line of attributes, whose words the boards make up. */
const CARD_MASK = {
  board: [".nl-img", '.nl-swatch:has(> span[style*="conic"])', ".nl-card-attrs"],
  page: [
    '[data-slot="product-card-image"]',
    '[data-slot="product-card"] li:has(> img)',
    '[data-slot="product-card-details"]',
  ],
  reason:
    "the image is DS-4's; a pattern's swatch is drawn as a pattern on the boards and is Magento's swatch image in the shop; the attributes' words are illustrative on the boards (\"Slim fit\"), Magento's values in the shop (D-091)",
};

/** The card's colour list: the boards name it "Colours", the shop by Magento's attribute ("Colour"). */
const SWATCH_PAIRS: Pair[] = Array.from({ length: 24 }, (_, index) => {
  const n = index === 0 ? "" : ` #${index + 1}`;
  return {
    board: `list "Colours"${n}`,
    page: `list "Colour"${n}`,
    reason: "the list is named by Magento's attribute label (D-091)",
  };
});

/** The grid's list and items, which the board draws as plain boxes. */
const GRID_EXTRA: Extra[] = [
  { page: 'list "Products"', reason: "the cards are a list of products for assistive technology" },
  { page: "listitem *", reason: "each card is an item of that list" },
];

/**
 * The facets the desktop board draws in the order the shop has them: Magento's order puts Price
 * before Category and Waist and Length after Size, where the board (which says "Facets in Magento's
 * order") draws its own; each facet is its own region, so the order does not move the others.
 */
function facetRegion(
  name: string,
  boardSection: number,
  code: string,
  extra: Partial<Region> = {},
  dialog = false,
): Region {
  const root = dialog
    ? `${BOARD_DIALOG} section:nth-of-type(${boardSection})`
    : `${BOARD_MAIN} aside > section:nth-of-type(${boardSection})`;
  return {
    name,
    board: root,
    page: dialog
      ? `${PAGE_DIALOG} [data-facet="${code}"]`
      : `${PAGE_MAIN} aside [data-facet="${code}"]`,
    owner: DS7,
    status: "enforced",
    extra: FACET_EXTRA,
    ...extra,
  };
}

/**
 * The colour facet: its first six colours are the fixtures'; the board's last two (Navy, Lilac) and
 * its "Show 9 more" are made up (the fixtures have Sage, Forest and seventeen more). Those two rows
 * and the fold's words are masked; their boxes are compared.
 */
const COLOUR_MASK = {
  board: ["li:nth-child(n+7)", "a.wf-link"],
  page: ["li:nth-child(n+7)", '[data-slot="facet-more"] > summary'],
  reason: "the board's seventh and eighth colours and its count of the rest are illustrative",
};

/** The facet headings are the disclosures' summaries: a button around the heading. */
const FACET_EXTRA: Extra[] = [
  "Category",
  "Price",
  "Colour",
  "Size",
  "Waist",
  "Length",
  "Brand",
  "Material",
  "Season",
  "Fit",
  "Pattern",
  "Sleeve length",
  "Neckline",
  "Sustainable",
].map((name) => ({
  page: `button "${name}"`,
  reason: "a facet opens and closes by its heading's row (#225): a summary around the heading",
}));

/** "Category · desktop · default view, page 1 of 2". */
const CATEGORY: Partial<Board> = {
  status: "active",
  route: CATEGORY_ROUTE,
  origin: "fixtures",
  pairs: [
    ...SWATCH_PAIRS,
    ...["1", "2"].map((page) => ({
      board: `link "${page}"`,
      page: `link "Page ${page}"`,
      reason: 'a page link is named "Page N" for assistive technology; it shows the number',
    })),
  ],

  regions: [
    ...shellRegions(),
    CATEGORY_BREADCRUMB,
    CATEGORY_HEADING,
    CATEGORY_TOOLBAR,
    facetRegion("facet-category", 1, "category_uid"),
    facetRegion("facet-price", 2, "price"),
    facetRegion("facet-colour", 3, "color", { mask: COLOUR_MASK }),
    facetRegion("facet-size", 4, "size"),
    facetRegion("facet-closed", 6, "material"),
    {
      name: "grid",
      board: `${BOARD_MAIN} .nl-cards`,
      page: `${PAGE_MAIN} [data-slot="product-grid"]`,
      owner: DS7,
      status: "enforced",
      mask: CARD_MASK,
      extra: GRID_EXTRA,
      // Rows after the first carry the boards' made-up data (cards without attributes, a sale's
      // badge the tile cannot show yet, #285): the first row is the card's design.
      crop: { height: 457, reason: "the first row of cards; later rows draw illustrative data" },
    },
    {
      name: "pagination",
      board: `${BOARD_MAIN} div:has(> * > nav[aria-label="Pages"])`,
      page: `${PAGE_MAIN} div:has(> nav[data-slot="pagination"])`,
      owner: DS7,
      status: "enforced",
      // Page 1 has no previous page: the shop shows "Previous" in the design system's disabled
      // state (opacity 0.5, spec 11 §1 item 6); the board draws it enabled.
      mask: {
        board: ['a[aria-label="Go to the previous page"]'],
        page: ['[data-slot="pagination-previous"]'],
        reason: "page 1's Previous is disabled in the shop (the design system's disabled state)",
      },
      waived: [
        {
          element: "slot",
          property: "opacity",
          reason: "the design system's disabled state: a previous page that does not exist",
          decision: "spec 11 §1 item 6: states a board does not draw come from the design system",
        },
      ],
    },
    ...shellRegions({ header: false, footer: true }),
  ],
};

/** "Category · mobile · refine view (Colour: Black)". */
const CATEGORY_MOBILE: Partial<Board> = {
  status: "active",
  route: CATEGORY_BLACK,
  origin: "fixtures",
  pairs: [...SWATCH_PAIRS, ...chipPairs(["Colour: Black"])],
  regions: [
    ...shellRegions(),
    CATEGORY_BREADCRUMB,
    CATEGORY_HEADING,
    CATEGORY_TOOLBAR,
    CATEGORY_CHIPS,
    {
      name: "card",
      board: `${BOARD_MAIN} .nl-cards .nl-card`,
      page: `${PAGE_MAIN} [data-slot="product-grid"] > li:first-child > [data-slot="product-card"]`,
      owner: DS7,
      status: "enforced",
      // The board puts the Linen Wrap Dress first; Magento's position puts the Satin Slip Skirt
      // first: the card's content is masked, its frame and the boxes of its parts compared. The
      // price is masked by its row, the card's foot: a price is as wide as its figures ("From
      // $129.00" 93 px on the board, "From $89.00" 85 px), a mask paints each side's own box, and
      // two masks of different widths alone differ in 0.27 % of the region's pixels. The foot is
      // the card's width on both sides and holds the price alone (listing cards show no stock,
      // spec 03 section 3.1); its box and its hairline (border width and colour) are still compared.
      mask: {
        board: [".nl-img", ".nl-swatches", ".nl-card-name", ".nl-card-attrs", ".nl-card-foot"],
        page: [
          '[data-slot="product-card-image"]',
          "ul",
          "h3",
          '[data-slot="product-card-details"]',
          '[data-slot="product-card-foot"]',
        ],
        reason:
          "the board's first card of Colour: Black is not Magento's first by position; the image is DS-4's",
      },
    },
    ...shellRegions({ header: false, footer: true }),
  ],
  interactions: [
    {
      name: "filter-drawer",
      status: "enforced",
      route: CATEGORY_BLACK,
      viewport: { width: 390, height: 844 },
    },
  ],
};

/** "Category · mobile · filter drawer open", on the refine view (Colour: Black). */
const CATEGORY_FILTERS_MOBILE: Partial<Board> = {
  status: "active",
  antialias: "grayscale",
  route: CATEGORY_BLACK,
  origin: "fixtures",
  setup: ["open-filter-drawer"],
  regions: [
    {
      name: "drawer-top",
      board: `${BOARD_DIALOG} > div:first-child`,
      page: `${PAGE_DIALOG} > [data-slot="sheet-header"]`,
      owner: DS7,
      status: "enforced",
    },
    ...(
      [
        ["drawer-category", 1, "category_uid"],
        ["drawer-price", 2, "price"],
      ] as const
    ).map(([name, section, code]) =>
      facetRegion(
        name,
        section,
        code,
        {
          // The board draws the default listing's options and counts in the refine view; the
          // shop shows Magento's for Colour: Black (another order and other counts).
          mask: {
            board: ["li"],
            page: ["li"],
            reason:
              "the board's counts are the unfiltered listing's; Magento's for the refine view",
          },
        },
        true,
      ),
    ),
    facetRegion(
      "drawer-colour",
      3,
      "color",
      {
        mask: {
          board: ["li:nth-child(n+7)"],
          page: ["li:nth-child(n+7)", '[data-slot="facet-more"]'],
          reason: "the board's seventh and eighth colours are illustrative",
        },
        crop: {
          height: 300,
          reason: "the board's drawer clips the list at its foot, where the shop's scrolls on",
        },
      },
      true,
    ),
    {
      name: "drawer-foot",
      board: `${BOARD_DIALOG} > div:nth-child(3)`,
      page: `${PAGE_DIALOG} > [data-slot="sheet-footer"]`,
      owner: DS7,
      status: "enforced",
      pairs: [
        {
          board: 'button "Clear all"',
          page: 'link "Clear all"',
          reason: "clearing the filters loads the listing without them: a link",
        },
      ],
    },
  ],
};

/** "Category · mobile · no products match": Category: Trousers & jeans and Colour: Lilac. */
const CATEGORY_EMPTY_MOBILE: Partial<Board> = {
  status: "active",
  route: CATEGORY_NO_MATCH,
  origin: "fixtures",
  pairs: [
    ...chipPairs(["Category: Trousers & jeans", "Colour: Lilac"]),
    {
      board: 'button "Clear all filters"',
      page: 'link "Clear all filters"',
      reason: "clearing the filters loads the listing without them: a link",
    },
  ],
  regions: [
    ...shellRegions(),
    CATEGORY_BREADCRUMB,
    CATEGORY_HEADING,
    CATEGORY_TOOLBAR,
    CATEGORY_CHIPS,
    {
      name: "empty",
      board: `${BOARD_MAIN} div[style*="padding: 32px 24px"]`,
      page: `${PAGE_MAIN} div:has(> h2[data-slot="listing-empty"])`,
      owner: DS7,
      status: "enforced",
    },
    ...shellRegions({ header: false, footer: true }),
  ],
};

// ---- Search (DS-9, #251) -----------------------------------------------------------------------

const PAGE_SEARCH = 'main[data-template="search"]';
/** The query the Search boards draw. */
const SEARCH_ROUTE = "/search?q=linen";
/** "No products match": a query Magento finds nothing for. */
const SEARCH_NO_RESULTS = "/search?q=qqzzxx";

/** The board's field is a textbox (no type); the shop's a searchbox (type=search). */
const SEARCHBOX_PAIRS: Pair[] = NOT_FOUND.pairs!;

const SEARCH_HEADING: Region = {
  name: "heading",
  board: `${BOARD_MAIN} > h1`,
  page: `${PAGE_SEARCH} > h1`,
  owner: DS9,
  status: "enforced",
};

const SEARCH_FORM: Region = {
  name: "form",
  board: `${BOARD_MAIN} > form`,
  page: `${PAGE_SEARCH} > form[role="search"]`,
  owner: DS9,
  status: "enforced",
};

/** The phone's field: 16 px, as the phone 404 board's (owner, 2026-11-23). */
const SEARCH_FORM_MOBILE: Region = {
  ...SEARCH_FORM,
  mask: {
    board: ["#q"],
    page: ['[data-slot="input"]'],
    reason: "Owner, 2026-11-23: search fields are 16 px on phones (iOS focus zoom)",
  },
  waived: NOT_FOUND_MOBILE.regions!.find((region) => region.name === "main")!.waived,
};

/** The board writes the query into the heading as an element of its own, read with spaces. */
function queryHeading(board: string, page: string): Pair {
  return {
    board: `heading[2] "${board}"`,
    page: `heading[2] "${page}"`,
    reason: "the board's template puts the query in its own element, which the extraction spaces",
  };
}

const SEARCH_RESULTS_HEADING: Region = {
  name: "results-heading",
  board: `${BOARD_MAIN} > h2`,
  page: `${PAGE_SEARCH} [data-slot="search-results"] > h2`,
  owner: DS9,
  status: "enforced",
  pairs: [queryHeading("Results for “ linen ”", "Results for “linen”")],
};

const SEARCH_TOOLBAR: Region = {
  ...CATEGORY_TOOLBAR,
  page: `${PAGE_SEARCH} [data-slot="listing-toolbar"]`,
  owner: DS9,
  // One count for every listing: the Category boards draw it on an 18 px line (enforced by DS-7),
  // the Search boards on the body's 20 px; the toolbar's height and the text's place are equal.
  waived: ["lineHeight", "height", "y"].map((property) => ({
    element: 'paragraph "6 products"',
    property,
    reason:
      "the toolbar's count is one component, drawn on an 18 px line by the Category boards and 20 px by the Search boards; centred in the same row",
    decision: "DS-9: the Category boards' version, enforced since DS-7 (#249)",
  })),
};

/**
 * A facet of the search's answer: the board draws its own options and counts ("counts
 * illustrative"), and fewer of them than Magento has for "linen"; its heading and first rows are
 * compared, their words masked.
 */
function searchFacet(name: string, section: number, code: string, height: number): Region {
  return {
    name,
    board: `${BOARD_MAIN} aside > section:nth-of-type(${section})`,
    page: `${PAGE_SEARCH} aside [data-facet="${code}"]`,
    owner: DS9,
    status: "enforced",
    extra: FACET_EXTRA,
    mask: {
      board: ["li"],
      page: ["li"],
      reason: "the board's options and counts are illustrative; Magento's for the query",
    },
    crop: {
      height,
      reason: "the board lists fewer options than Magento has for the query: its rows are compared",
    },
    waived: [
      {
        element: "list",
        property: "height",
        reason: "as long as Magento's options for the query, more than the board draws",
        decision: "spec 11 §7: data from Magento; the board's facets are illustrative",
      },
    ],
  };
}

/**
 * The first result card: the board puts the Linen Wrap Dress first, Magento's relevance the Linen
 * Trousers, so its content is masked (as the Category refine board's card, DS-7) and its frame and
 * the boxes of its parts compared; the image is DS-4's.
 */
const SEARCH_CARD: Region = {
  name: "card",
  board: `${BOARD_MAIN} .nl-cards .nl-card`,
  page: `${PAGE_SEARCH} [data-slot="product-grid"] > li:first-child > [data-slot="product-card"]`,
  owner: DS9,
  status: "enforced",
  mask: CATEGORY_MOBILE.regions!.find((region) => region.name === "card")!.mask,
  crop: {
    height: 411,
    reason:
      "down to the price row: the board's first card has a \"From\" price (a 20 px line) and Magento's first a plain one (18 px, as the board's own Linen Trousers); both are enforced through the Category boards' card",
  },
};

const SEARCH_CARD_MOBILE: Region = {
  ...SEARCH_CARD,
  crop: { ...SEARCH_CARD.crop!, height: 297 },
};

/** "Search · desktop · results" for "linen". */
const SEARCH: Partial<Board> = {
  status: "active",
  route: SEARCH_ROUTE,
  origin: "fixtures",
  pairs: [...SEARCHBOX_PAIRS, ...SWATCH_PAIRS],
  regions: [
    ...shellRegions(),
    SEARCH_HEADING,
    SEARCH_FORM,
    SEARCH_RESULTS_HEADING,
    SEARCH_TOOLBAR,
    searchFacet("facet-category", 1, "category_uid", 176),
    searchFacet("facet-colour", 2, "color", 148),
    SEARCH_CARD,
    ...shellRegions({ header: false, footer: true }),
  ],
};

/** "Search · mobile · results": the toolbar's Filters button opens the filter drawer. */
const SEARCH_MOBILE: Partial<Board> = {
  status: "active",
  route: SEARCH_ROUTE,
  origin: "fixtures",
  pairs: [...SEARCHBOX_PAIRS, ...SWATCH_PAIRS],
  regions: [
    ...shellRegions(),
    SEARCH_HEADING,
    SEARCH_FORM_MOBILE,
    SEARCH_RESULTS_HEADING,
    SEARCH_TOOLBAR,
    SEARCH_CARD_MOBILE,
    ...shellRegions({ header: false, footer: true }),
  ],
};

/** "Search · mobile · no results" for "qqzzxx": the menu's top categories to browse instead. */
const SEARCH_NO_RESULTS_MOBILE: Partial<Board> = {
  status: "active",
  route: SEARCH_NO_RESULTS,
  origin: "fixtures",
  pairs: SEARCHBOX_PAIRS,
  regions: [
    ...shellRegions(),
    SEARCH_HEADING,
    SEARCH_FORM_MOBILE,
    {
      name: "empty",
      board: `${BOARD_MAIN} div[style*="padding: 32px 24px"]`,
      page: `${PAGE_SEARCH} [data-slot="search-empty"] > div`,
      owner: DS9,
      status: "enforced",
      pairs: [queryHeading("No products match “ qqzzxx ”.", "No products match “qqzzxx”.")],
      extra: [
        {
          page: 'navigation "Or browse a category"',
          reason:
            "a named landmark around the category links (screen readers list it); it adds no box",
        },
      ],
    },
    ...shellRegions({ header: false, footer: true }),
  ],
};

const BOARD_PALETTE = '[role="dialog"][aria-label="Search"]';
const PAGE_PALETTE = '[role="dialog"][data-slot="search-palette"]';

/**
 * The palette's products: the board lists them in its own order, Magento's relevance in another
 * (the fixtures' answer for "linen"). Paired by place; their names and SKUs are masked, so the row
 * (thumbnail, padding, the active row's colour) is compared, not the words.
 */
const PALETTE_PRODUCTS = {
  board: [
    "Linen Wrap Dress W-DRS-01",
    "Linen Blouse W-TOP-05",
    "Linen Chore Jacket W-OUT-07",
    "Linen Drawstring Trousers W-TRS-04",
    "Linen Trousers M-TRS-05",
    "Linen Camp Shirt M-SHT-02",
  ],
  page: [
    "Linen Trousers M-TRS-05",
    "Linen Blouse W-TOP-05",
    "Linen Camp Shirt M-SHT-02",
    "Linen Chore Jacket W-OUT-07",
    "Linen Drawstring Trousers W-TRS-04",
    "Linen Wrap Dress W-DRS-01",
  ],
};

const PALETTE_LIST: Region = {
  name: "palette-list",
  board: `${BOARD_PALETTE} [role="listbox"]`,
  page: `${PAGE_PALETTE} [role="listbox"]`,
  owner: DS9,
  status: "enforced",
  pairs: [
    ...PALETTE_PRODUCTS.board.map((board, index) => ({
      board: `option "${board}"`,
      page: `option "${PALETTE_PRODUCTS.page[index]}"`,
      reason: "the board's order is its own; Magento's relevance orders the fixtures' answer",
    })),
    ...["Products", "Categories"].map((label, index) => ({
      board: `paragraph "${label}"`,
      page: index === 0 ? "presentation" : `presentation #${index + 1}`,
      reason:
        "a group's label is presentational in the shop (a listbox holds only options; the group takes its name from it)",
    })),
  ],
  mask: {
    board: ['[role="option"]:has(> .wf-img) > span:not(.wf-img)'],
    page: ['[role="option"]:has(> img) > span'],
    reason: "each row's product name and SKU: the board's order is not Magento's",
  },
  extra: [
    {
      page: "group*",
      reason: "the options are grouped for assistive technology, each group named by its label",
    },
  ],
};

const PALETTE_FIELD: Region = {
  name: "palette-field",
  board: `${BOARD_PALETTE} > div:first-child`,
  page: `${PAGE_PALETTE} > [data-slot="search-palette-field"]`,
  owner: DS9,
  status: "enforced",
  // The design system's Button renders an empty label beside the icon at size icon-sm (only
  // `icon` leaves it out), so the board's X sits 4 px left of the button's centre; the shop
  // centres it. The button is masked: its box, edge, radius and colours are still compared.
  mask: {
    board: ['button[aria-label="Close search"]'],
    page: ['[data-slot="dialog-close"]'],
    reason:
      "the design system's icon-sm Button puts its icon 4 px off centre (an empty label beside it); centred in the shop, kept so (#82, 2026-12-21)",
  },
};

const PALETTE_INTERACTION = (viewport: { width: number; height: number }): Interaction => ({
  name: "search-palette",
  status: "enforced",
  route: "/",
  viewport,
});

/** "Search · desktop · command palette": "linen" typed over the home page. */
const SEARCH_PALETTE: Partial<Board> = {
  status: "active",
  antialias: "grayscale",
  route: "/",
  origin: "fixtures",
  setup: ["open-search-palette"],
  regions: [
    PALETTE_FIELD,
    PALETTE_LIST,
    {
      name: "palette-hints",
      board: `${BOARD_PALETTE} > div:last-child`,
      page: `${PAGE_PALETTE} > [data-slot="search-palette-hints"]`,
      owner: DS9,
      status: "enforced",
    },
  ],
  interactions: [PALETTE_INTERACTION({ width: 1440, height: 900 })],
};

/** "Search · mobile · command palette": no key cap and no hints on phones. */
const SEARCH_PALETTE_MOBILE: Partial<Board> = {
  ...SEARCH_PALETTE,
  regions: [PALETTE_FIELD, PALETTE_LIST],
  interactions: [PALETTE_INTERACTION({ width: 390, height: 844 })],
};

// ---- Product (DS-8, #250) ----------------------------------------------------------------------

/** The Linen Wrap Dress in Olive, size S: the state the Product boards draw ("Only 2 left"). */
const PRODUCT_ROUTE = "/linen-wrap-dress?size=31&color=10";
/** The product's video in the gallery (#299): no demo product has one yet. */
const VIDEO_ISSUE = 299;

const BOARD_PRODUCT = "main";
const PAGE_PRODUCT = 'main[data-template="product"]';
const BOARD_GALLERY = `${BOARD_PRODUCT} section[aria-label="Product images"]`;
const PAGE_GALLERY = `${PAGE_PRODUCT} [data-slot="product-gallery"]`;
const BOARD_BUY = `${BOARD_PRODUCT} section[aria-label="Buy"]`;
const PAGE_BUY = `${PAGE_PRODUCT} [data-slot="product-summary"]`;

/**
 * The gallery's image buttons: on the board, buttons the canvas does not style, so they keep the
 * browser's own font (Arial 13.33 px) and text colour around an image slot with no text; the
 * shop's inherit the page's. A button that shows no text: its font and colour are not compared.
 */
function unstyledFont(elements: string[]): Waiver[] {
  return elements.flatMap((element) =>
    ["fontFamily", "fontSize", "lineHeight", "color"].map((property) => ({
      element,
      property,
      reason: "the board's button keeps the browser's font around an image with no text",
      decision: "spec 11 §1 item 6: what a board does not draw comes from the design system",
    })),
  );
}

const GALLERY_MASK = {
  board: [],
  page: ['[data-slot="gallery-image"]', '[data-slot="gallery-thumb"]'],
  reason: "the images are DS-4's (spec 11 §7)",
};

/** The main image, with the full-screen button on its corner. */
const PRODUCT_GALLERY: Region = {
  name: "gallery",
  board: `${BOARD_GALLERY} > div:first-child`,
  page: `${PAGE_GALLERY} > div:first-child`,
  owner: DS8,
  status: "enforced",
  mask: GALLERY_MASK,
  waived: unstyledFont(['button "View images full screen"', "slot"]),
};

/**
 * The thumbnails: the boards' sixth is the product's 360° video, which no demo product has yet
 * (#299); the Linen Wrap Dress has five images.
 */
const PRODUCT_THUMBS: Region = {
  name: "gallery-thumbs",
  board: `${BOARD_GALLERY} > ul`,
  page: `${PAGE_GALLERY} > [data-slot="gallery-thumbs"]`,
  owner: DS8,
  status: "expected-fail",
  issue: VIDEO_ISSUE,
  mask: GALLERY_MASK,
};

/** The trail from "Home" in the buy column (D-101: one line, the current page cut if need be). */
const PRODUCT_BREADCRUMB: Region = {
  name: "breadcrumb",
  board: `${BOARD_BUY} nav[aria-label="Breadcrumb"]`,
  page: `${PAGE_BUY} nav[aria-label="Breadcrumb"]`,
  owner: DS8,
  status: "enforced",
};

/** The brand above the name, the name, the SKU. */
const PRODUCT_HEADING: Region = {
  name: "heading",
  board: `${BOARD_BUY} > header`,
  page: `${PAGE_BUY} > header`,
  owner: DS8,
  status: "enforced",
};

const PRODUCT_PRICE: Region = {
  name: "price",
  board: `${BOARD_BUY} p.nl-price`,
  page: `${PAGE_BUY} [data-slot="product-price"] > p`,
  owner: DS8,
  status: "enforced",
};

const PRODUCT_SHORT: Region = {
  name: "short-description",
  board: `${BOARD_BUY} > p`,
  page: `${PAGE_BUY} > p`,
  owner: DS8,
  status: "enforced",
};

/**
 * A colour, one region each: Magento's position puts the colours Black, Sand, Olive and the size
 * before the colour, where the boards draw Sand, Olive, Black and the colour first. Each colour's
 * button, its swatch and its chosen edge are compared where it is.
 */
function colourRegion(colour: string, chosen = false): Region {
  const name = `Colour ${colour}${chosen ? ", chosen" : ""}`;
  return {
    name: `colour-${colour.toLowerCase()}`,
    board: `${BOARD_BUY} > fieldset button[aria-label="${name}"]`,
    page: `${PAGE_BUY} [data-option="color"] button[aria-label="${name}"]`,
    owner: DS8,
    status: "enforced",
  };
}

/**
 * The sizes, each with its stock under it once known ("Only 2 left", #243). A size is named by what
 * it shows, so its name holds the note (WCAG 2.5.3: axe fails the board's "Size S, chosen" beside
 * a visible "Only 2 left"); chosen is `aria-pressed`, as on the board.
 */
const PRODUCT_SIZES: Region = {
  name: "sizes",
  board: `${BOARD_BUY} > fieldset:nth-of-type(2) > div`,
  page: `${PAGE_BUY} [data-option="size"] > div`,
  owner: DS8,
  status: "enforced",
  pairs: [
    {
      board: 'button "Size S, chosen"',
      page: 'button "Size S Only 2 left"',
      reason: "the name holds the visible note (WCAG 2.5.3, label in name); chosen is aria-pressed",
    },
  ],
};

/**
 * The design system's Button renders an empty label beside its icon (only size `icon` leaves it
 * out), so the boards' heart sits 4 px left of the 44 px button's centre; the shop centres it
 * (D-175, #512). Masked on the phone boards only, where the offset (53 px) is over the region's
 * budget; on desktop it stays within it and the heart is compared. Box and styles still compared.
 */
const WISHLIST_BUTTON_MASK: NonNullable<Region["mask"]> = {
  board: ['button[aria-label="Add to wishlist"]'],
  page: ['[data-slot="wishlist-button"]'],
  reason:
    "the design system's Button puts the heart 4 px off centre (an empty label beside it); centred in the shop, kept so (#82, 2026-12-21)",
};

/**
 * The buy box: the stock badge, then the quantity stepper (P5-1), Add to cart and the wishlist
 * button (P5-7) in one row. The board draws the delivery note (P3-9's block) inside the box, the
 * shop after it, where its own hole keeps it out of the buy box's states: the region is compared
 * down to the row's end, on references exported with that crop (#497). The stepper is also
 * enforced on its own (`PRODUCT_STEPPER`).
 */
const PRODUCT_BUY_BOX: Region = {
  name: "buy-box",
  board: `${BOARD_BUY} > div:last-child`,
  page: `${PAGE_BUY} [data-slot="buy-box"]`,
  owner: P5_7,
  status: "enforced",
  crop: {
    height: 93,
    reason:
      "the stock badge and the buy row; the board's delivery note below them is P3-9's block, after the box in the shop",
  },
};

/** The wishlist button, which the Product boards draw and the product type boards leave out. */
const NO_WISHLIST_BUTTON: Pick<Region, "omit"> = {
  omit: {
    page: ['[data-slot="wishlist-button"]'],
    reason: "the type boards draw the buy row without the wishlist button the Product boards draw",
    decision: "P5-7 (D-165): every product page keeps its product with the wishlist button",
  },
};

/**
 * On phones the quantity field is 16 px (owner, 2026-11-23: iOS zooms in on focus below 16 px;
 * spec 07 section 6, as DS-8's quantity fields): its glyphs masked and its size waived.
 */
const PHONE_QUANTITY: Pick<Region, "mask" | "waived"> = {
  mask: {
    board: [".nl-stepper-value"],
    page: ['[data-slot="quantity-value"]'],
    reason: "Owner, 2026-11-23: form fields are 16 px on phones (iOS focus zoom)",
  },
  waived: [
    {
      element: "slot",
      property: "fontSize",
      reason: "16 px on phones",
      decision: "Owner: form fields are 16 px on phones, where iOS zooms in on focus below 16 px",
      approved: "2026-11-23",
    },
  ],
};

/**
 * On phones the buy box's quantity field is 16 px, as in the stepper's own region
 * (`PHONE_QUANTITY`): its glyphs masked and its size waived. The wishlist button is masked too
 * (`WISHLIST_BUTTON_MASK`, D-175).
 */
const PRODUCT_BUY_BOX_MOBILE: Region = {
  ...PRODUCT_BUY_BOX,
  ...PHONE_QUANTITY,
  mask: {
    board: [...WISHLIST_BUTTON_MASK.board, ...PHONE_QUANTITY.mask!.board],
    page: [...WISHLIST_BUTTON_MASK.page, ...PHONE_QUANTITY.mask!.page],
    reason: `${WISHLIST_BUTTON_MASK.reason}; ${PHONE_QUANTITY.mask!.reason}`,
  },
};

/** The buy box's quantity stepper (P5-1): "−" disabled at 1, the quantity, "+". */
const PRODUCT_STEPPER: Region = {
  name: "stepper",
  board: `${BOARD_BUY} > div:last-child .nl-stepper`,
  page: `${PAGE_BUY} [data-slot="buy-box"] [data-slot="quantity-stepper"]`,
  owner: P5_1,
  status: "enforced",
};

const PRODUCT_STEPPER_MOBILE: Region = { ...PRODUCT_STEPPER, ...PHONE_QUANTITY };

const PRODUCT_DESCRIPTION: Region = {
  name: "description",
  board: `${BOARD_PRODUCT} article > div:nth-child(2) > section:first-child`,
  page: `${PAGE_PRODUCT} [data-slot="product-description"]`,
  owner: DS8,
  status: "enforced",
};

/**
 * The spec table: Magento's attribute order puts Season before Fit, where the board draws Fit
 * first; those two rows' words are masked, their rules and boxes compared.
 */
const PRODUCT_DETAILS: Region = {
  name: "details",
  board: `${BOARD_PRODUCT} article > div:nth-child(2) > section:nth-child(2)`,
  page: `${PAGE_PRODUCT} [data-slot="product-details"]`,
  owner: DS8,
  status: "enforced",
  mask: {
    board: ["tr:nth-child(3) > *", "tr:nth-child(4) > *"],
    page: ["tr:nth-child(3) > *", "tr:nth-child(4) > *"],
    reason: "Magento's attribute order (Season, Fit) is not the board's (Fit, Season)",
  },
};

const PRODUCT_RELATED_HEADING: Region = {
  name: "related-heading",
  board: `${BOARD_PRODUCT} > section[aria-labelledby="related-title"] > h2`,
  page: `${PAGE_PRODUCT} [data-rail="related"] > h2`,
  owner: DS8,
  status: "enforced",
};

/**
 * A rail card with every part the card has: swatches, name, attribute line and price. The board's
 * second card, the Pleated Midi Dress, draws all four ("Recycled polyester · Regular fit"); its
 * first, the Slip Midi Dress, draws no attribute line, though Magento lists one for it ("Silk ·
 * Slim", D-091). The fixtures relate the Shirt Dress, Smock Mini Dress and Slip Midi Dress to the
 * Linen Wrap Dress, each with an attribute line, so the board's second card is compared with the
 * rail's first ("Organic cotton · Regular"): its frame and every part's box, the content masked
 * (as the Category refine board's card), nothing left out.
 */
const PRODUCT_RELATED_CARD: Region = {
  name: "related-card",
  board: `${BOARD_PRODUCT} > section[aria-labelledby="related-title"] .nl-cards > :nth-child(2) .nl-card`,
  page: `${PAGE_PRODUCT} [data-rail="related"] li:first-child > [data-slot="product-card"]`,
  owner: DS8,
  status: "enforced",
  mask: {
    board: [".nl-img", ".nl-swatches", ".nl-card-name", ".nl-card-attrs", ".nl-card-foot"],
    page: [
      '[data-slot="product-card-image"]',
      "ul",
      "h3",
      '[data-slot="product-card-details"]',
      '[data-slot="product-card-foot"]',
    ],
    reason: "the fixtures' related products are not the board's; the image is DS-4's",
  },
};

/** The thumbnails' names: the boards count six items (the video, #299), the dress has five. */
const THUMB_PAIRS: Pair[] = [1, 2, 3, 4, 5].map((index) => ({
  board: `button "Image ${index} of 6"`,
  page: `button "Image ${index} of 5"`,
  reason: "the boards' sixth item is the product's video (#299)",
}));

/**
 * The card-to-product morph (spec 07 section 8, D-134): the gallery's main image is its target, as
 * the board's note says. It starts on the search results, whose cards include the dress.
 */
function morphInteraction(viewport: Interaction["viewport"]): Interaction {
  return {
    name: "product-morph",
    status: "enforced",
    route: "/search?q=linen",
    viewport,
    prefetch: "/linen-wrap-dress",
  };
}

const PRODUCT_INTERACTIONS: Interaction[] = [
  {
    name: "full-screen-gallery",
    status: "enforced",
    route: PRODUCT_ROUTE,
    viewport: { width: 1440, height: 900 },
  },
  morphInteraction({ width: 1440, height: 900 }),
];

/** "Product · desktop" and its dark board. */
const PRODUCT: Partial<Board> = {
  status: "active",
  route: PRODUCT_ROUTE,
  origin: "fixtures",
  pairs: THUMB_PAIRS,
  regions: [
    ...shellRegions(),
    PRODUCT_GALLERY,
    PRODUCT_THUMBS,
    PRODUCT_BREADCRUMB,
    PRODUCT_HEADING,
    PRODUCT_PRICE,
    PRODUCT_SHORT,
    colourRegion("Sand"),
    colourRegion("Olive", true),
    colourRegion("Black"),
    PRODUCT_SIZES,
    PRODUCT_BUY_BOX,
    PRODUCT_STEPPER,
    PRODUCT_DESCRIPTION,
    PRODUCT_DETAILS,
    PRODUCT_RELATED_HEADING,
    PRODUCT_RELATED_CARD,
    ...shellRegions({ header: false, footer: true }),
  ],
  interactions: PRODUCT_INTERACTIONS,
};

/**
 * "Product · mobile" and its dark board: the same regions but the breadcrumb, which the phone
 * boards wrap onto a second line where the shop keeps one line and cuts the current page (D-101,
 * owner 2026-11-23: a trail that wraps moved the page when the web font arrived, DS-7).
 */
const PRODUCT_MOBILE: Partial<Board> = {
  ...PRODUCT,
  // Not the rail's card either: on phones the board's card starts at a fractional y (after the
  // content block's 416.19 px) and the page's at a whole pixel, so each of its five masked parts'
  // edges rounds one row apart, 1.7 % of the card (DS-8's runs, spec 11 §15). The same
  // ProductCard is enforced at this width by the Category refine board's `card` region, and the
  // rail's heading is compared here.
  regions: PRODUCT.regions!.filter(
    (region) => region !== PRODUCT_BREADCRUMB && region !== PRODUCT_RELATED_CARD,
  ).map((region) =>
    region === PRODUCT_STEPPER
      ? PRODUCT_STEPPER_MOBILE
      : region === PRODUCT_BUY_BOX
        ? PRODUCT_BUY_BOX_MOBILE
        : region,
  ),
  interactions: [morphInteraction({ width: 390, height: 844 })],
};

/**
 * A product type's board (`ProductTypes`): the buy column's breadcrumb (desktop boards only, as
 * above), price and, on phones, short description, laid out as the Product boards. The canvas
 * draws the column's header (line heights) and, on desktop, the short description's measure
 * differently on these boards than on the Product boards (#300, the owner's choice):
 * expected-fail on that issue. Each type's option form is the add-to-cart part P5-8 builds; a
 * virtual product's is the simple product's buy box.
 */
function productType(route: string, desktop: boolean, ...forms: Region[]): Partial<Board> {
  const canvasDisagrees = { status: "expected-fail" as const, issue: 300 };
  return {
    status: "active",
    route,
    origin: "fixtures",
    regions: [
      ...shellRegions(),
      ...(desktop ? [PRODUCT_BREADCRUMB] : []),
      { ...PRODUCT_HEADING, ...canvasDisagrees },
      PRODUCT_PRICE,
      // The measure differs only where the column is wider than 60 characters: on phones it agrees.
      desktop ? { ...PRODUCT_SHORT, ...canvasDisagrees } : PRODUCT_SHORT,
      ...forms,
    ],
  };
}

function typeForm(board: string, page: string, checks: Partial<Region> = {}): Region {
  return {
    name: "add-to-cart",
    board: `${BOARD_BUY} ${board}`,
    page: `${PAGE_BUY} ${page}`,
    owner: P5_8,
    status: "enforced",
    ...checks,
  };
}

/** "Product · desktop · full-screen gallery": the gallery opened from the main image. */
const PRODUCT_FULLSCREEN: Partial<Board> = {
  status: "active",
  antialias: "grayscale",
  route: PRODUCT_ROUTE,
  origin: "fixtures",
  setup: ["open-gallery"],
  pairs: THUMB_PAIRS,
  regions: [
    {
      name: "viewer-top",
      board: '[role="dialog"] > div:first-child',
      page: '[role="dialog"][data-slot="full-screen-gallery"] > div:first-child',
      owner: DS8,
      status: "enforced",
      // The count is of six items on the board (the video, #299) and the caption is Magento's
      // media label ("Linen Wrap Dress - Olive / S" for the chosen variant's image).
      mask: {
        board: ["span:nth-child(1)", "span:nth-child(2)"],
        page: ["span:nth-child(1)", "span:nth-child(2)"],
        reason: "the count of the boards' six items (#299); the caption is Magento's media label",
      },
    },
    {
      name: "viewer-stage",
      board: '[role="dialog"] > div:nth-child(2)',
      page: '[role="dialog"][data-slot="full-screen-gallery"] > div:nth-child(2)',
      owner: DS8,
      status: "enforced",
      crop: {
        height: 747,
        reason:
          "the export paints every image slot, the page's main image under the dialog too, which shows in the stage's bottom padding on the board",
      },
      mask: {
        board: [],
        page: ['[data-slot="full-screen-stage"]'],
        reason: "the image is DS-4's (spec 11 §7)",
      },
    },
    {
      name: "viewer-thumbs",
      board: '[role="dialog"] > ul',
      page: '[role="dialog"][data-slot="full-screen-gallery"] > ul',
      owner: DS8,
      status: "expected-fail",
      issue: VIDEO_ISSUE,
    },
  ],
};

// The Home boards (DS-11): the CMS home page, its blocks as bands across the window. The demo home
// (Shubo_DemoContent, D-096) is the boards' tree; each block is a region of its own.
const HOME_PAGE = 'main[data-template="home"]';

function homeRegion(
  name: string,
  board: string,
  block: string,
  details: Partial<Region> = {},
): Region {
  return {
    name,
    board: `main > section[aria-labelledby="${board}"]`,
    page: `${HOME_PAGE} [data-block="${block}"]`,
    owner: DS11,
    status: "enforced",
    ...details,
  };
}

const HOME_CATEGORIES = ["Women", "Men", "Accessories", "Studio", "New In", "Sale"];

/** The design system's Button is a `<button>` on the boards; a block's call to action is a link. */
function actionPairs(labels: string[]): Pair[] {
  return labels.map((label) => ({
    board: `button "${label}"`,
    page: `link "${label}"`,
    reason: "a block's call to action goes to a page, so it is a link styled as the button",
  }));
}

/** An image slot of a block: the boards draw hatching, the shop Magento's image (DS-4). */
function imageMask(page: string) {
  return { board: [".wf-img"], page: [page], reason: "the image is DS-4's" };
}

/**
 * The board writes a note under the carousel ("A carousel scrolls sideways with the native scroll
 * and arrow buttons…") as muted text, not as one of its tags: an annotation, which the shop does not
 * show. The region is compared down to the cards' row.
 */
const CAROUSEL_NOTE: Partial<Region> = {
  waived: [
    {
      element: 'region "New in"',
      property: "height",
      reason: "the board's note under the cards is an annotation of the canvas, not shop text",
      decision: "DS-11 (D-108): what a carousel does is spec 07 §6's, said by the note",
    },
  ],
};

const NEW_IN_DESKTOP: Partial<Region> = {
  ...CAROUSEL_NOTE,
  crop: { height: 600, reason: "down to the cards' row: the note under it is an annotation" },
};

/**
 * On phones the board draws the four cards as two rows; the carousel shows them in one row that
 * scrolls, two to the view. Its first row is compared, with the cards scrolled out of view taken out.
 */
const NEW_IN_MOBILE: Partial<Region> = {
  ...CAROUSEL_NOTE,
  crop: {
    height: 386,
    reason: "the first row of cards: the board's second row is the carousel's scroll",
  },
  omit: {
    page: ['[data-slot="carousel-list"] > li:nth-child(n+3)'],
    reason: "cards three and four are scrolled out of view (two to the view on phones)",
    decision: "spec 04 §4.4 and spec 11 §1.1: a carousel scrolls sideways natively",
  },
};

/**
 * On phones the board draws New In as two rows of cards and a note, the page as one sideways row,
 * so every region below lands on another sub-pixel phase (measured: 0.125 px): the visual check
 * puts the page region on the board's phase (spec 11 section 6).
 */
const SUBPIXEL_BELOW_NEW_IN =
  "below New In, which the board draws as two rows and a note and the page as one sideways row: 0.125 px of sub-pixel phase";

function homeRegions(mobile: boolean): Region[] {
  return [
    ...shellRegions(),
    {
      name: "promises",
      board: 'main > section[aria-label="Shop promises"]',
      page: `${HOME_PAGE} [data-block="usp-bar"]`,
      owner: DS11,
      status: "enforced",
      mask: {
        board: ["svg", "li:nth-child(3)"],
        page: ["svg", "li:nth-child(3)"],
        reason:
          "the board's icons and third promise are placeholders ('[Returns promise from the CMS]'); the demo's own",
      },
    },
    homeRegion("hero", "hero-title", "hero", {
      mask: imageMask('[data-slot="hero-image"]'),
      pairs: actionPairs(["Shop the collection", "New In"]),
    }),
    homeRegion("categories", "cats-title", "category-tiles", {
      mask: imageMask('[data-slot="category-tile-image"]'),
      pairs: HOME_CATEGORIES.flatMap((name) =>
        ["link", "listitem"].map((role) => ({
          board: `${role} "4:5 ${name}"`,
          page: `${role} "${name}"`,
          reason: "the board's image slot carries its ratio as a label inside the link",
        })),
      ),
    }),
    homeRegion(
      "brands",
      "brands-title",
      "brand-strip",
      mobile ? { alignSubpixel: { reason: SUBPIXEL_BELOW_NEW_IN } } : {},
    ),
    homeRegion("new-in", "new-title", "product-carousel", {
      mask: CARD_MASK,
      pairs: SWATCH_PAIRS,
      extra: [
        {
          page: 'list "New in"',
          reason: "the carousel's cards are a list named by its heading; the board's grid is a div",
        },
        { page: "listitem *", reason: "the carousel's list items: its cards" },
        ...["Previous products", "Next products"].map((name) => ({
          page: `button "${name}"`,
          reason:
            "the carousel's arrows (spec 07 §6), which the board's note names and does not draw; shown only while the cards overflow",
        })),
      ],
      ...(mobile ? NEW_IN_MOBILE : NEW_IN_DESKTOP),
    }),
    {
      name: "lookbook",
      board: 'main > section[aria-label="Lookbook"]',
      page: `${HOME_PAGE} [data-block="columns"]`,
      owner: D196,
      status: "enforced",
      mask: imageMask('[data-block="image"] img'),
      ...(mobile ? { alignSubpixel: { reason: SUBPIXEL_BELOW_NEW_IN } } : {}),
      // The board's image slots carry their placeholder's label; the page's links hold only the
      // photo, named by its alt, which the layout does not key them by.
      pairs: [
        {
          board: 'link "Image · its own proportions (4:5 here) · lazy"',
          page: "link",
          reason:
            "the board names its slot's link by the placeholder's label; the page's holds the photo",
        },
        {
          board: 'link "Image · 4:5 · lazy"',
          page: "link #2",
          reason:
            "the board names its slot's link by the placeholder's label; the page's holds the photo",
        },
      ],
      waived: [
        {
          element: 'region "Lookbook"',
          reason:
            "the board names its section for the reader of the canvas; the Columns block has no name to give. Its root is not compared, its images, captions and links are",
          decision:
            "#549 (D-196): a test mapping of a role, listed under the pull request's loosened checks",
        },
      ],
    },
    homeRegion("sale", "sale-title", "banner", { pairs: actionPairs(["Shop the sale"]) }),
    homeRegion("studio", "studio-title", "media-text", {
      mask: imageMask('[data-slot="media-text-image"]'),
      pairs: actionPairs(["Visit Studio"]),
    }),
    ...shellRegions({
      header: false,
      footer: true,
      // The 21:9 hero leaves every section below it on a fractional y; the footer's last pixel row
      // is then a blend of its colour and what lies under the page, which differs board to page.
      ...(mobile
        ? {}
        : {
            footerCrop: {
              height: 365,
              reason:
                "all but the last pixel row: the Home boards end on a fractional y (the 21:9 hero), and that row blends with what lies under the page",
            },
          }),
    }),
  ];
}

// The CmsPage boards (DS-11): a page built from blocks. The state is the test page
// tests/e2e/pages/cms-page-board.test, the CMS route's view with the boards' own words
// (tests/fixtures/cms/board-page.ts). Each part of the page is a region of its own.
const CMS_PAGE = 'main[data-template="cms"]';

function cmsRegion(name: string, board: string, page: string): Region {
  return {
    name,
    board: `main ${board}`,
    page: `${CMS_PAGE} ${page}`,
    owner: DS11,
    status: "enforced",
  };
}

// ---- Contact (P5-9, #224) ------------------------------------------------------------------------

const PAGE_CONTACT = 'main[data-template="contact"]';
const BOARD_INTRO =
  'paragraph "Questions about an order, a size or a product? Write to us; we answer within [two working days]."';
const BOARD_DETAILS = 'paragraph "[Shop email] [Shop phone, opening hours] [Shop address]"';

/**
 * "Contact · desktop" (spec 05 section 7, D-138, D-139): the form sent, so its toast shows (#546)
 * and the form is empty again, as the board draws it; the details are the demo's
 * `storefront-contact` block. The board writes the shop's own words as placeholders: the response
 * time in the intro (a promise the product cannot make for every shop: it belongs in the shop's
 * details) and the three lines of details. Their text and pixels are not compared; their boxes are.
 */
const CONTACT_BOARD: Partial<Board> = {
  status: "active",
  route: "/contact",
  origin: "fixtures",
  setup: ["send-contact-message"],
  regions: footerUnderToast([
    ...shellRegions(),
    {
      name: "breadcrumb",
      board: 'main nav[aria-label="Breadcrumb"]',
      page: `${PAGE_CONTACT} nav[aria-label="Breadcrumb"]`,
      owner: P5_9,
      status: "enforced",
    },
    {
      name: "form",
      board: "main > div > section",
      page: `${PAGE_CONTACT} [data-slot="contact"]`,
      owner: P5_9,
      status: "enforced",
      mask: {
        board: ["> p"],
        page: ["> p"],
        reason: "the board's intro promises a response time as a placeholder, [two working days]",
      },
      pairs: [
        ...namedFields(["Name", "Email", "Phone (optional)"]),
        {
          board: BOARD_INTRO,
          page: 'paragraph "Questions about an order, a size or a product? Write to us."',
          reason: "the response time is the shop's own word, in its details, not the product's",
        },
      ],
      waived: [
        {
          element: BOARD_INTRO,
          reason:
            "the intro leaves out the board's response-time promise, [two working days], since a promise is the shop's to make, in its details block",
          decision:
            "kept out, #82 (2026-12-21): a code-owned text cannot promise a shop's response time",
        },
      ],
    },
    {
      name: "details",
      board: "main > div > aside",
      page: `${PAGE_CONTACT} [data-slot="contact-details"]`,
      owner: P5_9,
      status: "enforced",
      mask: {
        board: ["p"],
        page: ["p"],
        reason:
          "the board writes the shop's details as placeholders; the demo's own (Shubo_DemoContent)",
      },
      pairs: [
        {
          board: "complementary",
          page: 'complementary "Other ways to reach us"',
          reason: "the box is named by its heading; the board's has no name",
        },
        {
          board: BOARD_DETAILS,
          page: 'paragraph "hello@example.com +1 555 0100, Mon–Fri 9:00–17:00 12 Loom Street, Portland, OR 97201"',
          reason: "the board's brackets are placeholder notation; the demo shop's details",
        },
      ],
      waived: [
        {
          element: BOARD_DETAILS,
          reason: "the board's brackets are placeholder notation; each shop writes its own details",
          decision: "Claude, P5-9 (#224): the details are the shop's CMS block (D-139)",
        },
      ],
      extra: [
        {
          page: 'link "hello@example.com"',
          reason: "the demo's address is a mailto link; the board's placeholder is plain text",
        },
      ],
    },
    ...shellRegions({ header: false, footer: true }),
    toastRegion(["Thanks. We received your message."]),
  ]),
};

const CMS: Partial<Board> = {
  status: "active",
  route: "/default/e2e/cms-page-board.test",
  origin: "fixtures",
  regions: [
    ...shellRegions(),
    cmsRegion("breadcrumb", 'nav[aria-label="Breadcrumb"]', 'nav[aria-label="Breadcrumb"]'),
    cmsRegion("heading", "header", "article > header"),
    cmsRegion("on-this-page", 'nav[aria-label="On this page"]', 'nav[aria-label="On this page"]'),
    cmsRegion("rich-text", "section:nth-of-type(1)", '[data-block="rich-text"]'),
    {
      ...cmsRegion("size-guide", "section:nth-of-type(2)", '[data-block="spec-table"]'),
      // Named, so a screen reader landing on it hears what it holds (#311's review); the boards'
      // table has no name.
      pairs: [
        {
          board: "table",
          page: `table "Size guide: women's clothing"`,
          reason: "the table is named by its heading; the board's has no name",
        },
      ],
      extra: [
        {
          page: `region "Size guide: women's clothing"`,
          reason: "the focusable box that scrolls the table on phones, named as the table",
        },
      ],
    },
    {
      ...cmsRegion("questions", "section:nth-of-type(3)", '[data-block="faq"]'),
      extra: [
        {
          page: "region *",
          reason:
            "closed answers stay in the HTML, hidden until found (spec 04 §4.4): they take no space",
        },
      ],
    },
    ...shellRegions({ header: false, footer: true }),
  ],
};

const HOME: Partial<Board> = {
  status: "active",
  route: "/",
  origin: "fixtures",
  regions: homeRegions(false),
};

const HOME_MOBILE: Partial<Board> = { ...HOME, regions: homeRegions(true) };

// ---- Cart (P5-1, #53) --------------------------------------------------------------------------

// The cart's states load a fixture cart (Shubo_E2eFixtures' board carts, fixed masked IDs) through
// the cart cookie (`cart`). The boards draw the demo catalogue's products and the coupon WELCOME10;
// the board carts hold them, except the line that needs attention, which is the fixtures'
// E2E-LOWSTOCK (two in a cart where one is in stock), where the boards draw the demo's socks. The
// images are DS-4 placeholders on the boards. Magento lists a line's options in its own order (Size
// before Colour) where the boards draw Colour first, so a line's option text is masked.

const BOARD_CART_DRAWER = '[role="dialog"][aria-labelledby="cart-title"]';
const PAGE_CART_DRAWER = '[data-slot="cart-drawer"]';
const CART_ROUTE = "/cart";

/** The boards' line items, by board: their names are their data, so they are matched by content. */
const BOARD_LINE_ITEMS: Record<string, string[]> = {
  drawer: [
    "Linen Wrap Dress $129.00 Colour: Olive · Size: S · $129.00 each Edit Remove",
    "Wool Mini Skirt $79.00 Colour: Charcoal · Size: M · $79.00 each Edit Remove",
    "Merino Hiking Socks $36.00 One size · $18.00 each Remove",
  ],
  updating: [
    "Linen Wrap Dress $129.00 Colour: Olive · Size: S · $129.00 each Edit Remove",
    "Wool Mini Skirt Updating… Colour: Charcoal · Size: M · $79.00 each Updating Edit Remove",
    "Merino Hiking Socks $36.00 One size · $18.00 each The requested qty is not available Remove",
  ],
  page: [
    "Linen Wrap Dress Colour: Olive · Size: S · $129.00 each $129.00 Edit Remove",
    "Wool Mini Skirt Colour: Charcoal · Size: M · $79.00 each $79.00 Edit Remove",
    "Merino Hiking Socks One size · $18.00 each $36.00 Only 1 left. Lower the quantity to 1 to check out. Remove",
  ],
};

const LOW_STOCK_REASON =
  "the line that needs attention is the fixtures' E2E-LOWSTOCK, where the boards draw the demo's socks";

/**
 * A cart lines region's masks, pairs and waivers. Masked: the images (DS-4's placeholders), each
 * line's option text (Magento's order: Size before Colour) and, on the boards whose third line is
 * the fixtures' E2E-LOWSTOCK, that line's name and Magento's message. The list items are matched by
 * what they hold, not by name, which is their content.
 */
function cartLineChecks(
  layout: "drawer" | "updating" | "page",
  lowStock: boolean,
  phone: boolean,
): Pick<Region, "mask" | "pairs" | "waived" | "extra"> {
  const board = [".wf-img", ".wf-muted"];
  const page = ['[data-slot="cart-line-image"]', '[data-slot="cart-line-details"]'];
  if (phone) {
    // The quantity field is 16 px on phones (owner, 2026-11-23: iOS zooms in on focus below 16 px;
    // spec 07 section 6): each stepper is compared as a box, its contents on the desktop boards.
    board.push(".nl-stepper");
    page.push('[data-slot="quantity-stepper"]');
  }
  const pairs: Pair[] = [];
  if (lowStock) {
    board.push("li:nth-child(3) a:not(.wf-link)", 'li:nth-child(3) [role="alert"]');
    page.push('li:nth-child(3) [data-slot="cart-line-name"]', 'li:nth-child(3) [role="alert"]');
    for (const role of ["group", "textbox"]) {
      pairs.push({
        board: `${role} "Quantity of Merino Hiking Socks"`,
        page: `${role} "Quantity of E2E Low stock"`,
        reason: LOW_STOCK_REASON,
      });
    }
    // The approved boards draw Remove as a button named after its line in every view (#547).
    pairs.push({
      board: 'button "Remove Merino Hiking Socks"',
      page: 'button "Remove E2E Low stock"',
      reason: LOW_STOCK_REASON,
    });
  }
  if (layout === "updating") {
    // The board draws the pending line at 60 % opacity, which takes its muted text below WCAG's
    // contrast (axe: color-contrast); the shop keeps it opaque, its total and the cart's reading
    // "Updating…" (D-111). That line is compared as a box; its parts are on the other boards.
    board.push("li:nth-child(2)");
    page.push("li:nth-child(2)");
    pairs.push({
      board: "status",
      page: 'status "Updating"',
      reason: "the spinner named for assistive technology",
    });
  }
  return {
    mask: {
      board,
      page,
      reason:
        "DS-4's placeholders; Magento's option order; " +
        (lowStock ? LOW_STOCK_REASON : "the data") +
        (phone ? "; the 16 px quantity field on phones" : ""),
    },
    pairs,
    extra: [{ page: "listitem *", reason: "the lines, matched by what they hold" }],
    waived: [
      ...BOARD_LINE_ITEMS[layout]!.map((name) => ({
        element: `listitem "${name}"`,
        reason: "a line's name is its content (data, option order); its parts are compared",
        decision: "P5-1 (#53): the cart's lines are the fixtures' board carts",
      })),
      ...(layout === "updating"
        ? [
            {
              element: "slot #4",
              property: "opacity",
              reason:
                "the pending line stays opaque: at the board's 60 % its muted text fails WCAG contrast",
              decision: "D-111 (P5-1, #53); kept, #82 (2026-12-21)",
            },
          ]
        : []),
    ],
  };
}

function drawerRegions(state: "filled" | "updating" | "empty", phone: boolean): Region[] {
  const scroll = `${BOARD_CART_DRAWER} > div:nth-child(2)`;
  const regions: Region[] = [
    {
      name: "drawer-header",
      board: `${BOARD_CART_DRAWER} > div:first-child`,
      page: `${PAGE_CART_DRAWER} > div:first-child`,
      owner: P5_1,
      status: "enforced",
    },
  ];
  if (state === "empty") {
    regions.push({
      name: "drawer-empty",
      board: scroll,
      page: '[data-slot="cart-drawer-empty"]',
      owner: P5_1,
      status: "enforced",
      crop: {
        height: 136,
        reason:
          "the category links are the menu's top categories (all of them), where the board draws four",
      },
    });
    return regions;
  }
  regions.push(
    {
      name: "drawer-lines",
      board: `${scroll} > ul`,
      page: `${PAGE_CART_DRAWER} ul[data-slot="cart-lines"]`,
      owner: P5_1,
      status: "enforced",
      ...cartLineChecks(state === "updating" ? "updating" : "drawer", state === "updating", phone),
    },
    {
      name: "drawer-coupon",
      board: `${scroll} > details`,
      page: `${PAGE_CART_DRAWER} details[data-slot="coupon"]`,
      owner: P5_1,
      status: "enforced",
    },
    {
      name: "drawer-foot",
      board: `${BOARD_CART_DRAWER} > div:nth-child(3)`,
      page: `${PAGE_CART_DRAWER} > div:last-child`,
      owner: P5_1,
      status: "enforced",
      ...(state === "filled" && { pairs: [CHECKOUT_LINK] }),
    },
  );
  return regions;
}

/** Checkout goes to the checkout page: a link, where the boards draw a button (disabled while updating). */
const CHECKOUT_LINK: Pair = {
  board: 'button "Checkout"',
  page: 'link "Checkout"',
  reason: "Checkout navigates to /checkout, so it is a link; a disabled one is a button",
};

/** "Cart drawer · desktop": the Linen Wrap Dress added over its product page. */
const CART_DRAWER: Partial<Board> = {
  status: "active",
  antialias: "grayscale",
  route: PRODUCT_ROUTE,
  origin: "fixtures",
  cart: "e2e-board-drawer",
  setup: ["add-to-cart"],
  regions: drawerRegions("filled", false),
};

/** "Cart drawer · mobile". */
const CART_DRAWER_MOBILE: Partial<Board> = {
  ...CART_DRAWER,
  regions: drawerRegions("filled", true),
};

/**
 * "Cart drawer · add refused, inline" (#546, version A): the Linen Wrap Dress's add refused by
 * Magento, its line kept where it was being added with Magento's message and Dismiss. The board
 * draws it over a cart the page had not read (only View cart below); here the page has read the
 * board cart, so its lines follow, as the board's note says: only the refused line is compared.
 */
const CART_DRAWER_REFUSED: Partial<Board> = {
  status: "active",
  antialias: "grayscale",
  route: PRODUCT_ROUTE,
  origin: "fixtures",
  cart: "e2e-board-drawer",
  setup: ["add-to-cart-refused"],
  regions: [
    {
      name: "drawer-refused",
      board: `${BOARD_CART_DRAWER} > div:nth-child(2) > ul > li:first-child`,
      page: `${PAGE_CART_DRAWER} [data-slot="cart-line-refused"]`,
      owner: TOASTS,
      status: "enforced",
      mask: {
        board: [".wf-img", ".wf-muted"],
        page: ['[data-slot="cart-line-image"]', '[data-slot="cart-line-options"]'],
        reason:
          "the image is DS-4's placeholder on the board; the options are in Magento's order (Size before Colour)",
      },
      pairs: [
        {
          board:
            'listitem "Linen Wrap Dress Colour: Olive · Size: S Not added. The requested qty is not available Dismiss"',
          page: 'listitem "Linen Wrap Dress Size: S · Colour: Olive Not added. The requested qty is not available Dismiss"',
          reason:
            "Magento's option order (Size before Colour), as the drawer's other lines have it",
        },
      ],
    },
  ],
};

/** The toast bench (#546): the shop frame's region, with buttons that raise the boards' toasts. */
const TOAST_BENCH = "/default/e2e/toasts.test";

/**
 * A board that draws the page's toast over the footer's bottom right (#546): the footer is compared
 * above it, and the toast in its own region. The page's toast is fixed to the window and the
 * board's to the board, so where it falls on the footer can differ by a pixel.
 */
function footerUnderToast(regions: Region[]): Region[] {
  return regions.map((region) =>
    region.name === "footer"
      ? {
          ...region,
          crop: {
            height: 280,
            reason:
              "the page's toast covers the footer below 280 px (its own `toasts` region compares it); fixed to the window, it can fall a pixel apart from the board's",
          },
        }
      : region,
  );
}

/** `footerUnderToast` on a board's regions. */
function toastOverFooter(board: Partial<Board>): Partial<Board> {
  return { ...board, regions: footerUnderToast(board.regions ?? []) };
}

/** The page's toast region with these toasts (#546), on a board that draws it beside the page. */
function toastRegion(titles: readonly string[]): Region {
  return {
    name: "toasts",
    board: ".nl-toast-region",
    page: '[data-slot="toast-region"]',
    owner: TOASTS,
    status: "enforced",
    mask: {
      board: [".nl-btn--size-icon-sm"],
      page: ['[data-slot="toast-close"]'],
      reason:
        "Close: the design system's icon-sm Button draws an empty label after its icon, whose 8 px gap puts the board's X 4 px left of centre; the shop's is centred, kept so (#82, 2026-12-21; the button's box is still compared)",
    },
    pairs: toastPairs(titles),
  };
}

/** A toast is Base UI's non-modal dialog, named by its title, where the boards draw a status. */
function toastPairs(titles: readonly string[]): Pair[] {
  return titles.map((title, index) => ({
    board: index === 0 ? "status" : `status #${index + 1}`,
    page: `dialog ${JSON.stringify(title)}`,
    reason:
      "Base UI's toast is a non-modal dialog named by its title; it is announced through the region's own polite live copy (spec 07, Toast)",
  }));
}

/**
 * "Toasts · three at once" (#546): a failure and two successes in the page's region, the newest
 * nearest the edge. Raised on the toast bench, so only the region is compared.
 */
const TOASTS_BOARD: Partial<Board> = {
  status: "active",
  antialias: "grayscale",
  route: TOAST_BENCH,
  origin: "fixtures",
  setup: ["raise-board-toasts"],
  // Each toast on its own: the gaps between them show what lies under the region, the board's
  // product page and the bench's empty page. In the board's DOM order: the newest first, drawn
  // nearest the edge (column-reverse).
  regions: [
    "Your details were saved.",
    "Your password was changed.",
    "Your wishlist could not be changed just now. Try again.",
  ].map((title, index): Region => ({
    ...toastRegion([title]),
    name: `toast-${index + 1}`,
    board: `.nl-toast-region > :nth-child(${index + 1}) > .nl-toast`,
    page: `[data-slot="toast-region"] > :nth-child(${index + 1} of [data-slot="toast"])`,
  })),
};

/**
 * "Product · mobile · wishlist refused" (#546, #583): Magento's refusal of the heart as an error
 * toast. The refusal itself is `wishlist.spec.ts`'s; the toast is raised on the bench, so only the
 * region is compared.
 */
const WISHLIST_REFUSED_BOARD: Partial<Board> = {
  ...TOASTS_BOARD,
  setup: ["raise-wishlist-refused"],
  regions: [toastRegion(["Your wishlist could not be changed just now. Try again."])],
};

/**
 * "Cart page · reorder partly added, toast" (#579): `/cart?reorder=partial` on the board cart raises
 * the reorder's error toast in the page's region. The cart under it is the Cart page boards' to
 * compare (CartPage-filled); this board compares the toast.
 */
const CART_PAGE_REORDER: Partial<Board> = {
  status: "active",
  antialias: "grayscale",
  route: `${CART_ROUTE}?reorder=partial`,
  origin: "fixtures",
  cart: "e2e-board-cart",
  setup: ["wait-cart-toast"],
  regions: [
    { ...toastRegion(["Some items could not be added to your cart."]), owner: CART_TOASTS },
  ],
};

/**
 * "Cart page · an item was removed, toast" (#562): the board cart's page after the browser's memory
 * of its lines is given one Magento no longer has, as when its product was disabled; the page's
 * error toast. The cart under it is the Cart page boards' to compare; this board compares the toast.
 */
const CART_PAGE_REMOVED: Partial<Board> = {
  ...CART_PAGE_REORDER,
  route: CART_ROUTE,
  setup: ["remember-gone-line"],
  regions: [
    {
      ...toastRegion(["An item in your cart is no longer available."]),
      owner: CART_TOASTS,
    },
  ],
};

/** "Cart drawer · mobile · updating, line error": the skirt raised to 3 while it is on its way. */
const CART_DRAWER_UPDATING: Partial<Board> = {
  ...CART_DRAWER,
  cart: "e2e-board-updating",
  setup: ["add-to-cart", "raise-second-line-held"],
  regions: drawerRegions("updating", true),
};

/** "Cart drawer · mobile · empty": the only line removed from a new cart. */
const CART_DRAWER_EMPTY: Partial<Board> = {
  status: "active",
  antialias: "grayscale",
  route: "/e2e-simple",
  origin: "fixtures",
  setup: ["add-to-cart", "remove-only-line"],
  regions: drawerRegions("empty", true),
};

const BOARD_CART_MAIN = "main";
const PAGE_CART_MAIN = 'main[data-template="cart"]';
const BOARD_CART_LINES = `${BOARD_CART_MAIN} > div > div:first-child`;
const BOARD_SUMMARY = `${BOARD_CART_MAIN} > div > aside`;
const PAGE_SUMMARY = '[data-slot="cart-summary"]';

/**
 * The summary's parts. Not compared: the applied code's "10 % off applied" note and "Your order
 * ships free.": Magento's cart answers neither (the rule's percent, a free-shipping rule before an
 * address), and the storefront does not compute them (spec 00 rule 5; D-111).
 */
function summaryRegions(coupon: "applied" | "error"): Region[] {
  return [
    {
      name: "summary-heading",
      board: `${BOARD_SUMMARY} > h2`,
      page: `${PAGE_SUMMARY} > h2`,
      owner: P5_1,
      status: "enforced",
    },
    {
      name: "coupon-field",
      board: `${BOARD_SUMMARY} > div:first-of-type > div:first-of-type`,
      page: `${PAGE_SUMMARY} [data-slot="coupon-form"] [data-slot="coupon-row"]`,
      owner: P5_1,
      status: "enforced",
      ...(coupon === "error" && {
        // The phone board: the field is 16 px (owner, 2026-11-23: iOS focus zoom), its padding
        // 4 px with the error's 2 px edge so the box stays 36 px.
        mask: {
          board: ["input"],
          page: ["input"],
          reason:
            "the board's code is a placeholder ([EXPIRED CODE]); the test enters SUMMER15; 16 px on phones",
        },
        waived: ["fontSize", "lineHeight", "paddingTop", "paddingBottom"].map((property) => ({
          element: "slot",
          property,
          reason: "16 px with a 24 px line on phones, its padding 4 px so the box stays 36 px",
          decision:
            "Owner: form fields are 16 px on phones, where iOS zooms in on focus below 16 px",
          approved: "2026-11-23",
        })),
      }),
    },
    // Not compared: the coupon's error message under the field. It is Magento's own text, which
    // wraps to two lines where the board's placeholder takes one; the field's error edge is
    // compared above, and the message's place and style by the fixture-origin cart test.
    {
      name: "totals",
      board: `${BOARD_SUMMARY} > dl`,
      page: `${PAGE_SUMMARY} [data-slot="cart-totals"]`,
      owner: P5_1,
      status: "enforced",
    },
  ];
}

function cartPageRegions(state: "filled" | "coupon-error"): Region[] {
  const phone = state === "coupon-error";
  return [
    ...shellRegions({ cartCount: 4 }),
    {
      name: "heading",
      board: `${BOARD_CART_MAIN} > h1`,
      page: `${PAGE_CART_MAIN} > h1`,
      owner: P5_1,
      status: "enforced",
    },
    {
      name: "attention",
      board: `${BOARD_CART_LINES} > div[role="alert"]`,
      page: '[data-slot="cart-attention"]',
      owner: P5_1,
      status: "enforced",
    },
    {
      name: "lines",
      board: `${BOARD_CART_LINES} > ul`,
      page: '[data-slot="cart-page"] ul[data-slot="cart-lines"]',
      owner: P5_1,
      status: "enforced",
      ...cartLineChecks("page", true, phone),
      ...(phone && {
        waived: [
          ...cartLineChecks("page", true, phone).waived!,
          {
            element: "list",
            property: "height",
            reason: "the board's placeholder message takes two lines on phones, Magento's one",
            decision: "P5-1 (#53): Magento's message",
          },
        ],
        crop: {
          height: 395,
          reason:
            "on phones the board's placeholder message takes two lines where Magento's takes one: compared down to the message",
        },
      }),
    },
    ...summaryRegions(state === "filled" ? "applied" : "error"),
    ...shellRegions({ header: false, footer: true }),
  ];
}

/** "Cart page · desktop · a line needs attention": the board cart with WELCOME10. */
const CART_PAGE_FILLED: Partial<Board> = {
  status: "active",
  route: CART_ROUTE,
  origin: "fixtures",
  cart: "e2e-board-cart",
  regions: cartPageRegions("filled"),
};

/** "Cart page · mobile · coupon error": the same lines, the demo's expired code refused. */
const CART_PAGE_COUPON_MOBILE: Partial<Board> = {
  status: "active",
  route: CART_ROUTE,
  origin: "fixtures",
  cart: "e2e-board-cart-nocoupon",
  setup: ["apply-expired-coupon"],
  regions: cartPageRegions("coupon-error"),
};

/** "Cart page · … · empty": no cart cookie. */
const CART_PAGE_EMPTY: Partial<Board> = {
  status: "active",
  route: CART_ROUTE,
  origin: "fixtures",
  regions: [
    ...shellRegions(),
    {
      name: "heading",
      board: `${BOARD_CART_MAIN} > h1`,
      page: `${PAGE_CART_MAIN} > h1`,
      owner: P5_1,
      status: "enforced",
    },
    {
      name: "empty",
      board: `${BOARD_CART_MAIN} > div:nth-child(2)`,
      page: '[data-slot="cart-empty"] > div:first-child',
      owner: P5_1,
      status: "enforced",
      crop: {
        height: 146,
        reason:
          "the category links are the menu's top categories (all of them), where the board draws four",
      },
    },
    // The rail's cards are the shop's ProductCard (with a configurable product's swatches, which the
    // board's cards here leave out), enforced by the Category and Product boards.
    {
      name: "new-in-heading",
      board: `${BOARD_CART_MAIN} > section > h2`,
      page: '[data-slot="cart-empty"] section > h2',
      owner: P5_1,
      status: "enforced",
    },
    ...shellRegions({ header: false, footer: true }),
  ],
};

// ---- Checkout: the shell and the contact step (P6-13, #66) ------------------------------------

// The board cart with WELCOME10 (`e2e-board-cart`): the boards draw its lines and totals. Step 1's
// address fields, billing checkbox and saved addresses are P6-5's: the whole step is a region it
// owns, expected to fail until it builds them, while the parts P6-13 builds (the step's head, the
// sign-in offer, the e-mail field and Continue) are regions of their own, each compared from its own
// origin, as are the delivery and payment steps' heads below it.
const BOARD_CHECKOUT_STEP = "main ol > li:first-child";
const BOARD_CHECKOUT_BODY = `${BOARD_CHECKOUT_STEP} > div:nth-child(2)`;
const PAGE_CHECKOUT_MAIN = 'main[data-template="checkout"]';
const PAGE_CHECKOUT_STEP = '[data-slot="checkout-step"][data-step="contact"]';
const CHECKOUT_LOW_STOCK =
  "the fixtures' low-stock line stands for the board's socks (#53): its name and options are data";

/** The order summary's lines: the board cart's, the third the fixtures' low-stock product. */
const CHECKOUT_LINES: Pick<Region, "mask" | "waived" | "extra"> = {
  mask: {
    board: [".wf-img", "li > div:nth-child(2)"],
    page: ['[data-slot="checkout-line-image"]', '[data-slot="checkout-line-details"]'],
    reason: `DS-4's placeholders; ${CHECKOUT_LOW_STOCK}`,
  },
  extra: [{ page: "listitem *", reason: "the lines, matched by what they hold" }],
  waived: [
    "Linen Wrap Dress Olive · S Qty 1 $129.00",
    "Wool Mini Skirt Charcoal · M Qty 1 $79.00",
    "Merino Hiking Socks One size Qty 2 $36.00",
  ].map((name) => ({
    element: `listitem "${name}"`,
    reason: "a line's name is its content (data, option order); its parts are compared",
    decision: "P6-13 (#66): the summary's lines are the fixtures' board cart",
  })),
};

/** The e-mail field: the board's sample address; a guest's quote has none until the step sets it. */
function checkoutEmail(phone: boolean): Pick<Region, "mask" | "waived" | "pairs"> {
  return {
    mask: {
      board: ["input"],
      page: ["input"],
      reason:
        "the board's sample address; the board cart's quote has none" +
        (phone ? "; Owner, 2026-11-23: form fields are 16 px on phones (iOS focus zoom)" : ""),
    },
    pairs: namedFields(["Email"]),
    ...(phone && {
      // The masked field is a slot on both sides.
      waived: ["fontSize", "lineHeight", "paddingTop", "paddingBottom"].map((property) => ({
        element: "slot",
        property,
        reason: "16 px with a 24 px line on phones, its padding 5 px so the box stays 36 px",
        decision: "Owner: form fields are 16 px on phones, where iOS zooms in on focus below 16 px",
        approved: "2026-11-23",
      })),
    }),
  };
}

function checkoutRegions(phone: boolean): Region[] {
  const own = (name: string, board: string, page: string): Region => ({
    name,
    board,
    page,
    owner: P6_13,
    status: "enforced",
  });
  return [
    own("header", BOARD_HEADER, PAGE_HEADER),
    own("heading", "main > h1", `${PAGE_CHECKOUT_MAIN} > h1`),
    ...(phone ? [own("summary-bar", "main > details", '[data-slot="checkout-summary-bar"]')] : []),
    own(
      "contact-head",
      `${BOARD_CHECKOUT_STEP} > div:first-child`,
      `${PAGE_CHECKOUT_STEP} > div:first-child`,
    ),
    own(
      "sign-in-offer",
      `${BOARD_CHECKOUT_BODY} > div:first-child`,
      '[data-slot="checkout-sign-in-offer"]',
    ),
    {
      ...own(
        "email",
        `${BOARD_CHECKOUT_BODY} > .cols-2 > div:first-child .nl-field`,
        '[data-slot="checkout-email"]',
      ),
      ...checkoutEmail(phone),
    },
    own(
      "continue",
      `${BOARD_CHECKOUT_BODY} > div:last-child`,
      '[data-slot="checkout-contact"] > div:last-child',
    ),
    {
      name: "address",
      board: BOARD_CHECKOUT_STEP,
      page: PAGE_CHECKOUT_STEP,
      owner: P6_5,
      status: "enforced",
      ...checkoutAddress(phone),
      // On a phone the last glyphs of the ZIP code's error differ by a sub-pixel phase (449 px in
      // one 9 px band; the layout check finds every style equal).
      ...(phone && {
        alignSubpixel: {
          reason: "the step's text below its 16 px fields lands on another sub-pixel phase",
        },
      }),
    },
    own(
      "delivery",
      "main ol > li:nth-child(2)",
      '[data-slot="checkout-step"][data-step="delivery"]',
    ),
    own("payment", "main ol > li:nth-child(3)", '[data-slot="checkout-step"][data-step="payment"]'),
    ...(phone
      ? []
      : [
          own("summary-heading", "main aside > h2", '[data-slot="checkout-summary"] > h2'),
          {
            ...own(
              "summary-lines",
              "main aside > ul",
              '[data-slot="checkout-summary"] [data-slot="checkout-lines"]',
            ),
            ...CHECKOUT_LINES,
          },
          own(
            "summary-totals",
            "main aside > dl",
            '[data-slot="checkout-summary"] [data-slot="checkout-totals"]',
          ),
        ]),
  ];
}

/**
 * Step 1 as the boards draw it (P6-5, #67): the board's address filled in, the ZIP code left out and
 * refused by the browser's check of the country's rule (`fill-checkout-address`). The board's
 * fields have no accessible name; the refused field's edge is the design system's invalid state,
 * which the canvas does not apply to a nested input; on phones the fields are 16 px.
 */
function checkoutAddress(phone: boolean): Pick<Region, "mask" | "waived" | "pairs"> {
  const fields = ["Email", "First name", "Last name", "Street address"];
  // A masked field is a slot, not a textbox: on a desktop only the ZIP code is masked, so the
  // board's textboxes are the others; on a phone every field is masked.
  const named = [
    ...namedFields([...fields, "Apartment, suite, etc. (optional)", "City", "Phone"]),
    { board: "combobox", page: 'combobox "Country"', reason: "named by its label" },
    { board: "combobox #2", page: 'combobox "State"', reason: "named by its label" },
    {
      board: 'paragraph "Enter a ZIP code. It is required for the United States."',
      page: "alert",
      reason:
        "the field's error is announced (FieldError, D-121), where the board draws a paragraph",
    },
  ];
  // On phones every field is masked (16 px), the ZIP code the ninth; on a desktop only the ZIP code.
  const waived = phone
    ? [...(phoneFields(10).waived ?? []), ...refusedEdge(["slot #9"])]
    : refusedEdge(["slot"]);
  return {
    pairs: named,
    mask: phone
      ? {
          board: ['input[type="email"]', "input:not([type])", 'input[type="tel"]', "select"],
          page: ['[data-slot="input"]', '[data-slot="native-select"]'],
          reason:
            "Owner, 2026-11-23: form fields are 16 px on phones (iOS focus zoom); the refused ZIP code's edge is the design system's invalid state, which the canvas does not apply to a nested input",
        }
      : {
          // The board's ninth field is the ZIP code (its grid's order: e-mail, names, country,
          // street, line 2, city, state, ZIP code, phone).
          board: ["div.cols-2 > :nth-child(9) input"],
          page: ['input[aria-invalid="true"]'],
          reason:
            "the refused ZIP code's edge is the design system's invalid state, which the canvas does not apply to a nested input",
        },
    waived,
  };
}

/** "Checkout · desktop · 1 contact and address": a guest on the board cart. */
const CHECKOUT_DESKTOP: Partial<Board> = {
  status: "active",
  route: "/checkout",
  origin: "fixtures",
  cart: "e2e-board-cart",
  setup: ["fill-checkout-address"],
  regions: checkoutRegions(false),
};

/** "Checkout · mobile · 1 contact and address": the same, the summary a closed bar. */
const CHECKOUT_MOBILE: Partial<Board> = {
  status: "active",
  route: "/checkout",
  origin: "fixtures",
  cart: "e2e-board-cart",
  setup: ["fill-checkout-address"],
  regions: checkoutRegions(true),
};

// ---- Checkout · 2 delivery (P6-6, #68) --------------------------------------------------------

// The board cart's quote after step 1 (the setup `open-checkout-delivery`, on a cart of the board's
// own): Anna Berg's address, Magento's methods for it (the demo's free shipping and flat rate), the
// delivery step open, and free shipping chosen. The fixture origin answers with injections built
// from the board cart's recording: a replay answers every read of a cart the same.
// The board draws "No delivery to this address." below the methods as the state Magento's empty
// answer gets (spec 06 section 8, case 6); a page shows one or the other, so that box is in no
// region here and the browser tests check it.

const BOARD_DELIVERY_STEP = "main ol > li:nth-child(2)";
const BOARD_DELIVERY_BODY = `${BOARD_DELIVERY_STEP} > div:nth-child(2)`;
const PAGE_DELIVERY_STEP = '[data-slot="checkout-step"][data-step="delivery"]';

/**
 * The second method, flat rate, masked whole: the board writes its method name and price as
 * placeholders ("[Delivery time from the shop]", "[$0.00]"), whose widths move the card's parts.
 */
const DELIVERY_METHODS: Pick<Region, "mask"> = {
  mask: {
    board: ["label:nth-of-type(2)"],
    page: ['[data-slot="checkout-method"]:nth-of-type(2)'],
    reason:
      "the board's flat rate writes its method name and price as placeholders ([Delivery time from the shop], [$0.00]); the demo's are Magento's (Fixed, $20.00 for the board cart): the card's box is compared, not its parts",
  },
};

function deliveryRegions(phone: boolean): Region[] {
  const own = (name: string, board: string, page: string): Region => ({
    name,
    board,
    page,
    owner: P6_6,
    status: "enforced",
  });
  const change: Pair = {
    board: 'link "Change"',
    page: 'button "Change"',
    reason: "it opens the step again in place: a button drawn as the board's link",
  };
  return [
    own("header", BOARD_HEADER, PAGE_HEADER),
    own("heading", "main > h1", `${PAGE_CHECKOUT_MAIN} > h1`),
    ...(phone ? [own("summary-bar", "main > details", '[data-slot="checkout-summary-bar"]')] : []),
    {
      ...own(
        "contact-head",
        `${BOARD_CHECKOUT_STEP} > div:first-child`,
        `${PAGE_CHECKOUT_STEP} > div:first-child`,
      ),
      pairs: [change],
    },
    own(
      "contact-done",
      `${BOARD_CHECKOUT_STEP} > div:nth-child(2)`,
      '[data-slot="checkout-contact-done"]',
    ),
    own(
      "delivery-head",
      `${BOARD_DELIVERY_STEP} > div:first-child`,
      `${PAGE_DELIVERY_STEP} > div:first-child`,
    ),
    {
      ...own(
        "delivery-methods",
        `${BOARD_DELIVERY_BODY} > fieldset`,
        '[data-slot="checkout-methods"]',
      ),
      ...DELIVERY_METHODS,
    },
    own(
      "delivery-continue",
      `${BOARD_DELIVERY_BODY} > div:last-child`,
      '[data-slot="checkout-delivery-body"] > div:last-child',
    ),
    own("payment", "main ol > li:nth-child(3)", '[data-slot="checkout-step"][data-step="payment"]'),
    ...(phone
      ? []
      : [
          own("summary-heading", "main aside > h2", '[data-slot="checkout-summary"] > h2'),
          {
            ...own(
              "summary-lines",
              "main aside > ul",
              '[data-slot="checkout-summary"] [data-slot="checkout-lines"]',
            ),
            ...CHECKOUT_LINES,
          },
          own(
            "summary-totals",
            "main aside > dl",
            '[data-slot="checkout-summary"] [data-slot="checkout-totals"]',
          ),
        ]),
  ];
}

/** "Checkout · desktop · 2 delivery": step 1 done, the delivery step open on free shipping. */
const CHECKOUT_DELIVERY_DESKTOP: Partial<Board> = {
  status: "active",
  route: "/checkout",
  origin: "fixtures",
  cart: "e2e-board-cart",
  setup: ["open-checkout-delivery"],
  regions: deliveryRegions(false),
};

/** "Checkout · mobile · 2 delivery": the same, the summary a closed bar. */
const CHECKOUT_DELIVERY_MOBILE: Partial<Board> = {
  ...CHECKOUT_DELIVERY_DESKTOP,
  regions: deliveryRegions(true),
};

// ---- Checkout · 3 payment and review (P6-7, part 1, #69) -------------------------------------

// The board cart's quote with steps 1 and 2 done (the setup `open-checkout-payment`, on a cart of
// the board's own): Anna Berg's address, free shipping chosen, and Magento's offline methods for it.
// The board draws a payment provider's card first, chosen, with its form; the provider is part 2 of
// #69, so the methods' list is in no region here (the browser tests check the offline methods), and
// neither is the line under the button, whose second sentence is the card's ("With a card, …").

const BOARD_DONE_DELIVERY = "main ol > li:nth-child(2)";
const BOARD_PAYMENT_STEP = "main ol > li:nth-child(3)";
const BOARD_PAYMENT_BODY = `${BOARD_PAYMENT_STEP} > div:nth-child(2)`;
const PAGE_PAYMENT_STEP = '[data-slot="checkout-step"][data-step="payment"]';

function paymentRegions(phone: boolean): Region[] {
  const own = (name: string, board: string, page: string): Region => ({
    name,
    board,
    page,
    owner: P6_7,
    status: "enforced",
  });
  const change: Pair = {
    board: 'link "Change"',
    page: 'button "Change"',
    reason: "it opens the step again in place: a button drawn as the board's link",
  };
  return [
    own("header", BOARD_HEADER, PAGE_HEADER),
    own("heading", "main > h1", `${PAGE_CHECKOUT_MAIN} > h1`),
    ...(phone ? [own("summary-bar", "main > details", '[data-slot="checkout-summary-bar"]')] : []),
    {
      ...own(
        "contact-head",
        `${BOARD_CHECKOUT_STEP} > div:first-child`,
        `${PAGE_CHECKOUT_STEP} > div:first-child`,
      ),
      pairs: [change],
    },
    own(
      "contact-done",
      `${BOARD_CHECKOUT_STEP} > div:nth-child(2)`,
      '[data-slot="checkout-contact-done"]',
    ),
    {
      ...own(
        "delivery-head",
        `${BOARD_DONE_DELIVERY} > div:first-child`,
        `${PAGE_DELIVERY_STEP} > div:first-child`,
      ),
      pairs: [change],
    },
    own(
      "delivery-done",
      `${BOARD_DONE_DELIVERY} > div:nth-child(2)`,
      '[data-slot="checkout-delivery-done"]',
    ),
    own(
      "payment-head",
      `${BOARD_PAYMENT_STEP} > div:first-child`,
      `${PAGE_PAYMENT_STEP} > div:first-child`,
    ),
    {
      ...own(
        "agreements",
        `${BOARD_PAYMENT_BODY} > div:nth-child(3)`,
        '[data-slot="checkout-agreements"]',
      ),
      mask: {
        board: [".nl-check-text"],
        page: ["label > span:last-child"],
        reason:
          "the board writes the agreement's name as a placeholder ([Terms and conditions]); the demo's words are Magento's checkbox text, I agree to the Terms and conditions.",
      },
      pairs: [
        {
          board: 'checkbox "I agree to the [Terms and conditions]."',
          page: 'checkbox "I agree to the Terms and conditions ."',
          reason:
            "named by Magento's checkbox text, which the board writes as a placeholder; the harness reads the link's end as a space",
        },
        {
          board: 'label "I agree to the [Terms and conditions]."',
          page: 'label "I agree to the Terms and conditions ."',
          reason: "Magento's checkbox text, which the board writes as a placeholder",
        },
      ],
      extra: [
        {
          page: 'link "Terms and conditions"',
          reason:
            "the agreement's name links to the shop's terms page (the owner, 2026-12-20, #69 point 2), where the board writes it in brackets",
        },
      ],
    },
    own(
      "place-order",
      `${BOARD_PAYMENT_BODY} > .sc-host-x > button`,
      '[data-slot="checkout-place-order"]',
    ),
    ...(phone
      ? []
      : [
          own("summary-heading", "main aside > h2", '[data-slot="checkout-summary"] > h2'),
          {
            ...own(
              "summary-lines",
              "main aside > ul",
              '[data-slot="checkout-summary"] [data-slot="checkout-lines"]',
            ),
            ...CHECKOUT_LINES,
          },
          own(
            "summary-totals",
            "main aside > dl",
            '[data-slot="checkout-summary"] [data-slot="checkout-totals"]',
          ),
        ]),
  ];
}

/** "Checkout · desktop · 3 payment and review": steps 1 and 2 done, the payment step open. */
const CHECKOUT_PAYMENT_DESKTOP: Partial<Board> = {
  status: "active",
  route: "/checkout",
  origin: "fixtures",
  cart: "e2e-board-cart",
  setup: ["open-checkout-payment"],
  regions: paymentRegions(false),
};

/** "Checkout · mobile · 3 payment and review": the same, the summary a closed bar. */
const CHECKOUT_PAYMENT_MOBILE: Partial<Board> = {
  ...CHECKOUT_PAYMENT_DESKTOP,
  regions: paymentRegions(true),
};

// ---- Checkout · placing the order: states (P6-7, part 1, #69) ----------------------------------

// The board is a collage of the Place order area by state; the test page
// (tests/e2e/pages/checkout-placement-states.test) frames the real note and button the same way. Its
// fourth panel, "failed, payment released", needs a payment provider's payment state (part 2 of
// #69): it is on no region and not on the page. The note is announced (a status while placing and
// confirming, an alert when the order is refused), where the board draws plain text.
const BOARD_PLACEMENT_PANEL = (index: number) => `section:nth-of-type(${index})`;

function placementPanel(name: string, index: number, role: "status" | "alert"): Region {
  return {
    name,
    board: BOARD_PLACEMENT_PANEL(index),
    page: `[data-slot="states-placement-${name}"]`,
    owner: P6_7,
    status: "enforced",
    extra: [
      {
        page: role,
        reason:
          role === "status"
            ? "the placement's state is announced as it changes (spec 06 section 5.2)"
            : "a refused placement is announced at once",
      },
    ],
  };
}

const CHECKOUT_PLACEMENT_STATES: Partial<Board> = {
  status: "active",
  route: "/default/e2e/checkout-placement-states.test",
  origin: "fixtures",
  regions: [
    {
      name: "heading",
      board: "h1",
      page: 'main[data-template="checkout-placement-states"] > h1',
      owner: P6_7,
      status: "enforced",
    },
    {
      ...placementPanel("placing", 1, "status"),
      // The owner, 2026-12-20 (#69 point 7): the icon turns, as the design system's spinner; the
      // board draws it still. Its box is compared, its frame is not.
      mask: {
        board: ["div > .sc-host-x > svg"],
        page: ['[data-slot="spinner"]'],
        reason:
          "the placing icon turns, as the design system's spinner (the owner, #69 point 7), where the board draws it still: its frame differs from run to run",
      },
    },
    placementPanel("unknown", 2, "status"),
    placementPanel("failed", 3, "alert"),
    placementPanel("busy", 5, "alert"),
  ],
};

// ---- Order confirmation (P6-9, #71) ---------------------------------------------------------------

// The board's main, in order: the header, the payment panel, the three columns, "Your order", "Save
// your details for next time" (#226's, not built: no region), the actions, and a note on the
// expired cookie (the number-only view, tests/e2e/fixture-origin/guest-order.spec.ts). Its order is
// a guest's (`guest-confirmation`: the cookie, and Magento's answer injected for its token).
const PAGE_CONFIRMATION = 'main[data-template="confirmation"] [data-slot="confirmation"]';
const CONFIRMATION_NUMBER: NonNullable<Region["mask"]> = {
  board: [".figure"],
  page: [".figure"],
  reason:
    "the board's order number is a placeholder ([000000042]); the test's has the same width (tests/e2e/support/guest-order.ts)",
};

function confirmationRegions(): Region[] {
  const own = (name: string, board: string, page: string): Region => ({
    name,
    board,
    page: `${PAGE_CONFIRMATION} ${page}`,
    owner: P6_9,
    status: "enforced",
  });
  return [
    ...shellRegions(),
    {
      ...own("head", "main > header", '[data-slot="confirmation-head"]'),
      // Only the number's own span: the line around it is compared.
      mask: { ...CONFIRMATION_NUMBER, board: ["p > .figure"], page: ["p > .figure"] },
      pairs: [
        {
          board:
            'paragraph "Your order number is [000000042] . We sent a confirmation to anna.berg@example.com."',
          page: 'paragraph "Your order number is 00000000042 . We sent a confirmation to anna.berg@example.com."',
          reason: CONFIRMATION_NUMBER.reason ?? "",
        },
      ],
    },
    {
      ...own("payment", "main > section:nth-of-type(1)", '[data-slot="confirmation-payment"]'),
      mask: {
        board: ["p"],
        page: ["p"],
        reason:
          "the board draws a card payment (\"Paid by card.\") with a note on the other methods, which part 2 of #69 builds; the test's order names its method with the board's words (tests/e2e/support/guest-order.ts), so the paragraph's box is the board's",
      },
    },
    own("details", "main > div.cols-3", '[data-slot="confirmation-details"]'),
    {
      ...own("order", "main > section:nth-of-type(2)", '[data-slot="confirmation-order"]'),
      mask: {
        board: [".wf-img"],
        page: ['[data-slot="order-image"]'],
        reason: "the board draws the lines' images as placeholders; the test's lines have none",
      },
    },
    {
      ...own("actions", "main > div:has(> .sc-host-x)", '[data-slot="confirmation-actions"]'),
      pairs: [
        {
          board: 'button "Continue shopping"',
          page: 'link "Continue shopping"',
          reason: "it goes to the home page: a link drawn as the board's button",
        },
      ],
    },
    ...shellRegions({ header: false, footer: true }),
  ];
}

/** "Order confirmation · desktop" and "· mobile": a guest's order, from its cookie. */
const CONFIRMATION: Partial<Board> = {
  status: "active",
  route: `/checkout/confirmation/00000000042`,
  origin: "fixtures",
  account: "guest-confirmation",
  regions: confirmationRegions(),
};

// ---- Checkout · steps 2 and 3 states (P6-6's panel; P6-7, #69) --------------------------------

// The board is a collage of panels; its first, "delivery options loading", is the delivery step's
// (P6-6). The test page (tests/e2e/pages/checkout-delivery-states.test) frames the real step's
// loading body the same way; the payment panels are P6-7's and are not on it yet.
const CHECKOUT_STATES_PAYMENT: Partial<Board> = {
  status: "active",
  route: "/default/e2e/checkout-delivery-states.test",
  origin: "fixtures",
  regions: [
    {
      name: "heading",
      board: "h1",
      page: 'main[data-template="checkout-delivery-states"] > h1',
      owner: P6_6,
      status: "enforced",
    },
    {
      name: "delivery-loading-status",
      board: "section:nth-of-type(1) > p:nth-of-type(2)",
      page: '[data-slot="states-delivery-loading"] [data-slot="checkout-delivery-loading"] > p',
      owner: P6_6,
      status: "enforced",
    },
    {
      name: "delivery-loading",
      board: "section:nth-of-type(1)",
      page: '[data-slot="states-delivery-loading"]',
      owner: P6_6,
      status: "enforced",
    },
  ],
};

// ---- Checkout · step 1 states (P6-5, #67) -------------------------------------------------------

// The board is a collage of panels, each a framed state of step 1 with a note. The test page
// (tests/e2e/pages/checkout-states.test) frames the real step's form the same way; what a panel
// leaves out of the step (its billing checkbox and Continue, the guest's own fields) is omitted.
// The fourth panel, a cart with only services, is P6-6's (#68): the test page draws the virtual
// checkout's two steps in brief, from the real step marks and titles.
const BOARD_STATES_PANEL = (index: number) => `section:nth-of-type(${index})`;
const STATES_PHONE_FIELDS = "Owner, 2026-11-23: form fields are 16 px on phones (iOS focus zoom)";

const CHECKOUT_STATES_ADDRESS: Partial<Board> = {
  status: "active",
  route: "/default/e2e/checkout-states.test",
  origin: "fixtures",
  setup: ["open-checkout-sign-in-refused"],
  regions: [
    {
      name: "heading",
      board: "h1",
      page: 'main[data-template="checkout-states"] > h1',
      owner: P6_5,
      status: "enforced",
    },
    {
      name: "saved",
      board: BOARD_STATES_PANEL(1),
      page: '[data-slot="states-saved"]',
      owner: P6_5,
      status: "enforced",
      omit: {
        page: ['[data-slot="checkout-contact"] > :not([data-slot="checkout-saved-addresses"])'],
        reason:
          "the panel draws the saved addresses alone, not the step's billing checkbox and Continue",
        decision: "the Checkout boards draw them below the step's addresses",
      },
      pairs: [
        {
          board: 'heading[2] "Ship to"',
          page: 'heading[3] "Ship to"',
          reason: "it heads a part of the step, whose own heading is the h2",
        },
        {
          board: 'link "Use a new address"',
          page: 'button "Use a new address"',
          reason: "it opens the form in the step: a button drawn as the board's outline button",
        },
      ],
      extra: [
        { page: 'radiogroup "Ship to"', reason: "the saved addresses are one group of choices" },
      ],
    },
    {
      name: "billing",
      board: BOARD_STATES_PANEL(2),
      page: '[data-slot="states-billing"]',
      owner: P6_5,
      status: "enforced",
      omit: {
        page: [
          '[data-slot="checkout-contact"] > [data-slot="checkout-address"]',
          '[data-slot="checkout-contact"] > div:last-child',
          // The billing fields sit in the fieldset's own wrapper (`display: contents`).
          '[data-slot="checkout-billing"] > div > :nth-child(2)',
          '[data-slot="checkout-billing"] > div > :nth-child(n+5)',
        ],
        reason:
          "the panel draws the billing checkbox and the billing address's first fields, not the shipping address or Continue",
        decision: "the Checkout boards draw the shipping address and Continue",
      },
      // "… the rest of the address form": the board's note stands for the fields after the street.
      crop: {
        height: 312,
        reason:
          "the board writes the rest of the billing address as a note (… the rest of the address form)",
      },
      // Masked, the label and the three controls are slots: the label first, then the first name,
      // the country and the street, each 16 px on a phone.
      waived: phoneSlots([2, 3, 4]),
      mask: {
        // The fields' own controls (the board's checkbox is an input too, outside any field),
        // and the first field's label: "First name" stands for the board's "Full name on the bill".
        board: [".nl-field input", ".nl-field select", 'label[for="b-name"]'],
        page: [
          '[data-slot="input"]',
          '[data-slot="native-select"]',
          '[data-slot="checkout-billing"] > div > :first-child label',
        ],
        reason: `the first name and its label stand for the board's full name (the board's note: first and last name are separate fields in the real form); ${STATES_PHONE_FIELDS}`,
      },
    },
    {
      name: "sign-in",
      board: BOARD_STATES_PANEL(3),
      page: '[data-slot="states-sign-in"]',
      owner: P6_5,
      status: "enforced",
      pairs: [
        ...namedFields(["Email", "Password"]),
        {
          board: 'link "Continue as a guest"',
          page: 'button "Continue as a guest"',
          reason: "it closes the card in the step: a button drawn as the board's link",
        },
        {
          board: 'paragraph "The email or password is not correct."',
          page: "alert",
          reason:
            "the field's error is announced (FieldError, D-121), where the board draws a paragraph",
        },
      ],
      ...phoneFields(2),
      waived: [...(phoneFields(2).waived ?? []), ...refusedEdge(["slot #2"])],
    },
    {
      // A cart with only services (P6-6, #68; the owner, #67 point 5): the virtual checkout's two
      // steps, "Contact and billing address" and "Payment and review".
      name: "virtual",
      board: BOARD_STATES_PANEL(4),
      page: '[data-slot="states-virtual"]',
      owner: P6_6,
      status: "enforced",
    },
  ],
};

// ---- A line's options edited in place (#547, D-197) ---------------------------------------------

// The editor opens inside the board cart's first line, the Linen Wrap Dress in Olive, size S: in the
// drawer over the product page (the dress added, as on the drawer boards) and on the cart page.
// Magento lists the dress's sizes before its colours and its colours Black, Sand, Olive, where the
// boards draw the colours first and Sand, Olive, Black: as on the Product boards, each colour is a
// region of its own, and the sizes another. The saving state holds the change unanswered; Magento's
// refusal is the fixture origin's answer to the add (a refusal is never recorded).

type EditState = "open" | "saving" | "unavailable" | "error";

const BOARD_EDITOR_DRAWER = `${BOARD_CART_DRAWER} ul > li:first-child > [role="group"]`;
const BOARD_EDITOR_PAGE = `${BOARD_CART_LINES} > ul > li:first-child [role="group"]`;
const PAGE_EDITOR_DRAWER = `${PAGE_CART_DRAWER} [data-slot="cart-line-editor"]`;
const PAGE_EDITOR_PAGE = `${PAGE_CART_MAIN} [data-slot="cart-line-editor"]`;

/**
 * What each state has chosen: the line's own Olive S ("Only 2 left" in the demo catalogue), Sand S,
 * or Black M, the demo's one sold-out variant, drawn as the shop marks it ("Sold out" beside Black and
 * on M). Sand S, where M would mark Black sold out (Black M).
 */
const EDIT_CHOICE: Record<EditState, { colour: string; size: string; soldOut: boolean }> = {
  open: { colour: "Olive", size: "S", soldOut: false },
  saving: { colour: "Sand", size: "S", soldOut: false },
  unavailable: { colour: "Black", size: "M", soldOut: true },
  error: { colour: "Sand", size: "S", soldOut: false },
};

function editorRegions(state: EditState, compact: boolean): Region[] {
  const board = compact ? BOARD_EDITOR_DRAWER : BOARD_EDITOR_PAGE;
  const page = compact ? PAGE_EDITOR_DRAWER : PAGE_EDITOR_PAGE;
  const { colour, size, soldOut } = EDIT_CHOICE[state];
  const colours = ["Sand", "Olive", "Black"].map((name): Region => {
    const chosenSoldOut = name === colour && soldOut;
    const label = `Colour ${name}${name === colour ? ", chosen" : ""}${chosenSoldOut ? ", sold out" : ""}`;
    const region: Region = {
      name: `edit-colour-${name.toLowerCase()}`,
      board: `${board} fieldset button[aria-label="${label}"]`,
      page: chosenSoldOut
        ? `${page} [data-option="color"] button[aria-pressed="true"][data-state="sold-out"]`
        : `${page} [data-option="color"] button[aria-label="${label}"]`,
      owner: EDIT_LINE,
      status: "enforced",
    };
    if (!chosenSoldOut) return region;
    return {
      ...region,
      pairs: [
        {
          board: `button "${label}"`,
          page: `button "Colour ${name} Sold out"`,
          reason:
            "the name holds the visible note (WCAG 2.5.3, label in name); chosen is aria-pressed",
        },
      ],
    };
  });
  const sizeNote = state === "open" ? " Only 2 left" : soldOut ? " Sold out" : "";
  const regions: Region[] = [
    ...colours,
    {
      name: "edit-sizes",
      board: `${board} fieldset:nth-of-type(2) > div`,
      page: `${page} [data-option="size"] > div`,
      owner: EDIT_LINE,
      status: "enforced",
      pairs: [
        {
          board: `button "Size ${size}, chosen${soldOut ? ", sold out" : ""}"`,
          page: `button "Size ${size}${sizeNote}"`,
          reason:
            "the name holds the visible note (WCAG 2.5.3, label in name); chosen is aria-pressed",
        },
      ],
    },
  ];
  if (state === "unavailable" || state === "error") {
    regions.push({
      name: "edit-message",
      board: `${board} > p[role="alert"]`,
      page: `${page} > p[role="alert"]`,
      owner: EDIT_LINE,
      status: "enforced",
    });
  }
  const spinner: Pair = {
    board: "status",
    page: 'status "Saving…"',
    reason: "the spinner named for assistive technology, as the button reads",
  };
  if (compact) {
    regions.push(
      {
        name: "edit-stock",
        board: `${board} > div:nth-of-type(1)`,
        page: `${page} [data-slot="line-editor-stock"]`,
        owner: EDIT_LINE,
        status: "enforced",
      },
      {
        name: "edit-actions",
        board: `${board} > div:nth-of-type(2)`,
        page: `${page} [data-slot="line-editor-actions"]`,
        owner: EDIT_LINE,
        status: "enforced",
        ...(state === "saving" && { pairs: [spinner] }),
      },
    );
  } else {
    regions.push({
      name: "edit-row",
      board: `${board} > div:nth-of-type(2)`,
      page: `${page} [data-slot="line-editor-row"]`,
      owner: EDIT_LINE,
      status: "enforced",
      ...(state === "saving" && { pairs: [spinner] }),
    });
  }
  return regions;
}

/** The setup that brings a board cart's first line into the state. */
function editSetup(state: EditState): string[] {
  const choose = {
    open: [],
    saving: ["edit-choose-sand", "edit-save-held"],
    unavailable: ["edit-choose-black-m"],
    error: ["edit-choose-sand", "edit-save-refused"],
  }[state];
  return ["edit-first-line", ...choose];
}

/** "Cart drawer · mobile · edit …": the drawer's editor, its header and foot (#547). */
function cartDrawerEdit(state: EditState): Partial<Board> {
  return {
    ...CART_DRAWER,
    setup: ["add-to-cart", ...editSetup(state)],
    regions: [
      drawerRegions("filled", true)[0]!,
      ...editorRegions(state, true),
      {
        name: "drawer-foot",
        board: `${BOARD_CART_DRAWER} > div:nth-child(3)`,
        page: `${PAGE_CART_DRAWER} > div:last-child`,
        owner: EDIT_LINE,
        status: "enforced",
        ...(state !== "saving" && { pairs: [CHECKOUT_LINK] }),
      },
    ],
  };
}

/** "Cart page · desktop · edit …": the page's editor, heading and totals (#547). */
function cartPageEdit(state: EditState): Partial<Board> {
  return {
    ...CART_PAGE_FILLED,
    setup: editSetup(state),
    regions: [
      ...cartPageRegions("filled").filter((region) =>
        ["heading", "attention", "totals"].includes(region.name),
      ),
      ...editorRegions(state, false),
    ],
  };
}

/**
 * An e-mail's board (P6-16, D-214): its header, its content and its footer, compared with the HTML
 * Magento sent (tests/design/support/emails.ts). The board's "Subject:" line stands between the
 * header and the content and is in no region: it is the message's subject, not its text.
 */
const BOARD_EMAIL = '[data-sc-name="Email"] > .wf > div';
const LAYOUT_TABLES = [
  {
    page: "presentation*",
    reason: "the tables that lay an e-mail out, hidden from assistive technology",
  },
];
/** The phone board hyphenates the bank's details; an e-mail never breaks an IBAN with a hyphen. */
const EMAIL_BANK: Partial<Region> = {
  mask: {
    board: ["> div:nth-of-type(1) > span:nth-of-type(2)"],
    page: ["> table:nth-of-type(2) div:nth-of-type(2)"],
    reason: "the shop's bank details, which the board writes as a placeholder and hyphenates",
  },
};
/** The board names the link's lifetime, which Magento's templates cannot read (D-214). */
const EMAIL_RESET: Partial<Region> = {
  mask: {
    board: ["> p:last-of-type"],
    page: ["> p:last-of-type"],
    reason: 'the board writes "[1 day]", the e-mail "after a short time" (D-214)',
  },
};
/**
 * The tracking page is later work (#73): until then the shipment's button opens the order page
 * (D-214), so the board's button and the link under it are not compared: the content is compared
 * down to the tracking number, and the lines and the last sentence as regions of their own.
 */
const EMAIL_SHIPMENT_TOP: Partial<Region> = {
  crop: { height: 219, reason: "the button under it opens the tracking page on the board (#73)" },
};
const EMAIL_SHIPMENT_REST: Region[] = [
  {
    name: "items",
    board: `${BOARD_EMAIL} > div:nth-of-type(2) > div:nth-of-type(2)`,
    page: ".nl-items",
    owner: P6_16,
    status: "enforced",
    extra: LAYOUT_TABLES,
  },
  {
    name: "outro",
    board: `${BOARD_EMAIL} > div:nth-of-type(2) > p:last-of-type`,
    page: ".nl-content > p:last-of-type",
    owner: P6_16,
    status: "enforced",
  },
];
function emailBoard(
  email: string,
  content: Partial<Region> = {},
  more: Region[] = [],
): Partial<Board> {
  return {
    status: "active",
    route: `/e2e-email/${email}`,
    email,
    regions: [
      {
        name: "header",
        board: `${BOARD_EMAIL} > div:nth-of-type(1)`,
        page: ".nl-header",
        owner: P6_16,
        status: "enforced",
        extra: [{ page: 'link "North Loom"', reason: "the shop's name links to its home page" }],
      },
      {
        name: "content",
        board: `${BOARD_EMAIL} > div:nth-of-type(2)`,
        page: ".nl-content",
        owner: P6_16,
        status: "enforced",
        extra: LAYOUT_TABLES,
        ...content,
      },
      {
        name: "footer",
        board: `${BOARD_EMAIL} > div:nth-of-type(3)`,
        page: ".nl-footer",
        owner: P6_16,
        status: "enforced",
        waived: [
          {
            element: 'link "Unsubscribe"',
            property: "width",
            reason:
              "the board's column stretches the link over the line; the e-mail's is its words",
            decision: "D-214",
          },
        ],
      },
      ...more,
    ],
  };
}

export const BOARDS: Board[] = [
  board("Main.dc.html", "home", "Home · desktop", DS11, 1440, 4150, "light", true, HOME),
  board("Home-dark.dc.html", "home", "Home · desktop · dark", DS11, 1440, 4150, "dark", true, HOME),
  board("Home-mobile.dc.html", "home", "Home · mobile", DS11, 390, 5185, "light", true, {
    ...HOME_MOBILE,
    interactions: [
      { name: "carousel", status: "enforced", route: "/", viewport: { width: 390, height: 844 } },
    ],
  }),
  board(
    "Home-mobile-dark.dc.html",
    "home",
    "Home · mobile · dark",
    DS11,
    390,
    5185,
    "dark",
    true,
    HOME_MOBILE,
  ),
  board(
    "Category.dc.html",
    "category",
    "Category · desktop · default view, page 1 of 2",
    DS7,
    1440,
    3650,
    "light",
    true,
    CATEGORY,
  ),
  board(
    "Category-mobile.dc.html",
    "category",
    "Category · mobile · refine view (Colour: Black)",
    DS7,
    390,
    3800,
    "light",
    true,
    CATEGORY_MOBILE,
  ),
  board(
    "Category-filters-mobile.dc.html",
    "category",
    "Category · mobile · filter drawer open",
    DS7,
    390,
    844,
    "light",
    true,
    CATEGORY_FILTERS_MOBILE,
  ),
  board(
    "Category-empty-mobile.dc.html",
    "category",
    "Category · mobile · no products match",
    DS7,
    390,
    1420,
    "light",
    true,
    CATEGORY_EMPTY_MOBILE,
  ),
  board("Product.dc.html", "product", "Product · desktop", DS8, 1440, 3200, "light", true, PRODUCT),
  board(
    "Product-dark.dc.html",
    "product",
    "Product · desktop · dark",
    DS8,
    1440,
    3200,
    "dark",
    true,
    { ...PRODUCT, interactions: undefined },
  ),
  board(
    "Product-soldout.dc.html",
    "product",
    "Product · desktop · sold out",
    DS8,
    1440,
    3200,
    "light",
    true,
    {
      reason:
        "Later work (#378): the Mohair-blend Cardigan (W-KNT-07, every variant sold out) has no Route, ProductStock or ProductPrices recording yet; it needs `pnpm fixtures:record` in a Magento window (DS-8, #250). The sold-out button and note are built and unit-tested",
    },
  ),
  board(
    "Product-wishlist-error-mobile.dc.html",
    "product",
    "Product · mobile · wishlist refused",
    TOASTS,
    390,
    844,
    "light",
    true,
    WISHLIST_REFUSED_BOARD,
  ),
  board(
    "Product-mobile.dc.html",
    "product",
    "Product · mobile",
    DS8,
    390,
    3900,
    "light",
    true,
    PRODUCT_MOBILE,
  ),
  board(
    "Product-mobile-dark.dc.html",
    "product",
    "Product · mobile · dark",
    DS8,
    390,
    3900,
    "dark",
    true,
    { ...PRODUCT_MOBILE, interactions: undefined },
  ),
  board(
    "Product-longname-mobile.dc.html",
    "product",
    "Product · mobile · long name",
    DS8,
    390,
    4100,
    "light",
    true,
    {
      reason:
        "Later work (#378): no demo product has a name of the board's length (a German name of 96 characters); spec 07 check 1's long strings cover the wrapping (DS-8, #250)",
    },
  ),
  board(
    "Product-fullscreen.dc.html",
    "product",
    "Product · desktop · full-screen gallery",
    DS8,
    1440,
    900,
    "light",
    true,
    PRODUCT_FULLSCREEN,
  ),
  board(
    "Product-fullscreen-video-mobile.dc.html",
    "product",
    "Product · mobile · full-screen 360° video",
    DS8,
    390,
    844,
    "light",
    true,
    { reason: "Later work (#299): no demo product has a Magento product video yet" },
  ),
  board(
    "ProductType-bundle.dc.html",
    "product",
    "Product · desktop · bundle",
    DS8,
    1440,
    1000,
    "light",
    true,
    {
      ...productType(
        "/weekend-capsule-set",
        true,
        typeForm("> div:has(select)", '[data-kind="bundle"]', {
          // The demo catalogue's Arc Earrings are sold out, which the shop says in the option's
          // text (D-079) and the board does not draw: the multi-select is compared as a box.
          mask: {
            board: ["select[multiple]"],
            page: ["select[multiple]"],
            reason: "The fixture's sold-out jewellery selection, named in its option text (D-079)",
          },
          pairs: [
            {
              board: "combobox",
              page: 'combobox "Bag · required"',
              reason:
                "The board's Select is not tied to its Field's label; the shop's drop-down is named by it",
            },
          ],
        }),
      ),
      setup: ["choose-merino-socks"],
    },
  ),
  board(
    "ProductType-downloadable.dc.html",
    "product",
    "Product · desktop · downloadable",
    DS8,
    1440,
    900,
    "light",
    true,
    {
      ...productType(
        "/chore-jacket-sewing-pattern",
        true,
        typeForm("> fieldset", '[data-kind="downloadable"] > fieldset'),
      ),
      setup: ["choose-size-m"],
    },
  ),
  board(
    "ProductType-grouped-mobile.dc.html",
    "product",
    "Product · mobile · grouped",
    DS8,
    390,
    1700,
    "light",
    true,
    productType(
      "/sock-trio",
      false,
      typeForm("> ul", '[data-kind="grouped"]', {
        // The children's thumbnails are DS-4's placeholders. On phones the quantity field is 16 px
        // (owner, 2026-11-23: iOS zooms in on focus below 16 px), so each stepper is a box here and
        // its contents are compared on the bundle board.
        mask: {
          board: [".wf-img", ".nl-stepper"],
          page: ['[data-slot="grouped-child-image"]', '[data-slot="quantity-stepper"]'],
          reason: "Image placeholders; form fields are 16 px on phones (iOS focus zoom)",
        },
      }),
    ),
  ),
  board(
    "ProductType-virtual-mobile.dc.html",
    "product",
    "Product · mobile · virtual",
    DS8,
    390,
    1300,
    "light",
    true,
    productType(
      "/alterations-service",
      false,
      {
        // The simple product's buy box, without the wishlist button the type boards leave out; on
        // phones its quantity field is 16 px, as in the stepper's region (`PHONE_QUANTITY`). The
        // "No delivery" line above the box is P6-6's region.
        ...PRODUCT_BUY_BOX,
        ...NO_WISHLIST_BUTTON,
        ...PHONE_QUANTITY,
        owner: DS8,
      },
      PRODUCT_STEPPER_MOBILE,
      {
        // A service is never delivered (P6-6, #68): the line above the buy box.
        name: "no-delivery",
        board: `${BOARD_BUY} > p:last-of-type`,
        page: `${PAGE_BUY} [data-slot="product-no-delivery"]`,
        owner: P6_6,
        status: "enforced",
      },
    ),
  ),
  board(
    "ProductType-unavailable-mobile.dc.html",
    "product",
    "Product · mobile · not available online",
    DS8,
    390,
    1300,
    "light",
    true,
    {
      reason:
        "Later work (#378): no fixture is a product of a type the storefront cannot sell; the board's text is placeholders. The state is built and unit-tested (`NotAvailableOnline`)",
    },
  ),
  board(
    "CartDrawer.dc.html",
    "cart",
    "Cart drawer · desktop",
    P5_1,
    1440,
    900,
    "light",
    true,
    CART_DRAWER,
  ),
  board(
    "CartDrawer-mobile.dc.html",
    "cart",
    "Cart drawer · mobile",
    P5_1,
    390,
    844,
    "light",
    true,
    CART_DRAWER_MOBILE,
  ),
  board(
    "CartDrawer-refused.dc.html",
    "cart",
    "Cart drawer · desktop · add refused, inline",
    TOASTS,
    1440,
    900,
    "light",
    true,
    CART_DRAWER_REFUSED,
  ),
  board(
    "CartDrawer-refused-mobile.dc.html",
    "cart",
    "Cart drawer · mobile · add refused, inline",
    TOASTS,
    390,
    844,
    "light",
    true,
    CART_DRAWER_REFUSED,
  ),
  board(
    "CartDrawer-updating-mobile.dc.html",
    "cart",
    "Cart drawer · mobile · updating, line error",
    P5_1,
    390,
    844,
    "light",
    true,
    CART_DRAWER_UPDATING,
  ),
  board(
    "CartDrawer-empty-mobile.dc.html",
    "cart",
    "Cart drawer · mobile · empty",
    P5_1,
    390,
    844,
    "light",
    true,
    CART_DRAWER_EMPTY,
  ),
  board(
    "CartPage-filled.dc.html",
    "cart",
    "Cart page · desktop · a line needs attention",
    P5_1,
    1440,
    1400,
    "light",
    true,
    CART_PAGE_FILLED,
  ),
  board(
    "CartPage-empty.dc.html",
    "cart",
    "Cart page · desktop · empty",
    P5_1,
    1440,
    1650,
    "light",
    true,
    CART_PAGE_EMPTY,
  ),
  board(
    "CartPage-coupon-mobile.dc.html",
    "cart",
    "Cart page · mobile · coupon error",
    P5_1,
    390,
    2300,
    "light",
    true,
    CART_PAGE_COUPON_MOBILE,
  ),
  board(
    "CartPage-empty-mobile.dc.html",
    "cart",
    "Cart page · mobile · empty",
    P5_1,
    390,
    2300,
    "light",
    true,
    CART_PAGE_EMPTY,
  ),
  board(
    "CartDrawer-edit-mobile.dc.html",
    "cart",
    "Cart drawer · mobile · edit open",
    EDIT_LINE,
    390,
    844,
    "light",
    true,
    cartDrawerEdit("open"),
  ),
  board(
    "CartDrawer-edit-saving-mobile.dc.html",
    "cart",
    "Cart drawer · mobile · edit saving",
    EDIT_LINE,
    390,
    844,
    "light",
    true,
    cartDrawerEdit("saving"),
  ),
  board(
    "CartDrawer-edit-unavailable-mobile.dc.html",
    "cart",
    "Cart drawer · mobile · edit, choice sold out",
    EDIT_LINE,
    390,
    844,
    "light",
    true,
    cartDrawerEdit("unavailable"),
  ),
  board(
    "CartDrawer-edit-error-mobile.dc.html",
    "cart",
    "Cart drawer · mobile · edit, Magento error",
    EDIT_LINE,
    390,
    844,
    "light",
    true,
    cartDrawerEdit("error"),
  ),
  board(
    "CartPage-edit.dc.html",
    "cart",
    "Cart page · desktop · edit open",
    EDIT_LINE,
    1440,
    1400,
    "light",
    true,
    cartPageEdit("open"),
  ),
  board(
    "CartPage-edit-saving.dc.html",
    "cart",
    "Cart page · desktop · edit saving",
    EDIT_LINE,
    1440,
    1400,
    "light",
    true,
    cartPageEdit("saving"),
  ),
  board(
    "CartPage-edit-unavailable.dc.html",
    "cart",
    "Cart page · desktop · edit, choice sold out",
    EDIT_LINE,
    1440,
    1400,
    "light",
    true,
    cartPageEdit("unavailable"),
  ),
  board(
    "CartPage-edit-error.dc.html",
    "cart",
    "Cart page · desktop · edit, Magento error",
    EDIT_LINE,
    1440,
    1400,
    "light",
    true,
    cartPageEdit("error"),
  ),
  board(
    "CartPage-reorder.dc.html",
    "cart",
    "Cart page · desktop · reorder partly added, toast",
    CART_TOASTS,
    1440,
    900,
    "light",
    true,
    CART_PAGE_REORDER,
  ),
  board(
    "CartPage-reorder-mobile.dc.html",
    "cart",
    "Cart page · mobile · reorder partly added, toast",
    CART_TOASTS,
    390,
    844,
    "light",
    true,
    CART_PAGE_REORDER,
  ),
  board(
    "CartPage-removed.dc.html",
    "cart",
    "Cart page · desktop · an item was removed, toast",
    CART_TOASTS,
    1440,
    900,
    "light",
    true,
    CART_PAGE_REMOVED,
  ),
  board(
    "CartPage-removed-mobile.dc.html",
    "cart",
    "Cart page · mobile · an item was removed, toast",
    CART_TOASTS,
    390,
    844,
    "light",
    true,
    CART_PAGE_REMOVED,
  ),
  board(
    "SearchPalette.dc.html",
    "search",
    "Search · desktop · command palette",
    DS9,
    1440,
    900,
    "light",
    true,
    SEARCH_PALETTE,
  ),
  board(
    "Search.dc.html",
    "search",
    "Search · desktop · results",
    DS9,
    1440,
    1900,
    "light",
    true,
    SEARCH,
  ),
  board(
    "SearchPalette-mobile.dc.html",
    "search",
    "Search · mobile · command palette",
    DS9,
    390,
    844,
    "light",
    true,
    SEARCH_PALETTE_MOBILE,
  ),
  board(
    "Search-mobile.dc.html",
    "search",
    "Search · mobile · results",
    DS9,
    390,
    2100,
    "light",
    true,
    SEARCH_MOBILE,
  ),
  board(
    "Search-noresults-mobile.dc.html",
    "search",
    "Search · mobile · no results",
    DS9,
    390,
    1320,
    "light",
    true,
    SEARCH_NO_RESULTS_MOBILE,
  ),
  board(
    "Toasts.dc.html",
    "shell",
    "Toasts · desktop · three at once",
    TOASTS,
    1440,
    900,
    "light",
    true,
    TOASTS_BOARD,
  ),
  board(
    "Toasts-mobile.dc.html",
    "shell",
    "Toasts · mobile · three at once",
    TOASTS,
    390,
    844,
    "light",
    true,
    TOASTS_BOARD,
  ),
  board("NotFound.dc.html", "search", "404 · desktop", DS10, 1440, 1150, "light", true, NOT_FOUND),
  board(
    "ErrorPage.dc.html",
    "search",
    "Error · desktop, with a failed region",
    DS10,
    1440,
    1200,
    "light",
    true,
    ERROR_PAGE,
  ),
  board(
    "NotFound-mobile.dc.html",
    "search",
    "404 · mobile",
    DS10,
    390,
    1600,
    "light",
    true,
    NOT_FOUND_MOBILE,
  ),
  board(
    "Unavailable-mobile.dc.html",
    "search",
    "Shop unavailable · mobile",
    P7_7,
    390,
    844,
    "light",
    true,
    UNAVAILABLE,
  ),
  board(
    "Checkout.dc.html",
    "checkout",
    "Checkout · desktop · 1 contact and address",
    P6_13,
    1440,
    1250,
    "light",
    true,

    CHECKOUT_DESKTOP,
  ),
  board(
    "Checkout-delivery.dc.html",
    "checkout",
    "Checkout · desktop · 2 delivery",
    P6_6,
    1440,
    900,
    "light",
    true,
    CHECKOUT_DELIVERY_DESKTOP,
  ),
  board(
    "Checkout-payment.dc.html",
    "checkout",
    "Checkout · desktop · 3 payment and review",
    P6_7,
    1440,
    1300,
    "light",
    true,
    CHECKOUT_PAYMENT_DESKTOP,
  ),
  board(
    "Confirmation.dc.html",
    "checkout",
    "Order confirmation · desktop",
    P6_9,
    1440,
    2000,
    "light",
    true,
    CONFIRMATION,
  ),
  board(
    "Checkout-mobile.dc.html",
    "checkout",
    "Checkout · mobile · 1 contact and address",
    P6_13,
    390,
    1650,
    "light",
    true,

    CHECKOUT_MOBILE,
  ),
  board(
    "Checkout-delivery-mobile.dc.html",
    "checkout",
    "Checkout · mobile · 2 delivery",
    P6_6,
    390,
    1000,
    "light",
    true,
    CHECKOUT_DELIVERY_MOBILE,
  ),
  board(
    "Checkout-payment-mobile.dc.html",
    "checkout",
    "Checkout · mobile · 3 payment and review",
    P6_7,
    390,
    1350,
    "light",
    true,
    CHECKOUT_PAYMENT_MOBILE,
  ),
  board(
    "Checkout-placement-states.dc.html",
    "checkout",
    "Checkout · placing the order: states",
    P6_7,
    390,
    1100,
    "light",
    true,
    CHECKOUT_PLACEMENT_STATES,
  ),
  board(
    "Confirmation-mobile.dc.html",
    "checkout",
    "Order confirmation · mobile",
    P6_9,
    390,
    2400,
    "light",
    true,
    CONFIRMATION,
  ),
  board(
    "CheckoutStates-address.dc.html",
    "checkout",
    "Checkout · step 1 states",
    P6_5,
    390,
    1700,
    "light",
    true,
    CHECKOUT_STATES_ADDRESS,
  ),
  board(
    "CheckoutStates-payment.dc.html",
    "checkout",
    "Checkout · steps 2 and 3 states",
    P6_7,
    390,
    1700,
    "light",
    true,
    CHECKOUT_STATES_PAYMENT,
  ),
  board(
    "SignIn.dc.html",
    "account",
    "Account · desktop · sign in, error",
    P5_2,
    1440,
    1233,
    "light",
    true,
    accountCardBoard("/sign-in", ["sign-in-refused"], "sign-in", 0, {
      pairs: namedFields(["Email", "Password"]),
    }),
  ),
  board(
    "Account.dc.html",
    "account",
    "Account · desktop · overview",
    P5_4,
    1440,
    1350,
    "light",
    true,
    accountOverviewBoard(false),
  ),
  board(
    "SignIn-mobile.dc.html",
    "account",
    "Account · mobile · sign in",
    P5_2,
    390,
    1199,
    "light",
    true,
    accountCardBoard("/sign-in", [], "sign-in", 2),
  ),
  board(
    "SignIn-submitting-mobile.dc.html",
    "account",
    "Account · mobile · sign in, submitting",
    P5_2,
    390,
    1199,
    "light",
    true,
    accountCardBoard("/sign-in", ["sign-in-sending"], "sign-in", 2, { mask: SPINNER_MASK }),
  ),
  board(
    "Register.dc.html",
    "account",
    "Register · desktop · create an account",
    P5_2,
    1440,
    1275,
    "light",
    true,
    accountCardBoard("/register", [], "register", 0, {
      pairs: namedFields(["First name", "Last name", "Email", "Password"]),
    }),
  ),
  board(
    "Register-mobile.dc.html",
    "account",
    "Register · mobile · create an account, error",
    P5_2,
    390,
    1361,
    "light",
    true,
    accountCardBoard("/register", ["register-refused-fields"], "register", 4, {
      refused: ["slot #2", "slot #3"],
      cardPairs: ["Enter your last name.", "Enter an email address, such as name@example.com."].map(
        (message, index) => ({
          board: `paragraph "${message}"`,
          page: index ? `alert #${index + 1}` : "alert",
          reason:
            "the field's error is announced (FieldError, D-121), where the board draws a paragraph",
        }),
      ),
    }),
  ),
  board(
    "Account-forgot.dc.html",
    "account",
    "Password · desktop · forgot password",
    P5_2,
    1440,
    966,
    "light",
    true,
    accountCardBoard("/forgot-password", [], "forgot-password", 0, {
      pairs: namedFields(["Email"]),
    }),
  ),
  board(
    "Account-mobile.dc.html",
    "account",
    "Account · mobile · overview",
    P5_4,
    390,
    2200,
    "light",
    true,
    accountOverviewBoard(true),
  ),
  board(
    "Account-orders.dc.html",
    "account",
    "Account · desktop · orders",
    P5_4,
    1440,
    1300,
    "light",
    true,
    ACCOUNT_ORDERS_BOARD,
  ),
  board(
    "Account-order.dc.html",
    "account",
    "Account · desktop · order detail",
    P5_4,
    1440,
    1500,
    "light",
    true,
    accountOrderBoard(false),
  ),
  board(
    "Account-orders-empty-mobile.dc.html",
    "account",
    "Account · mobile · orders, empty",
    P5_4,
    390,
    1500,
    "light",
    true,
    ACCOUNT_ORDERS_EMPTY_BOARD,
  ),
  board(
    "Account-order-mobile.dc.html",
    "account",
    "Account · mobile · order detail",
    P5_4,
    390,
    2600,
    "light",
    true,
    accountOrderBoard(true),
  ),
  board(
    "Account-addresses.dc.html",
    "account",
    "Account · desktop · addresses",
    P5_4,
    1440,
    1100,
    "light",
    true,
    accountAddressesBoard(false),
  ),
  board(
    "Account-profile.dc.html",
    "account",
    "Account · desktop · profile and password",
    P5_4,
    1440,
    1200,
    "light",
    true,
    ACCOUNT_PROFILE_BOARD,
  ),
  board(
    "Account-addresses-empty-mobile.dc.html",
    "account",
    "Account · mobile · addresses, empty",
    P5_4,
    390,
    1400,
    "light",
    true,
    accountAddressesBoard(true),
  ),
  board(
    "Account-addressform-mobile.dc.html",
    "account",
    "Account · mobile · address form, error",
    P6_5,
    390,
    2000,
    "light",
    true,
    ACCOUNT_ADDRESS_FORM_BOARD,
  ),
  board(
    "Account-cards-mobile.dc.html",
    "account",
    "Account · mobile · saved cards",
    P6_8,
    390,
    1400,
    "light",
    true,
    { reason: "Later work (#70): the saved cards' page" },
  ),
  board(
    "Account-wishlist.dc.html",
    "account",
    "Account · desktop · wishlist",
    P5_7,
    1440,
    1500,
    "light",
    true,
    accountWishlistBoard(false),
  ),
  board(
    "Account-wishlist-empty-mobile.dc.html",
    "account",
    "Account · mobile · wishlist, empty",
    P5_7,
    390,
    1500,
    "light",
    true,
    accountWishlistBoard(true),
  ),
  board(
    "Account-lookup.dc.html",
    "account",
    "Guest order lookup · desktop · not found",
    P6_9,
    1440,
    1300,
    "light",
    true,
    guestOrderLookup(false),
  ),
  board(
    "Account-lookup-mobile.dc.html",
    "account",
    "Guest order lookup · mobile",
    P6_9,
    390,
    1700,
    "light",
    true,
    guestOrderLookup(true),
  ),
  board(
    "Account-cancel.dc.html",
    "account",
    "Guest order cancellation · desktop · the link opened",
    P6_9,
    1440,
    900,
    "light",
    true,
    guestCancellation("guest-cancellation"),
  ),
  board(
    "Account-cancel-mobile.dc.html",
    "account",
    "Guest order cancellation · mobile · the link opened",
    P6_9,
    390,
    1240,
    "light",
    true,
    guestCancellation("guest-cancellation"),
  ),
  board(
    "Account-cancel-failed.dc.html",
    "account",
    "Guest order cancellation · desktop · could not confirm",
    P6_9,
    1440,
    900,
    "light",
    true,
    guestCancellation("guest-cancellation", ["cancellation-unanswered"]),
  ),
  board(
    "Account-cancel-failed-mobile.dc.html",
    "account",
    "Guest order cancellation · mobile · could not confirm",
    P6_9,
    390,
    1240,
    "light",
    true,
    guestCancellation("guest-cancellation", ["cancellation-unanswered"]),
  ),
  board(
    "Account-cancel-done.dc.html",
    "account",
    "Guest order cancellation · desktop · canceled",
    P6_9,
    1440,
    900,
    "light",
    true,
    guestCancellation("guest-cancellation-canceled"),
  ),
  board(
    "Account-cancel-done-mobile.dc.html",
    "account",
    "Guest order cancellation · mobile · canceled",
    P6_9,
    390,
    1240,
    "light",
    true,
    guestCancellation("guest-cancellation-canceled"),
  ),
  board(
    "Account-cancel-invalid.dc.html",
    "account",
    "Guest order cancellation · desktop · link no longer works",
    P6_9,
    1440,
    900,
    "light",
    true,
    guestCancellation("guest-cancellation-closed"),
  ),
  board(
    "Account-cancel-invalid-mobile.dc.html",
    "account",
    "Guest order cancellation · mobile · link no longer works",
    P6_9,
    390,
    1240,
    "light",
    true,
    guestCancellation("guest-cancellation-closed"),
  ),
  board(
    "Account-forgot-mobile.dc.html",
    "account",
    "Password · mobile · forgot password, sent",
    P5_2,
    390,
    1080,
    "light",
    true,
    accountCardBoard("/forgot-password", ["send-reset-link"], "forgot-password", 1, {
      mask: {
        board: ['[role="status"] > span'],
        page: ['[data-slot="account-notice"] > span'],
        reason:
          "the board writes the reset link's lifetime as a placeholder, [1 day]; the shop says Magento's default, 2 hours (D-116)",
      },
    }),
  ),
  board(
    "Account-newpassword-mobile.dc.html",
    "account",
    "Password · mobile · new password, link expired",
    P5_2,
    390,
    1166,
    "light",
    true,
    accountCardBoard("/customer/account/createPassword/", [], "new-password", 2),
  ),
  board(
    "Account-checkemail-mobile.dc.html",
    "account",
    "Register · mobile · check your email",
    P5_2,
    390,
    952,
    "light",
    true,
    accountCardBoard("/register", ["register-check-email"], "check-email", 0, {
      pairs: [
        {
          board: 'link "send the link again"',
          page: 'button "send the link again"',
          reason: "it sends the confirmation e-mail again: an action, a button styled as the link",
        },
      ],
    }),
  ),
  board(
    "CmsPage.dc.html",
    "content",
    "CMS page · desktop · customer service",
    DS11,
    1440,
    1900,
    "light",
    true,
    {
      ...CMS,
      interactions: [
        {
          name: "faq",
          status: "enforced",
          route: "/default/e2e/cms-page-board.test",
          viewport: { width: 1440, height: 900 },
        },
      ],
    },
  ),
  board(
    "Contact.dc.html",
    "content",
    "Contact · desktop",
    P5_9,
    1440,
    1300,
    "light",
    true,
    CONTACT_BOARD,
  ),
  board(
    "CmsPage-mobile.dc.html",
    "content",
    "CMS page · mobile",
    DS11,
    390,
    2600,
    "light",
    true,
    CMS,
  ),
  board(
    "Email-order.dc.html",
    "emails",
    "E-mail · order confirmation",
    P6_16,
    648,
    1350,
    "light",
    true,
    emailBoard("order"),
  ),
  board(
    "Email-shipment.dc.html",
    "emails",
    "E-mail · shipment",
    P6_16,
    648,
    1000,
    "light",
    true,
    emailBoard("shipment", EMAIL_SHIPMENT_TOP, EMAIL_SHIPMENT_REST),
  ),
  board(
    "Email-refund.dc.html",
    "emails",
    "E-mail · refund",
    P6_16,
    648,
    1000,
    "light",
    true,
    emailBoard("refund"),
  ),
  board(
    "Email-order-phone.dc.html",
    "emails",
    "E-mail · order confirmation · phone",
    P6_16,
    390,
    1700,
    "light",
    true,
    emailBoard("order", EMAIL_BANK),
  ),
  board(
    "Email-reset-phone.dc.html",
    "emails",
    "E-mail · password reset · phone",
    P6_16,
    390,
    720,
    "light",
    true,
    emailBoard("reset", EMAIL_RESET),
  ),
  board(
    "Email-welcome.dc.html",
    "emails",
    "E-mail · welcome",
    P6_16,
    648,
    700,
    "light",
    true,
    emailBoard("welcome"),
  ),
  board(
    "Email-confirm.dc.html",
    "emails",
    "E-mail · confirm account",
    P6_16,
    648,
    700,
    "light",
    true,
    emailBoard("confirm"),
  ),
  board(
    "Email-newsletter.dc.html",
    "emails",
    "E-mail · newsletter confirmation",
    P6_16,
    648,
    700,
    "light",
    true,
    emailBoard("newsletter"),
  ),
  board(
    "AccountPages.dc.html",
    "templates",
    "Template · account pages",
    P7_8,
    1440,
    1300,
    "light",
    true,
  ),
  board(
    "AuthCard.dc.html",
    "templates",
    "Template · account forms (sign in, register, password)",
    P7_8,
    1440,
    1200,
    "light",
    true,
  ),
  board("AuthForm.dc.html", "templates", "Template · account form", P7_8, 360, 700, "light", true),
  board("CartPage.dc.html", "templates", "Template · cart page", P7_8, 1440, 1400, "light", true),
  board(
    "StatusPage.dc.html",
    "templates",
    "Template · 404 / error / unavailable",
    P7_8,
    1440,
    1100,
    "light",
    true,
  ),
  board(
    "ContentPage.dc.html",
    "templates",
    "Template · content page",
    P7_8,
    1440,
    2100,
    "light",
    true,
  ),
  board(
    "ProductTypes.dc.html",
    "templates",
    "Template · product types",
    P7_8,
    1440,
    1300,
    "light",
    true,
  ),
  board(
    "CheckoutStates.dc.html",
    "templates",
    "Template · checkout states",
    P7_8,
    390,
    1700,
    "light",
    true,
  ),
  board("Email.dc.html", "templates", "Template · e-mail", P7_8, 648, 1500, "light", false),
  board(
    "Header.dc.html",
    "shell",
    "Shell · header with announcement bar",
    DS6,
    1440,
    110,
    "light",
    false,
    HEADER,
  ),
  board("Footer.dc.html", "shell", "Shell · footer", DS6, 1440, 400, "light", false, FOOTER),
  board(
    "Header-mega.dc.html",
    "shell",
    "Header · desktop · mega menu open",
    DS6,
    1440,
    560,
    "light",
    true,
    HEADER_MEGA,
  ),
  board(
    "Header-drawer-mobile.dc.html",
    "shell",
    "Menu drawer · mobile · guest",
    DS6,
    390,
    844,
    "light",
    true,
    MENU_DRAWER,
  ),
  board(
    "Header-drawer-signedin-mobile.dc.html",
    "shell",
    "Menu drawer · mobile · signed in",
    P5_2,
    390,
    844,
    "light",
    true,
    MENU_DRAWER_SIGNED_IN,
  ),
];

/**
 * The lab budgets of spec 11 section 5.7 (owner, 2026-11-22; D-092). Milliseconds, bytes and the
 * layout-shift score. A budget is changed only by a decision entry.
 */
export const BUDGETS = {
  lcpMs: 2000,
  tbtMs: 100,
  interactionLongTaskMs: 50,
  interactionMs: 100,
  cls: 0.01,
  jsBytes: 280 * 1024,
  cssBytes: 25 * 1024,
};

export type BudgetName = keyof typeof BUDGETS;

/**
 * Routes allowed more client JavaScript than `BUDGETS.jsBytes`, each with its reason (owner,
 * 2026-11-26, narrowed on 2026-11-27 to the routes whose forms have two or more fields; D-121).
 * `/account` has no form (a guest is sent to `/sign-in`), so it keeps the default.
 * The cart has 285 KB since #546 (owner, 2026-12-19; D-202). The default stays 280 KB everywhere
 * else, the forgot-password page included. A route matches its path or a path under it.
 */
export const JS_BUDGET_EXCEPTIONS: readonly {
  readonly routes: readonly string[];
  /** Only the routes' children, not the routes themselves (the address form's pages, not the list). */
  readonly childrenOnly?: boolean;
  readonly jsBytes: number;
  readonly reason: string;
}[] = [
  {
    routes: ["/sign-in", "/register", "/customer/account/createPassword"],
    jsBytes: 290 * 1024,
    reason:
      "React Hook Form on the account forms with two or more fields, one 14 KB chunk (owner, 2026-11-26 and 2026-11-27; D-121)",
  },
  {
    routes: ["/account/profile"],
    jsBytes: 290 * 1024,
    reason: "React Hook Form on the account's details and password forms (P5-4, D-121, D-132)",
  },
  {
    routes: ["/cart"],
    jsBytes: 285 * 1024,
    reason:
      "the toasts' provider (#546): about 0.5 KB of new first-load code, and about 2 KB from Turbopack regrouping the shared chunks (owner, 2026-12-19, on #546; D-202)",
  },
  {
    // The address form's pages, `new` and `<id>`; the list has no form.
    routes: ["/account/addresses"],
    childrenOnly: true,
    jsBytes: 290 * 1024,
    reason: "React Hook Form on the account's address form (P5-4, D-121, D-132)",
  },
];

/** The budgets a route is held to: `BUDGETS`, with its `JS_BUDGET_EXCEPTIONS` entry if it has one. */
export function budgetsFor(route: string): typeof BUDGETS {
  const path = route.split("?")[0]!;
  const exception = JS_BUDGET_EXCEPTIONS.find((entry) =>
    entry.routes.some(
      (prefix) => (!entry.childrenOnly && path === prefix) || path.startsWith(`${prefix}/`),
    ),
  );
  return exception ? { ...BUDGETS, jsBytes: exception.jsBytes } : BUDGETS;
}

/** The lab conditions (Lighthouse's mobile throttling, through the DevTools protocol). */
export const LAB = {
  viewport: { width: 390, height: 844 },
  latencyMs: 150,
  downloadBitsPerSecond: 1.6 * 1024 * 1024,
  uploadBitsPerSecond: 750 * 1024,
  cpuSlowdown: 4,
  runs: 3,
};

export type PerformanceCheck = {
  name: string;
  route: string;
  /** The interaction measured after load (an interaction helper's name). */
  interaction: string;
  owner: Owner;
  /** Checks expected to fail, with the issue that owns each. */
  expectedFail?: Partial<Record<BudgetName | "animations", number>>;
};

/** Pages measured against the budgets (DS-5 measures home, category and product). */
export const PERFORMANCE: PerformanceCheck[] = [
  { name: "home", route: "/", interaction: "menu-drawer", owner: DS11 },
  {
    name: "category",
    route: "/women/clothing",
    interaction: "filter-drawer",
    owner: DS7,
  },
  {
    name: "product",
    route: "/linen-wrap-dress",
    interaction: "product-option",
    owner: DS8,
  },
  { name: "search", route: "/search?q=linen", interaction: "search-palette", owner: DS9 },
  // Sign-in carries React Hook Form, under its JS_BUDGET_EXCEPTIONS entry (D-121); the cart's forms
  // have one field and none.
  { name: "sign-in", route: "/sign-in", interaction: "menu-drawer", owner: P5_2 },
  // One field, so no React Hook Form: the default budget (D-121).
  { name: "forgot-password", route: "/forgot-password", interaction: "menu-drawer", owner: P5_2 },
  { name: "cart", route: "/cart", interaction: "menu-drawer", owner: P5_1 },
  // The contact form has four fields, so React Hook Form (D-121, D-138).
  { name: "contact", route: "/contact", interaction: "menu-drawer", owner: P5_9 },
];

export function boardByFile(file: string): Board | undefined {
  return BOARDS.find((entry) => entry.board === file);
}
