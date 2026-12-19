/* @ds-bundle: {"format":4,"namespace":"NorthLoom","components":[{"name":"Wordmark"},{"name":"Button"},{"name":"Badge"},{"name":"Field"},{"name":"Select"},{"name":"Checkbox"},{"name":"RadioGroup"},{"name":"Switch"},{"name":"Chip"},{"name":"FilterChip"},{"name":"Tabs"},{"name":"Accordion"},{"name":"Tooltip"},{"name":"Dialog"},{"name":"Toast"},{"name":"Skeleton"},{"name":"Spinner"},{"name":"Breadcrumbs"},{"name":"Pagination"},{"name":"Price"},{"name":"StockBadge"},{"name":"QuantityStepper"},{"name":"SpecTable"},{"name":"ProductCard"},{"name":"Icon"}]} */
(function () {
  "use strict";
  var React = window.React;
  var h = React.createElement;
  var useState = React.useState;

  function cx() {
    return Array.prototype.filter.call(arguments, Boolean).join(" ");
  }
  function omit(obj, keys) {
    var out = {};
    for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k) && keys.indexOf(k) < 0) out[k] = obj[k];
    return out;
  }

  // Lucide shapes (the storefront's icon set, lucide-react), redrawn as React elements.
  var C = ["circle", { cx: 12, cy: 12, r: 10 }];
  var ICONS = {
    x: [["path", { d: "M18 6 6 18" }], ["path", { d: "m6 6 12 12" }]],
    check: [["path", { d: "M20 6 9 17l-5-5" }]],
    "chevron-down": [["path", { d: "m6 9 6 6 6-6" }]],
    "chevron-left": [["path", { d: "m15 18-6-6 6-6" }]],
    "chevron-right": [["path", { d: "m9 18 6-6-6-6" }]],
    "circle-alert": [C, ["path", { d: "M12 8v4" }], ["path", { d: "M12 16h.01" }]],
    "circle-check": [C, ["path", { d: "m9 12 2 2 4-4" }]],
    "circle-x": [C, ["path", { d: "m15 9-6 6" }], ["path", { d: "m9 9 6 6" }]],
    clock: [C, ["path", { d: "M12 6v6l4 2" }]],
    info: [C, ["path", { d: "M12 16v-4" }], ["path", { d: "M12 8h.01" }]],
    "triangle-alert": [
      ["path", { d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" }],
      ["path", { d: "M12 9v4" }],
      ["path", { d: "M12 17h.01" }],
    ],
    plus: [["path", { d: "M5 12h14" }], ["path", { d: "M12 5v14" }]],
    minus: [["path", { d: "M5 12h14" }]],
    search: [["circle", { cx: 11, cy: 11, r: 8 }], ["path", { d: "m21 21-4.3-4.3" }]],
    "shopping-bag": [
      ["path", { d: "M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" }],
      ["path", { d: "M3 6h18" }],
      ["path", { d: "M16 10a4 4 0 0 1-8 0" }],
    ],
    heart: [
      [
        "path",
        {
          d: "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z",
        },
      ],
    ],
    "sliders-horizontal": [
      ["path", { d: "M21 4h-7" }],
      ["path", { d: "M10 4H3" }],
      ["path", { d: "M21 12h-9" }],
      ["path", { d: "M8 12H3" }],
      ["path", { d: "M21 20h-5" }],
      ["path", { d: "M12 20H3" }],
      ["path", { d: "M14 2v4" }],
      ["path", { d: "M8 10v4" }],
      ["path", { d: "M16 18v4" }],
    ],
    "loader-circle": [["path", { d: "M21 12a9 9 0 1 1-6.219-8.56" }]],
  };

  function Icon(p) {
    var size = p.size || 16;
    var shape = ICONS[p.name] || [];
    return h(
      "svg",
      {
        className: cx("nl-icon", p.className),
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true",
        focusable: "false",
      },
      shape.map(function (e, i) {
        return h(e[0], Object.assign({ key: i }, e[1]));
      }),
    );
  }

  // Preview helper: the same content in a light and a dark pane, side by side.
  function Schemes(p) {
    return h(
      "div",
      { className: "nl-schemes" },
      ["light", "dark"].map(function (scheme) {
        return h(
          "section",
          { key: scheme, className: "nl-pane", "data-theme": scheme, "aria-label": scheme === "light" ? "Light scheme" : "Dark scheme" },
          h("p", { className: "nl-pane-label" }, scheme === "light" ? "Light" : "Dark"),
          h("div", { className: cx("nl-pane-body", p.stack && "nl-pane-body--stack") }, typeof p.children === "function" ? p.children(scheme) : p.children),
        );
      }),
    );
  }

  function Wordmark(p) {
    return h("span", { className: cx("nl-wordmark", "nl-wordmark--" + (p.size || "md"), p.className) }, p.children || "North Loom");
  }

  function Button(p) {
    var variant = p.variant || "default";
    var size = p.size || "default";
    var rest = omit(p, ["variant", "size", "icon", "iconEnd", "children", "className", "type"]);
    return h(
      "button",
      Object.assign({ type: p.type || "button", className: cx("nl-btn", "nl-btn--" + variant, "nl-btn--size-" + size, p.className) }, rest),
      p.icon ? h(Icon, { name: p.icon }) : null,
      size === "icon" ? null : h("span", { className: "nl-btn-label" }, p.children),
      p.iconEnd ? h(Icon, { name: p.iconEnd }) : null,
    );
  }

  function Badge(p) {
    return h(
      "span",
      { className: cx("nl-badge", "nl-badge--" + (p.variant || "default"), p.className) },
      p.icon ? h(Icon, { name: p.icon, size: 12 }) : null,
      h("span", { className: "wrap-label" }, p.children),
    );
  }

  function Input(p) {
    var rest = omit(p, ["className", "invalid"]);
    return h("input", Object.assign({ className: cx("nl-input", p.className), "aria-invalid": p.invalid ? "true" : undefined }, rest));
  }

  function Field(p) {
    var id = p.id;
    var describedBy = [p.description ? id + "-description" : null, p.error ? id + "-error" : null].filter(Boolean).join(" ") || undefined;
    var control = React.isValidElement(p.children)
      ? React.cloneElement(p.children, { id: id, "aria-describedby": describedBy, invalid: Boolean(p.error) })
      : p.children;
    return h(
      "div",
      { className: cx("nl-field", p.className) },
      h("label", { className: "nl-label", htmlFor: id }, p.label),
      control,
      p.description ? h("p", { className: "nl-field-description", id: id + "-description" }, p.description) : null,
      p.error ? h("p", { className: "nl-field-error", id: id + "-error" }, h(Icon, { name: "circle-alert", size: 14 }), h("span", null, p.error)) : null,
    );
  }

  function Select(p) {
    var rest = omit(p, ["className", "options", "placeholder", "invalid"]);
    return h(
      "div",
      { className: cx("nl-select", p.className) },
      h(
        "select",
        Object.assign({ className: "nl-select-native", "aria-invalid": p.invalid ? "true" : undefined, defaultValue: p.defaultValue === undefined ? "" : p.defaultValue }, omit(rest, ["defaultValue"])),
        p.placeholder ? h("option", { value: "", disabled: true }, p.placeholder) : null,
        (p.options || []).map(function (o) {
          return h("option", { key: o.value, value: o.value }, o.label);
        }),
      ),
      h(Icon, { name: "chevron-down", className: "nl-select-icon" }),
    );
  }

  function Checkbox(p) {
    var s = useState(Boolean(p.defaultChecked));
    var checked = s[0];
    return h(
      "label",
      { className: cx("nl-check", p.disabled && "is-disabled") },
      h("input", {
        type: "checkbox",
        className: "nl-visually-hidden-input",
        checked: checked,
        disabled: p.disabled,
        onChange: function (e) {
          s[1](e.target.checked);
        },
      }),
      h("span", { className: "nl-check-box", "aria-hidden": "true" }, checked ? h(Icon, { name: "check", size: 12 }) : null),
      h("span", { className: "nl-check-text" }, h("span", { className: "wrap-label" }, p.label), p.count != null ? h("span", { className: "nl-count figure" }, p.count) : null),
    );
  }

  function RadioGroup(p) {
    var s = useState(p.defaultValue);
    return h(
      "fieldset",
      { className: "nl-radio-group" },
      h("legend", { className: "nl-label" }, p.legend),
      (p.options || []).map(function (o) {
        var on = s[0] === o.value;
        return h(
          "label",
          { key: o.value, className: "nl-check nl-radio" },
          h("input", {
            type: "radio",
            name: p.name,
            value: o.value,
            className: "nl-visually-hidden-input",
            checked: on,
            onChange: function () {
              s[1](o.value);
            },
          }),
          h("span", { className: "nl-radio-dot", "aria-hidden": "true" }),
          h("span", { className: "nl-check-text" }, h("span", { className: "wrap-label" }, o.label), o.meta ? h("span", { className: "nl-count figure" }, o.meta) : null),
        );
      }),
    );
  }

  function Switch(p) {
    var s = useState(Boolean(p.defaultChecked));
    var id = p.id;
    return h(
      "div",
      { className: "nl-switch-row" },
      h(
        "button",
        {
          type: "button",
          role: "switch",
          id: id,
          "aria-checked": s[0] ? "true" : "false",
          className: "nl-switch",
          onClick: function () {
            s[1](!s[0]);
          },
        },
        h("span", { className: "nl-switch-thumb", "aria-hidden": "true" }),
      ),
      h("label", { htmlFor: id, className: "nl-switch-label wrap-label" }, p.label),
    );
  }

  function Chip(p) {
    var s = useState(Boolean(p.defaultPressed));
    return h(
      "button",
      {
        type: "button",
        className: "nl-chip",
        "aria-pressed": s[0] ? "true" : "false",
        onClick: function () {
          s[1](!s[0]);
        },
      },
      s[0] ? h(Icon, { name: "check", size: 14 }) : null,
      h("span", { className: "wrap-label" }, p.children),
      p.count != null ? h("span", { className: "nl-count figure" }, p.count) : null,
    );
  }

  function FilterChip(p) {
    return h(
      "button",
      { type: "button", className: "nl-btn nl-btn--outline nl-btn--size-sm nl-filter-chip", "aria-label": p.removeLabel },
      h("span", { className: "nl-btn-label" }, h("span", { className: "nl-filter-name" }, p.name + ": "), p.value),
      h(Icon, { name: "x", size: 14 }),
    );
  }

  function Tabs(p) {
    var items = p.items || [];
    var s = useState(p.defaultValue || (items[0] && items[0].id));
    return h(
      "div",
      { className: "nl-tabs" },
      h(
        "div",
        { role: "tablist", className: "nl-tablist", "aria-label": p.label },
        items.map(function (it) {
          var on = s[0] === it.id;
          return h(
            "button",
            {
              key: it.id,
              type: "button",
              role: "tab",
              id: p.idPrefix + "-tab-" + it.id,
              "aria-selected": on ? "true" : "false",
              "aria-controls": p.idPrefix + "-panel-" + it.id,
              tabIndex: on ? 0 : -1,
              className: "nl-tab",
              onClick: function () {
                s[1](it.id);
              },
            },
            it.label,
          );
        }),
      ),
      items.map(function (it) {
        return s[0] === it.id
          ? h("div", { key: it.id, role: "tabpanel", id: p.idPrefix + "-panel-" + it.id, "aria-labelledby": p.idPrefix + "-tab-" + it.id, className: "nl-tabpanel" }, it.content)
          : null;
      }),
    );
  }

  function Accordion(p) {
    var s = useState(p.defaultValue || null);
    return h(
      "div",
      { className: "nl-accordion" },
      (p.items || []).map(function (it) {
        var open = s[0] === it.id;
        var bid = p.idPrefix + "-trigger-" + it.id;
        var rid = p.idPrefix + "-panel-" + it.id;
        return h(
          "div",
          { key: it.id, className: "nl-accordion-item" },
          h(
            "h3",
            { className: "nl-accordion-heading" },
            h(
              "button",
              {
                type: "button",
                id: bid,
                className: "nl-accordion-trigger",
                "aria-expanded": open ? "true" : "false",
                "aria-controls": rid,
                onClick: function () {
                  s[1](open ? null : it.id);
                },
              },
              h("span", { className: "wrap-label" }, it.title),
              h(Icon, { name: "chevron-down", className: "nl-accordion-icon" }),
            ),
          ),
          open ? h("div", { id: rid, role: "region", "aria-labelledby": bid, className: "nl-accordion-panel" }, it.content) : null,
        );
      }),
    );
  }

  function Tooltip(p) {
    return h(
      "span",
      { className: "nl-tooltip-demo" },
      p.children,
      h("span", { role: "tooltip", className: "nl-tooltip" }, p.label),
    );
  }

  function Dialog(p) {
    return h(
      "div",
      { className: "nl-dialog-stage" },
      h("div", { className: "nl-overlay", "aria-hidden": "true" }),
      h(
        "div",
        { role: "dialog", "aria-modal": "true", "aria-labelledby": p.idPrefix + "-title", className: "nl-dialog" },
        h(
          "div",
          { className: "nl-dialog-header" },
          h("h2", { id: p.idPrefix + "-title", className: "nl-dialog-title heading" }, p.title),
          p.closeLabel ? h(Button, { variant: "ghost", size: "icon", icon: "x", "aria-label": p.closeLabel }) : null,
        ),
        p.description ? h("p", { className: "nl-dialog-description" }, p.description) : null,
        p.children,
        p.footer ? h("div", { className: "nl-dialog-footer" }, p.footer) : null,
      ),
    );
  }

  var TONE_ICON = { default: "info", success: "circle-check", warning: "triangle-alert", destructive: "circle-alert" };

  function Toast(p) {
    var tone = p.tone || "default";
    return h(
      "div",
      { className: cx("nl-toast", "nl-toast--" + tone), role: "status" },
      h(Icon, { name: TONE_ICON[tone], className: "nl-toast-icon" }),
      h("div", { className: "nl-toast-body" }, h("p", { className: "nl-toast-title" }, p.title), p.description ? h("p", { className: "nl-toast-description" }, p.description) : null),
      typeof p.action === "string" ? h(Button, { variant: "outline", size: "sm" }, p.action) : p.action || null,
      p.closeLabel ? h(Button, { variant: "ghost", size: "icon-sm", icon: "x", "aria-label": p.closeLabel }) : null,
    );
  }

  // Where toasts sit: the page's region, fixed to the bottom of the window. A live region, mounted
  // empty before its first toast.
  function ToastRegion(p) {
    return h(
      "div",
      { className: cx("nl-toast-region", p.className), style: p.style, role: "region", "aria-live": "polite", "aria-label": p.label },
      p.children,
    );
  }

  function Skeleton(p) {
    return h("div", { className: cx("nl-skeleton", p.className), style: p.style, "aria-hidden": "true" });
  }

  // The widths repeated skeleton items take in turn, in characters.
  var SKELETON_WIDTHS = [9, 7, 11, 6, 8];

  function SkeletonText(p) {
    var lines = p.lines || 1;
    var width = p.index != null ? SKELETON_WIDTHS[p.index % SKELETON_WIDTHS.length] : p.width == null ? 10 : p.width;
    var last = typeof width === "number" ? width + "ch" : width;
    var bars = [];
    for (var i = 0; i < lines; i++) bars.push(h("span", { key: i, className: "nl-sk-line", style: { width: i === lines - 1 ? last : "100%" } }));
    return lines > 1 ? h("span", { className: "nl-sk-lines", "aria-hidden": "true" }, bars) : h("span", { className: "nl-sk-line", style: { width: last }, "aria-hidden": "true" });
  }

  function SkeletonCount() {
    return h("span", { className: "nl-sk-count", "aria-hidden": "true" });
  }

  function Spinner(p) {
    return h(
      "span",
      { className: "nl-spinner", role: p.label ? "status" : undefined },
      h(Icon, { name: "loader-circle", size: p.size || 16, className: "nl-spin" }),
      p.label ? h("span", { className: "nl-visually-hidden" }, p.label) : null,
    );
  }

  function Breadcrumbs(p) {
    var items = p.items || [];
    return h(
      "nav",
      { "aria-label": p.label, className: "nl-breadcrumbs" },
      h(
        "ol",
        null,
        items.map(function (it, i) {
          var last = i === items.length - 1;
          return h(
            "li",
            { key: i },
            last ? h("span", { "aria-current": "page", className: "nl-crumb-current" }, it.label) : h("a", { href: it.href || "#", className: "nl-crumb-link" }, it.label),
            last ? null : h(Icon, { name: "chevron-right", size: 14, className: "nl-crumb-sep" }),
          );
        }),
      ),
    );
  }

  function Pagination(p) {
    var pages = p.pages || [];
    return h(
      "nav",
      { "aria-label": p.label, className: "nl-pagination" },
      h(
        "ul",
        null,
        h("li", null, h("a", { href: "#", className: "nl-btn nl-btn--ghost nl-btn--size-sm", "aria-label": p.previous.label }, h(Icon, { name: "chevron-left" }), h("span", { className: "nl-btn-label" }, p.previous.text))),
        pages.map(function (n, i) {
          if (n === "…") return h("li", { key: "gap" + i, className: "nl-page-gap figure", "aria-hidden": "true" }, "…");
          var on = n === p.current;
          return h(
            "li",
            { key: n },
            h("a", { href: "#", className: cx("nl-page figure", on && "is-current"), "aria-current": on ? "page" : undefined }, n),
          );
        }),
        h("li", null, h("a", { href: "#", className: "nl-btn nl-btn--ghost nl-btn--size-sm", "aria-label": p.next.label }, h("span", { className: "nl-btn-label" }, p.next.text), h(Icon, { name: "chevron-right" }))),
      ),
    );
  }

  // Price: Magento's formatted strings, shown as given. The storefront never computes a price.
  function Price(p) {
    var size = p.size || "md";
    return h(
      "p",
      { className: cx("nl-price", "nl-price--" + size, p.className) },
      p.prefix ? h("span", { className: "nl-price-prefix" }, p.prefix + " ") : null,
      h("span", { className: cx("nl-price-final", p.regular && "is-sale") }, p.saleLabel && p.regular ? h("span", { className: "nl-visually-hidden" }, p.saleLabel + " ") : null, p.price),
      p.regular
        ? h("s", { className: "nl-price-regular" }, h("span", { className: "nl-visually-hidden" }, (p.regularLabel || "Regular price") + " "), p.regular)
        : null,
      p.discount ? h(Badge, { variant: "default", className: "nl-price-discount" }, p.discount) : null,
    );
  }

  var STOCK = {
    in: { icon: "circle-check", variant: "success" },
    low: { icon: "triangle-alert", variant: "warning" },
    out: { icon: "circle-x", variant: "outline" },
    backorder: { icon: "clock", variant: "secondary" },
  };

  function StockBadge(p) {
    var s = STOCK[p.status] || STOCK.in;
    return h(Badge, { variant: s.variant, icon: s.icon, className: "nl-stock" }, p.label);
  }

  function QuantityStepper(p) {
    var s = useState(p.defaultValue || 1);
    var min = p.min == null ? 1 : p.min;
    var max = p.max == null ? 99 : p.max;
    return h(
      "div",
      { className: "nl-stepper", role: "group", "aria-label": p.label },
      h(Button, {
        variant: "ghost",
        size: "icon",
        icon: "minus",
        "aria-label": p.decreaseLabel,
        disabled: s[0] <= min,
        onClick: function () {
          s[1](Math.max(min, s[0] - 1));
        },
      }),
      h("input", {
        className: "nl-stepper-value figure",
        inputMode: "numeric",
        value: s[0],
        "aria-label": p.label,
        onChange: function (e) {
          var n = parseInt(e.target.value, 10);
          if (!isNaN(n)) s[1](Math.min(max, Math.max(min, n)));
        },
      }),
      h(Button, {
        variant: "ghost",
        size: "icon",
        icon: "plus",
        "aria-label": p.increaseLabel,
        disabled: s[0] >= max,
        onClick: function () {
          s[1](Math.min(max, s[0] + 1));
        },
      }),
    );
  }

  function SpecTable(p) {
    return h(
      "table",
      { className: "nl-spec" },
      p.caption ? h("caption", { className: "nl-spec-caption heading" }, p.caption) : null,
      h(
        "tbody",
        null,
        (p.rows || []).map(function (r, i) {
          return h("tr", { key: i }, h("th", { scope: "row" }, r.label), h("td", { className: r.figure ? "figure" : undefined }, r.value));
        }),
      ),
    );
  }

  function ImageSlot(p) {
    return h(
      "div",
      { className: "nl-img" },
      p.badge || null,
      h("span", { className: "nl-img-caption figure" }, p.caption || "4:5"),
    );
  }

  function ProductCard(p) {
    var sw = p.swatches || [];
    return h(
      "article",
      { className: "nl-card" },
      h(ImageSlot, { badge: p.badge ? h("span", { className: "nl-card-badge" }, p.badge) : null, caption: p.imageCaption }),
      h(
        "div",
        { className: "nl-card-body" },
        sw.length
          ? h(
              "ul",
              { className: "nl-swatches", "aria-label": p.swatchesLabel },
              sw.map(function (c) {
                return h("li", { key: c.name, className: "nl-swatch", title: c.name }, h("span", { style: { background: c.colour } }), h("span", { className: "nl-visually-hidden" }, c.name));
              }),
              p.moreSwatches ? h("li", { className: "nl-swatch-more figure" }, p.moreSwatches) : null,
            )
          : null,
        h("h3", { className: "nl-card-name" }, h("a", { href: p.href || "#" }, p.name)),
        p.attributes && p.attributes.length ? h("p", { className: "nl-card-attrs" }, p.attributes.join(" · ")) : null,
        h("div", { className: "nl-card-foot" }, h(Price, p.price), p.stock ? h(StockBadge, p.stock) : null),
      ),
    );
  }

  function ProductCardSkeleton() {
    return h(
      "div",
      { className: "nl-card nl-card--skeleton", "aria-hidden": "true" },
      h(Skeleton, { className: "nl-img" }),
      h(
        "div",
        { className: "nl-card-body" },
        h(Skeleton, { style: { height: 12, width: 72 } }),
        h(Skeleton, { style: { height: 14, width: "90%" } }),
        h(Skeleton, { style: { height: 14, width: "60%" } }),
        h(Skeleton, { style: { height: 12, width: "70%" } }),
        h("div", { className: "nl-card-foot" }, h(Skeleton, { style: { height: 20, width: 80 } }), h(Skeleton, { style: { height: 20, width: 72 } })),
      ),
    );
  }

  window.NorthLoom = Object.assign(window.NorthLoom || {}, {
    Wordmark: Wordmark,
    Button: Button,
    Badge: Badge,
    Field: Field,
    Input: Input,
    Select: Select,
    Checkbox: Checkbox,
    RadioGroup: RadioGroup,
    Switch: Switch,
    Chip: Chip,
    FilterChip: FilterChip,
    Tabs: Tabs,
    Accordion: Accordion,
    Tooltip: Tooltip,
    Dialog: Dialog,
    Toast: Toast,
    ToastRegion: ToastRegion,
    Skeleton: Skeleton,
    SkeletonText: SkeletonText,
    SkeletonCount: SkeletonCount,
    Spinner: Spinner,
    Breadcrumbs: Breadcrumbs,
    Pagination: Pagination,
    Price: Price,
    StockBadge: StockBadge,
    QuantityStepper: QuantityStepper,
    SpecTable: SpecTable,
    ProductCard: ProductCard,
    ProductCardSkeleton: ProductCardSkeleton,
    Schemes: Schemes,
    Icon: Icon,
  });
})();
