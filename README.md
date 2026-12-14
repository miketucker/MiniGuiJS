<div align="center">

# MiniGuiJS

**A small, dependency-free control panel for creative coding, with an LFO on every slider.**

![version](https://img.shields.io/badge/version-1.0.1-111) ![size](https://img.shields.io/badge/dependencies-none-111) ![types](https://img.shields.io/badge/types-included-111)

**[Live demo](https://miketucker.github.io/MiniGuiJS/)**

<img src="docs/demo.gif" alt="The MiniGuiJS example: a spirograph drawn by evenly spaced dots with fading trails, while LFOs swing its pen, size, spin and colour shift; each swing is drawn on its slider as a white pill" width="800">

</div>

MiniGuiJS gives a sketch or simulation a quiet, translucent panel of controls. You can bind it straight to an object, as you would with dat.GUI, or describe controls by key and react to changes. Any slider can be set swinging on its own with a built-in LFO, and the swing is drawn on the slider itself.

## Features

- **dat.GUI-style binding:** `gui.add(object, "property", min, max, step)` picks the right control from the value.
- **Controls:** sliders, number boxes (type, arrow keys, or drag the label), switches, choices (buttons, or a drop-down when there are many), text fields, colour pickers and buttons.
- **Type a value:** click any slider's or colour's readout to type an exact value; Enter commits it (kept within the slider's range and step), Escape or clicking away cancels.
- **LFOs:** every slider has an optional LFO with Sine, Triangle, Saw, Square and smooth-random waves, a rate of 0.02–4 Hz and a depth. A band on the track shows the range it sweeps, and a dot shows the value now.
- **Folders** that open and close, and flat group headings.
- **Chainable controllers:** `.name()`, `.min()`, `.max()`, `.step()`, `.onChange()`, `.onFinishChange()`, `.listen()`, `.updateDisplay()`, `.disable()`, `.remove()`.
- **Presets:** `save()` and `load()` plain JSON, and `remember` keeps values and LFO settings in localStorage.
- **Header tools and footer actions:** icon buttons (pause, save, print…) and text actions with keyboard hints.
- **Keyboard:** H hides the panel; the collapse button folds it to its header.
- **Themable** with CSS custom properties, accessible (labels, radio groups, switches, ARIA states), hidden when printing.
- **Tiny:** one script and one stylesheet, with no build step and no dependencies. TypeScript types are included.

## Quick start

```html
<link rel="stylesheet" href="minigui.css">
<script src="minigui.js"></script>
<script>
  const params = { speed: 0.5, count: 12, color: "#ff3366", wireframe: false, shape: "circle", reset() {} };

  const gui = new MiniGui({ title: "Scene" });
  gui.add(params, "speed", 0, 1, 0.01);           // slider, with an LFO button
  gui.add(params, "count");                       // number box
  gui.add(params, "wireframe");                   // switch
  gui.add(params, "shape", ["circle", "square"]); // choice
  gui.addColor(params, "color");                  // colour picker
  gui.add(params, "reset");                       // button

  const more = gui.addFolder("More");
  more.add(params, "speed", 0, 10).name("Fast speed").onChange(v => console.log(v));
</script>
```

Open `example/index.html`, or the [live demo](https://miketucker.github.io/MiniGuiJS/), to see every control at work.

## Install

**From a CDN**, with no install:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/miketucker/MiniGuiJS@v1.0.1/minigui.css">
<script src="https://cdn.jsdelivr.net/gh/miketucker/MiniGuiJS@v1.0.1/minigui.js"></script>
```

**With npm, from GitHub Packages.** Tell npm where the `@miketucker` scope lives by adding this line to your project's `.npmrc`. GitHub Packages asks for a token with `read:packages` even for public packages:

```
@miketucker:registry=https://npm.pkg.github.com
```

```sh
npm install @miketucker/minigui-js
```

**Or straight from the repository**, with no registry setup: `npm install github:miketucker/MiniGuiJS`.

Then `const MiniGui = require("@miketucker/minigui-js")` (or `import MiniGui from ...` with a bundler), and include `minigui.css`.

### Describing controls by key

When you would rather not keep a parameters object, describe each control and handle changes in one place:

```js
const gui = new MiniGui({
  title: "Wind",
  onChange(key, value, info) { scene.set(key, value); } // info.live is true for LFO updates
});
gui.group("Wind");
gui.range({ key: "strength", label: "Strength", min: 0, max: 1, step: 0.01, value: 0.2 });
gui.choice({ key: "mode", label: "Mode", value: "pull", options: [{ label: "Pull", value: "pull" }, { label: "Cut", value: "cut" }] });
gui.text({ key: "title", value: "Hello" });
gui.tool({ icon: "pause", label: "Pause", onClick: tool => tool.setIcon("play", "Play").setPressed(true) });
gui.action({ label: "Reset", primary: true, onClick: reset });
gui.hint("R", "Press R to reset");
```

## API

### `new MiniGui(options)`

| Option | Default | |
| --- | --- | --- |
| `title` | `"Controls"` | Heading in the header. |
| `parent` | `document.body` | Where the panel goes. |
| `position` | `"top-right"` | `top-right`, `top-left`, `bottom-right`, `bottom-left`, or `"none"` to sit in the page flow. |
| `width` | `264` | Panel width in pixels. |
| `collapsed` | `false` | Start folded to the header. |
| `collapsible` | `true` | Show the collapse button. |
| `hideKey` | `"h"` | Key that hides and shows the panel; `false` for none. |
| `remember` | | Keep values and LFO settings in localStorage under this name. |
| `idPrefix` | `"mg-"` | Each input's id is this plus its key. |
| `onChange(key, value, info)` | | Every change, including each LFO step (`info.live`). |
| `onFinishChange(key, value)` | | A change is complete: slider released, text committed. |
| `onToggle(collapsed)` | | The panel was collapsed, opened, hidden or shown. |

### Adding controls

These work on the panel and on any folder.

| Method | Makes |
| --- | --- |
| `add(object, property, min?, max?, step?)` | A slider when min and max are given, else a number box; a switch for a boolean; a text field for a string; a button for a function. |
| `add(object, property, options)` | A choice, from an array or a `{ label: value }` object. |
| `addColor(object, property)` | A colour picker. The object keeps its own form: `"#rrggbb"`, `[r, g, b]` or `{ r, g, b }`. |
| `addFolder(title, { closed })` | A folder with all the same methods. |
| `group(label)` | A flat section heading. |
| `range(spec)` | A slider: `{ key, label, min, max, step, value, format(value, values), off, lfo, tip }`. |
| `number(spec)` | A number box: `{ key, label, value, min, max, step }`. |
| `choice(spec)` | A choice: `{ key, label, value, options, list }`. More than four options make a drop-down. |
| `toggle(spec)` | A switch. |
| `text(spec)` | A text field. With `block: true` (or no label) it spans the panel in larger type. |
| `color(spec)` | A colour picker. |
| `button({ label, onClick })` | A button. |

Any spec can also take `object` and `property` to bind, and `onChange` / `onFinishChange`.

### Controllers

Every add method returns a chainable controller:

```js
gui.add(params, "size", 1, 100)
  .name("Size")
  .step(1)
  .onChange(value => redraw())
  .onFinishChange(value => save())
  .listen();          // follow changes the program makes to params.size

controller.setValue(10);   controller.getValue();   controller.value = 10;
controller.disable();      controller.enable();     controller.updateDisplay();
controller.remove();
controller.lfo.shape = "sine";  controller.lfo.rate = 0.5;  controller.lfo.depth = 0.4; // sliders only
```

### The panel

| Method | |
| --- | --- |
| `get(key)`, `set(key, value, { silent })` | Read or change a value by key. |
| `reset()` | Starting values back, LFOs off. |
| `save()`, `load(state)` | Values and LFO settings as plain JSON. |
| `forget()` | Clear what `remember` stored. |
| `restored` | True when `remember` brought back saved settings, so a page can set its own defaults only for first visits. |
| `tool({ icon, label, onClick })` | An icon button in the header. Icons: `pause`, `play`, `save`, `print`, `reset`, `wave`, or your own SVG. |
| `action({ label, primary, onClick })` | A text button in the footer. |
| `hint(key, title)` | A keyboard hint in the footer. |
| `title(text)`, `collapse(bool)`, `hide()`, `show()`, `refresh()`, `destroy()` | |
| `lfoPaused` | Set true to stop every LFO's clock, for example while your animation is paused. |

### Theming

```css
.minigui {
  --mg-ink: #1d1d1b;                     /* text, lines and thumbs */
  --mg-panel: rgba(255, 255, 255, .7);   /* background */
  --mg-bg: #fff;                         /* behind the LFO dot */
  --mg-width: 300px;
  --mg-font: "IBM Plex Mono", monospace;
}
```

## Compared with dat.GUI

| | dat.GUI | MiniGuiJS |
| --- | --- | --- |
| Bind to an object with `add()` / `addColor()` | ✓ | ✓ |
| Sliders, number boxes, booleans, text, options, functions, colours | ✓ | ✓ |
| Folders | ✓ | ✓ |
| `name`, `min`, `max`, `step`, `onChange`, `onFinishChange`, `listen`, `updateDisplay`, `remove` | ✓ | ✓ |
| Disable and enable a control | | ✓ |
| Save and load presets | ✓ (`remember`) | ✓ (`save` / `load` / `remember`) |
| Hide with H, collapse | ✓ | ✓ |
| LFO on any slider, drawn on the track | | ✓ |
| Header tools, footer actions, key hints | | ✓ |
| Themed with CSS variables, accessible markup | | ✓ |
| TypeScript types | | ✓ |
| HSV colour picker drawn by the library | ✓ | Uses the system picker |
| Named preset menu in the panel | ✓ | Build one with `choice` + `load` |

## Author

Mike Tucker · [mike-tucker.com](http://mike-tucker.com)
