/*!
 * MiniGuiJS 1.0.0: a small, dependency-free control panel for creative coding.
 *
 * Bind controls straight to an object, like dat.GUI:
 *
 *   const params = { speed: 0.5, count: 12, color: "#ff3366", wireframe: false, shape: "circle", reset() {} };
 *   const gui = new MiniGui({ title: "Scene" });
 *   gui.add(params, "speed", 0, 1, 0.01);          // slider, with an optional LFO
 *   gui.add(params, "count");                      // number box: type, arrow keys, or drag the label
 *   gui.add(params, "wireframe");                  // switch
 *   gui.add(params, "shape", ["circle", "square"]); // choice (a drop-down when there are many)
 *   gui.addColor(params, "color");                 // colour picker
 *   gui.add(params, "reset");                      // button
 *   const folder = gui.addFolder("More");          // nested, collapsible
 *
 * Or describe controls by key and react to changes:
 *
 *   gui.range({ key: "wind", label: "Wind", min: 0, max: 1, step: 0.01, value: 0.2, onChange: v => ... });
 */
(function(root, factory){
	if (typeof module === "object" && module.exports) module.exports = factory();
	else root.MiniGui = factory();
})(typeof self !== "undefined" ? self : this, function(){
	"use strict";

	var ICONS = {
		pause: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 2v8M8.5 2v8"/></svg>',
		play: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 2.2v7.6L9.8 6z"/></svg>',
		save: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.5v6.5M3.3 5.5 6 8.2l2.7-2.7M2 10.5h8"/></svg>',
		print: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 4.5V1.5h5v3M3.5 9H2a.5.5 0 0 1-.5-.5v-3.5a.5.5 0 0 1 .5-.5h8a.5.5 0 0 1 .5.5v3.5a.5.5 0 0 1-.5.5H8.5M3.5 7.5h5v3h-5z"/></svg>',
		reset: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6a3.5 3.5 0 1 0 1-2.5M2.5 1.5v2.5H5"/></svg>',
		wave: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 6c1.2-4 2.8-4 4 0s2.8 4 4 0 1.6-2 2-2"/></svg>',
		caret: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 3 7.5 6l-3 3"/></svg>'
	};

	var WAVES = [
		["off", "Off", "No LFO"], ["sine", "Sin", "Sine"], ["triangle", "Tri", "Triangle"],
		["saw", "Saw", "Sawtooth"], ["square", "Sqr", "Square"], ["noise", "Rnd", "Smooth random"]
	];
	var LFO_DEFAULTS = { shape: "off", rate: 0.25, depth: 0.3 };
	/** Choices with more options than this become a drop-down list. */
	var MAX_BUTTONS = 4;

	function element(tag, className, text) {
		var node = document.createElement(tag);
		if (className) node.className = className;
		if (text != null) node.textContent = text;
		return node;
	}

	function decimals(step) {
		return (String(step).split(".")[1] || "").length;
	}

	function clamp(value, min, max) {
		return Math.max(min, Math.min(max, value));
	}

	/**
	 * Lets a value readout be typed into: clicking it (or Enter while it has focus) swaps it for a
	 * text field holding the current value. Enter hands the text to accept, which commits it and
	 * returns false if the text is not a usable value; Escape or clicking away puts the readout back
	 * unchanged.
	 * @param {HTMLElement} output the readout
	 * @param {function(): string} current text to start the field with
	 * @param {function(string): boolean} accept
	 */
	function editable(output, current, accept) {
		output.classList.add("minigui__value--editable");
		output.tabIndex = 0;
		output.title = "Click to type a value";
		var field = null;
		function close() {
			if (!field) return;
			var f = field;
			field = null;
			f.remove();
			output.hidden = false;
		}
		function open(event) {
			if (event) {
				// The readout sits in a label: keep the click from reaching the label's slider.
				event.preventDefault();
				event.stopPropagation();
			}
			if (field || output.closest(".minigui__row--disabled")) return;
			field = element("input", "minigui__number minigui__edit");
			field.type = "text";
			field.inputMode = "decimal";
			field.value = current();
			field.setAttribute("aria-label", "Value");
			field.addEventListener("keydown", function(e){
				e.stopPropagation();
				if (e.key === "Enter") {
					e.preventDefault();
					if (accept(field.value.trim())) {
						close();
						output.focus();
					} else {
						field.classList.add("minigui__edit--invalid");
						field.select();
					}
				} else if (e.key === "Escape") {
					e.preventDefault();
					close();
					output.focus();
				} else {
					field.classList.remove("minigui__edit--invalid");
				}
			});
			field.addEventListener("blur", close);
			field.addEventListener("click", function(e){ e.preventDefault(); e.stopPropagation(); });
			output.hidden = true;
			output.parentNode.insertBefore(field, output.nextSibling);
			field.focus();
			field.select();
		}
		output.addEventListener("click", open);
		output.addEventListener("keydown", function(e){
			if (e.key === "Enter" || e.key === " ") open(e);
		});
	}

	function typing(target) {
		return /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) && target.type !== "range" || target.isContentEditable;
	}

	/** Smooth random noise from -1 to 1. */
	function noise(seed, x) {
		var i = Math.floor(x);
		var f = x - i;
		var random = function(n){ var v = Math.sin((n + seed) * 127.1) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
		var t = f * f * (3 - 2 * f);
		return random(i) * (1 - t) + random(i + 1) * t;
	}

	/** An LFO's wave at a time in seconds, from -1 to 1. */
	function wave(lfo, time) {
		var cycle = time * lfo.rate + lfo.phase;
		var f = cycle - Math.floor(cycle);
		switch (lfo.shape) {
			case "sine": return Math.sin(cycle * Math.PI * 2);
			case "triangle": return 1 - 4 * Math.abs(f - 0.5);
			case "saw": return f * 2 - 1;
			case "square": return f < 0.5 ? 1 : -1;
			case "noise": return noise(lfo.seed, cycle * 2);
		}
		return 0;
	}

	// Colours: controls work in "#rrggbb"; bound objects keep the form they started in
	// (a hex string, an [r, g, b] array of 0 to 255, or an { r, g, b } object).
	var Color = {
		toHex: function(value) {
			if (typeof value === "string") {
				var short = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(value);
				if (short) return "#" + short[1] + short[1] + short[2] + short[2] + short[3] + short[3];
				if (/^#?[0-9a-f]{6}$/i.test(value)) return (value[0] === "#" ? value : "#" + value).toLowerCase();
				var rgb = /rgba?\(([^)]+)\)/i.exec(value);
				if (rgb) return Color.toHex(rgb[1].split(",").slice(0, 3).map(Number));
				return "#000000";
			}
			var channels = Array.isArray(value) ? value : [value.r, value.g, value.b];
			return "#" + channels.map(function(c){ return ("0" + clamp(Math.round(c), 0, 255).toString(16)).slice(-2); }).join("");
		},
		toChannels: function(hex) {
			var n = parseInt(hex.slice(1), 16);
			return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
		},
		/** The hex value in the same form as an example value. */
		like: function(hex, example) {
			if (typeof example === "string") return /^#?[0-9a-f]{3}$/i.test(example) || example[0] === "#" ? hex : hex.slice(1);
			var c = Color.toChannels(hex);
			if (Array.isArray(example)) return c;
			return { r: c[0], g: c[1], b: c[2] };
		}
	};

	/**
	 * Methods shared by the panel and its folders: everything that adds controls.
	 * `this.content` is where rows go; `this.root` is the panel that owns all controls.
	 */
	var Container = {
		/** Adds a flat section heading. */
		group: function(label) {
			this.content.appendChild(element("h2", "minigui__group", label));
			return this;
		},

		/** Adds a nested folder that opens and closes. It has every method for adding controls. */
		addFolder: function(title, options) {
			return new Folder(this, title, options || {});
		},

		/**
		 * Binds a control to object[property], choosing the kind from its value, like dat.GUI:
		 * a number with min and max is a slider, a number alone a number box, a boolean a switch,
		 * a string a text field, a function a button; an array or { label: value } object of
		 * options makes a choice.
		 */
		add: function(object, property, a, b, c) {
			var value = object[property];
			var spec = { object: object, property: property, key: property, label: property };
			if (a !== null && typeof a === "object") {
				spec.options = Array.isArray(a) ? a : Object.keys(a).map(function(label){ return { label: label, value: a[label] }; });
				return this.choice(spec);
			}
			if (typeof value === "function") {
				return this.button({ label: property, onClick: function(){ value.call(object); }, key: property });
			}
			if (typeof value === "boolean") return this.toggle(spec);
			if (typeof value === "number") {
				spec.min = a;
				spec.max = b;
				spec.step = c;
				return typeof a === "number" && typeof b === "number" ? this.range(spec) : this.number(spec);
			}
			return this.text(spec);
		},

		/** Binds a colour picker to object[property] (a hex string, [r, g, b] array or { r, g, b } object). */
		addColor: function(object, property) {
			return this.color({ object: object, property: property, key: property, label: property });
		},

		/**
		 * A slider. Unless lfo is false, a wave button opens a submenu that swings the value around
		 * the slider's setting; the track shows the range it sweeps and a hollow dot the value now.
		 * @param {object} spec { key, label, min, max, step, value, tip, format(value, values), off, lfo, onChange, onFinishChange }
		 */
		range: function(spec) {
			var root = this.root;
			var control = root.register(spec, "range");
			var row = control.row = element("label", "minigui__row");
			var id = root.idPrefix + control.key;
			row.htmlFor = id;
			row.title = spec.tip || "";
			control.labelElement = row.appendChild(element("span", "minigui__label", spec.label || control.key));
			var input = control.input = element("input");
			input.type = "range";
			input.id = id;
			input.setAttribute("aria-label", spec.label || control.key);
			var slot = element("div", "minigui__slot");
			slot.appendChild(element("span", "minigui__band"));
			slot.appendChild(input);
			slot.appendChild(element("span", "minigui__dot"));
			var output = control.output = element("output", "minigui__value");
			row.appendChild(slot);
			row.appendChild(output);
			this.content.appendChild(row);

			control.share = function(value){ return clamp((value - spec.min) / ((spec.max - spec.min) || 1), 0, 1); };
			control.limits = function(){
				input.min = spec.min;
				input.max = spec.max;
				input.step = spec.step == null ? "any" : spec.step;
			};
			control.limits();
			control.text = function(value){
				if (spec.format) return spec.format(value, root.values);
				if (spec.off && value === spec.min) return "off";
				var places = spec.step == null ? 3 : decimals(spec.step);
				return String(Number(Number(value).toFixed(places)));
			};
			control.show = function(value){
				input.value = value;
				input.style.setProperty("--fill", control.share(value) * 100 + "%");
				if (!control.lfo || !control.lfo.live) output.textContent = control.text(value);
			};
			control.show(control.value());
			input.addEventListener("input", function(){ root.commit(control, Number(input.value)); });
			input.addEventListener("change", function(){ root.finish(control); });
			// Click the readout to type a value: kept within min and max and snapped to the step.
			editable(output, function(){
				var places = spec.step == null ? 3 : decimals(spec.step);
				return String(Number(Number(control.value()).toFixed(places)));
			}, function(text){
				var value = spec.off && /^off$/i.test(text) ? spec.min : parseFloat(text);
				if (!Number.isFinite(value)) return false;
				value = clamp(value, spec.min, spec.max);
				if (spec.step) value = Number((spec.min + Math.round((value - spec.min) / spec.step) * spec.step).toFixed(decimals(spec.step)));
				root.commit(control, value);
				root.finish(control);
				control.show(control.value());
				return true;
			});

			if (spec.lfo === false) row.classList.add("minigui__row--plain");
			else root.addLfo(control, slot);
			this.place(control);
			return control.api;
		},

		/**
		 * A number box without a slider: type a value, use the arrow keys (Shift for ten steps),
		 * or drag the label sideways to scrub it.
		 * @param {object} spec { key, label, value, min, max, step, tip, onChange, onFinishChange }
		 */
		number: function(spec) {
			var root = this.root;
			var control = root.register(spec, "number");
			var row = control.row = element("label", "minigui__row minigui__row--wide");
			var input = control.input = element("input", "minigui__number");
			input.type = "text";
			input.inputMode = "decimal";
			input.id = root.idPrefix + control.key;
			row.htmlFor = input.id;
			row.title = spec.tip || "";
			var label = control.labelElement = row.appendChild(element("span", "minigui__label minigui__label--scrub", spec.label || control.key));
			row.appendChild(input);
			this.content.appendChild(row);

			var step = function(){ return spec.step || (spec.min != null && spec.max != null ? (spec.max - spec.min) / 100 : 0.1); };
			var fit = function(value){
				if (spec.min != null) value = Math.max(spec.min, value);
				if (spec.max != null) value = Math.min(spec.max, value);
				if (spec.step) value = Math.round(value / spec.step) * spec.step;
				return Number(value.toFixed(Math.max(decimals(step()), 0) + 2));
			};
			control.limits = function(){};
			control.show = function(value){
				if (document.activeElement !== input) input.value = String(Number(Number(value).toFixed(decimals(step()) || 3)));
			};
			control.show(control.value());
			var take = function(){
				var value = parseFloat(input.value);
				if (Number.isFinite(value)) root.commit(control, fit(value));
				control.show(control.value());
			};
			input.addEventListener("change", function(){ take(); root.finish(control); });
			input.addEventListener("keydown", function(event){
				if (event.key === "Enter") input.blur();
				if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
				event.preventDefault();
				var delta = step() * (event.shiftKey ? 10 : 1) * (event.key === "ArrowUp" ? 1 : -1);
				root.commit(control, fit(control.value() + delta));
				input.value = String(control.value());
			});
			input.addEventListener("blur", function(){ control.show(control.value()); });
			// Drag the label to scrub.
			label.addEventListener("pointerdown", function(event){
				event.preventDefault();
				label.setPointerCapture(event.pointerId);
				var startX = event.clientX;
				var startValue = control.value();
				var move = function(e){
					root.commit(control, fit(startValue + Math.round((e.clientX - startX) / 2) * step() * (e.shiftKey ? 10 : 1)));
				};
				var up = function(){
					label.removeEventListener("pointermove", move);
					label.removeEventListener("pointerup", up);
					root.finish(control);
				};
				label.addEventListener("pointermove", move);
				label.addEventListener("pointerup", up);
			});
			this.place(control);
			return control.api;
		},

		/**
		 * A choice: a row of buttons, or a drop-down list when there are more than four options
		 * (or spec.list is true).
		 * @param {object} spec { key, label, value, options: [{ label, value }] or plain values, list, tip, onChange }
		 */
		choice: function(spec) {
			var root = this.root;
			var control = root.register(spec, "choice");
			var options = spec.options.map(function(option){
				return option !== null && typeof option === "object" ? option : { label: String(option), value: option };
			});
			var list = spec.list != null ? spec.list : options.length > MAX_BUTTONS;
			var row = control.row = element(list ? "label" : "div", "minigui__row minigui__row--choice");
			row.title = spec.tip || "";
			control.labelElement = row.appendChild(element("span", "minigui__label", spec.label || control.key));
			control.limits = function(){};
			if (list) {
				var select = control.input = element("select", "minigui__select");
				select.id = root.idPrefix + control.key;
				row.htmlFor = select.id;
				options.forEach(function(option, i){
					var item = element("option", null, option.label);
					item.value = String(i);
					select.appendChild(item);
				});
				select.addEventListener("change", function(){
					root.commit(control, options[Number(select.value)].value);
					root.finish(control);
				});
				control.show = function(value){
					var index = options.findIndex(function(option){ return option.value === value; });
					select.value = String(Math.max(0, index));
				};
				row.appendChild(select);
			} else {
				var group = element("div", "minigui__options");
				group.setAttribute("role", "radiogroup");
				group.setAttribute("aria-label", spec.label || control.key);
				var buttons = options.map(function(option){
					var button = element("button", null, option.label);
					button.type = "button";
					button.setAttribute("role", "radio");
					if (option.tip) button.title = option.tip;
					button.addEventListener("click", function(){
						root.commit(control, option.value);
						root.finish(control);
					});
					group.appendChild(button);
					return button;
				});
				control.show = function(value){
					options.forEach(function(option, i){ buttons[i].setAttribute("aria-checked", String(option.value === value)); });
				};
				row.appendChild(group);
			}
			control.show(control.value());
			this.content.appendChild(row);
			this.place(control);
			return control.api;
		},

		/**
		 * An on/off switch.
		 * @param {object} spec { key, label, value, tip, onChange }
		 */
		toggle: function(spec) {
			var root = this.root;
			var control = root.register(spec, "toggle");
			var row = control.row = element("label", "minigui__row minigui__row--wide");
			row.title = spec.tip || "";
			control.labelElement = row.appendChild(element("span", "minigui__label", spec.label || control.key));
			var button = control.input = element("button", "minigui__switch");
			button.type = "button";
			button.id = root.idPrefix + control.key;
			button.setAttribute("role", "switch");
			button.setAttribute("aria-label", spec.label || control.key);
			button.addEventListener("click", function(){
				root.commit(control, !control.value());
				root.finish(control);
			});
			control.limits = function(){};
			control.show = function(value){ button.setAttribute("aria-checked", String(!!value)); };
			control.show(control.value());
			row.appendChild(button);
			this.content.appendChild(row);
			this.place(control);
			return control.api;
		},

		/**
		 * A text field. With block (or without a label) it spans the panel in larger type,
		 * and the label is only read out by screen readers.
		 * @param {object} spec { key, label, value, block, placeholder, maxLength, tip, onChange, onFinishChange }
		 */
		text: function(spec) {
			var root = this.root;
			var control = root.register(spec, "text");
			var input = control.input = element("input", "minigui__text");
			input.type = "text";
			input.id = root.idPrefix + control.key;
			input.spellcheck = false;
			input.maxLength = spec.maxLength || 200;
			if (spec.placeholder) input.placeholder = spec.placeholder;
			input.setAttribute("aria-label", spec.label || control.key);
			input.addEventListener("input", function(){ root.commit(control, input.value); });
			input.addEventListener("change", function(){ root.finish(control); });
			input.addEventListener("keydown", function(event){ if (event.key === "Enter") input.blur(); });
			control.limits = function(){};
			control.show = function(value){ if (input.value !== String(value)) input.value = value; };
			control.show(control.value());
			if (spec.label && !spec.block) {
				var row = control.row = element("label", "minigui__row minigui__row--wide");
				row.htmlFor = input.id;
				row.title = spec.tip || "";
				control.labelElement = row.appendChild(element("span", "minigui__label", spec.label));
				row.appendChild(input);
				this.content.appendChild(row);
			} else {
				control.row = input;
				input.classList.add("minigui__text--block");
				this.content.appendChild(input);
			}
			this.place(control);
			return control.api;
		},

		/**
		 * A colour swatch that opens the system colour picker, with its hex value beside it.
		 * @param {object} spec { key, label, value, tip, onChange, onFinishChange }
		 */
		color: function(spec) {
			var root = this.root;
			var control = root.register(spec, "color");
			var row = control.row = element("label", "minigui__row minigui__row--wide");
			var input = control.input = element("input", "minigui__color");
			input.type = "color";
			input.id = root.idPrefix + control.key;
			row.htmlFor = input.id;
			row.title = spec.tip || "";
			control.labelElement = row.appendChild(element("span", "minigui__label", spec.label || control.key));
			var field = element("span", "minigui__color-field");
			var output = element("output", "minigui__value");
			field.appendChild(input);
			field.appendChild(output);
			row.appendChild(field);
			control.limits = function(){};
			control.show = function(value){
				var hex = Color.toHex(value);
				input.value = hex;
				output.textContent = hex;
			};
			control.show(control.value());
			input.addEventListener("input", function(){ root.commit(control, input.value); });
			input.addEventListener("change", function(){ root.finish(control); });
			// Click the hex readout to type a colour.
			editable(output, function(){ return Color.toHex(control.value()); }, function(text){
				var hex = text.charAt(0) === "#" ? text : "#" + text;
				if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return false;
				if (hex.length === 4) hex = "#" + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2) + hex.charAt(3) + hex.charAt(3);
				root.commit(control, hex.toLowerCase());
				root.finish(control);
				control.show(control.value());
				return true;
			});
			this.content.appendChild(row);
			this.place(control);
			return control.api;
		},

		/**
		 * A button that runs a function.
		 * @param {object} spec { label, onClick, tip }
		 */
		button: function(spec) {
			var root = this.root;
			var control = root.register({ key: spec.key || spec.label, label: spec.label, value: spec.onClick, tip: spec.tip, lfo: false }, "button");
			var button = control.row = control.input = element("button", "minigui__button", spec.label);
			button.type = "button";
			if (spec.tip) button.title = spec.tip;
			button.addEventListener("click", function(){ if (spec.onClick) spec.onClick(); });
			control.labelElement = button;
			control.limits = function(){};
			control.show = function(){};
			this.content.appendChild(button);
			this.place(control);
			return control.api;
		},

		// Records where a control sits, so it can be removed with its folder.
		place: function(control) {
			control.container = this;
		}
	};

	/**
	 * The panel.
	 * @param {object} [options]
	 * @param {string} [options.title="Controls"] Heading in the header.
	 * @param {Element} [options.parent=document.body] Where the panel goes.
	 * @param {string} [options.position="top-right"] top-right, top-left, bottom-right, bottom-left, or "none" to sit in the page flow.
	 * @param {number} [options.width] Width in pixels (default 264, or --mg-width in CSS).
	 * @param {string} [options.idPrefix="mg-"] Each input's id is this plus its key.
	 * @param {boolean} [options.collapsed=false] Start collapsed to the header.
	 * @param {boolean} [options.collapsible=true] Show the collapse button.
	 * @param {string|false} [options.hideKey="h"] Key that hides and shows the whole panel; false for none.
	 * @param {string} [options.remember] Save values (and LFO settings) in localStorage under this name, and restore them next time.
	 * @param {function} [options.onChange] Called as (key, value, info) for every change; info.live is true for LFO updates.
	 * @param {function} [options.onFinishChange] Called as (key, value) when a change is complete (slider released, text committed).
	 * @param {function} [options.onToggle] Called with true when the panel collapses, false when it opens.
	 */
	function MiniGui(options) {
		options = options || {};
		var gui = this;
		this.root = this;
		this.options = options;
		this.values = {};
		this.controls = [];
		this.idPrefix = options.idPrefix == null ? "mg-" : options.idPrefix;
		/** While true, LFO clocks stand still (for example while the scene they drive is paused). */
		this.lfoPaused = false;
		this.lfoTime = 0;
		this.stored = null;
		if (options.remember) {
			try { this.stored = JSON.parse(localStorage.getItem(options.remember) || "null"); } catch (error) { this.stored = null; }
		}
		/** True when values were brought back from options.remember. */
		this.restored = !!this.stored;

		var panel = this.element = element("form", "minigui");
		panel.autocomplete = "off";
		var position = options.position || "top-right";
		if (position !== "none") panel.classList.add("minigui--fixed", "minigui--" + position);
		if (options.width) panel.style.setProperty("--mg-width", options.width + "px");
		panel.addEventListener("submit", function(event){ event.preventDefault(); });

		var header = element("header", "minigui__header");
		this.titleElement = header.appendChild(element("span", "minigui__title", options.title || "Controls"));
		this.tools = element("div", "minigui__tools");
		header.appendChild(this.tools);
		if (options.collapsible !== false) {
			var toggle = this.toggleButton = element("button", "minigui__toggle");
			toggle.type = "button";
			toggle.addEventListener("click", function(){ gui.collapse(!gui.collapsed); });
			this.tools.appendChild(toggle);
		}
		panel.appendChild(header);

		this.body = element("div", "minigui__body");
		panel.appendChild(this.body);
		this.content = element("div", "minigui__content");
		this.body.appendChild(this.content);
		this.footer = element("footer", "minigui__footer");
		this.footer.hidden = true;
		this.body.appendChild(this.footer);

		(options.parent || document.body).appendChild(panel);
		this.collapsed = false;
		this.collapse(!!options.collapsed, true);

		this.onKey = function(event){
			if (!options.hideKey && options.hideKey !== undefined) return;
			var key = options.hideKey || "h";
			if (typing(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
			if (event.key.toLowerCase() === key.toLowerCase()) gui.element.hidden ? gui.show() : gui.hide();
		};
		document.addEventListener("keydown", this.onKey);

		// One clock for every LFO, and for controls that follow their object.
		var last = performance.now();
		var tick = function(now){
			if (gui.destroyed) return;
			var seconds = Math.min(0.1, (now - last) / 1000) || 0;
			last = now;
			if (!gui.lfoPaused) gui.lfoTime += seconds;
			gui.controls.forEach(function(control){
				if (control.lfo) control.runLfo(gui.lfoTime);
				if (control.listening) control.api.updateDisplay();
			});
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	}

	MiniGui.icons = ICONS;
	MiniGui.version = "1.0.0";
	MiniGui.Color = Color;

	MiniGui.prototype = Object.assign(Object.create(Container), {
		constructor: MiniGui,

		/** Changes the heading. */
		title: function(text) {
			this.titleElement.textContent = text;
			return this;
		},

		/**
		 * A small icon button in the header, before the collapse button.
		 * @param {object} spec { icon: a name in MiniGui.icons or SVG markup, label, onClick(tool) }
		 * @returns {{ element, setIcon(icon, label), setPressed(pressed) }}
		 */
		tool: function(spec) {
			var button = element("button", "minigui__icon");
			button.type = "button";
			var tool = {
				element: button,
				setIcon: function(icon, label) {
					button.innerHTML = ICONS[icon] || icon;
					if (label) {
						button.title = label;
						button.setAttribute("aria-label", label);
					}
					return tool;
				},
				setPressed: function(pressed) {
					button.setAttribute("aria-pressed", String(!!pressed));
					return tool;
				}
			};
			tool.setIcon(spec.icon, spec.label);
			button.addEventListener("click", function(){ if (spec.onClick) spec.onClick(tool); });
			this.tools.insertBefore(button, this.toggleButton || null);
			return tool;
		},

		/**
		 * A text button in the footer.
		 * @param {object} spec { label, tip, primary, onClick }
		 */
		action: function(spec) {
			var button = element("button", spec.primary ? "minigui__primary" : null, spec.label);
			button.type = "button";
			if (spec.tip) button.title = spec.tip;
			button.addEventListener("click", function(){ if (spec.onClick) spec.onClick(); });
			this.footer.insertBefore(button, this.footer.querySelector("kbd"));
			this.footer.hidden = false;
			return button;
		},

		/** A keyboard hint at the end of the footer, such as hint("R", "Press R to reset"). */
		hint: function(key, title) {
			var kbd = element("kbd", null, key);
			if (title) kbd.title = title;
			this.footer.appendChild(kbd);
			this.footer.hidden = false;
			return kbd;
		},

		/** A control's value (an LFO's swing is not included). */
		get: function(key) {
			return this.values[key];
		},

		/** Sets a control's value; it reports the change unless options.silent is true. */
		set: function(key, value, options) {
			var control = this.find(key);
			if (!control) return this;
			if (options && options.silent) {
				this.values[key] = value;
				control.write(value);
				control.show(value);
				this.refresh();
			} else {
				this.commit(control, value);
			}
			return this;
		},

		/** Restores every control to its starting value and turns every LFO off. */
		reset: function(options) {
			var gui = this;
			this.controls.forEach(function(control){
				if (control.type === "button") return;
				if (control.lfo) control.lfo.reset();
				gui.set(control.key, control.initial, options);
			});
			return this;
		},

		/** Every value and LFO setting, as plain data for JSON. */
		save: function() {
			var state = { values: {}, lfo: {} };
			this.controls.forEach(function(control){
				if (control.type === "button") return;
				state.values[control.key] = control.value();
				if (control.lfo && control.lfo.shape !== "off") {
					state.lfo[control.key] = { shape: control.lfo.shape, rate: control.lfo.rate, depth: control.lfo.depth };
				}
			});
			return state;
		},

		/** Applies a state from save(); changes are reported unless options.silent is true. */
		load: function(state, options) {
			var gui = this;
			if (!state) return this;
			Object.keys(state.values || {}).forEach(function(key){ gui.set(key, state.values[key], options); });
			this.controls.forEach(function(control){
				if (!control.lfo) return;
				var saved = (state.lfo || {})[control.key];
				if (saved) {
					control.lfo.shape = saved.shape;
					control.lfo.rate = saved.rate;
					control.lfo.depth = saved.depth;
					control.lfo.sync();
				} else {
					control.lfo.reset();
				}
			});
			return this;
		},

		/** Forgets the values kept under options.remember. */
		forget: function() {
			if (this.options.remember) localStorage.removeItem(this.options.remember);
			return this;
		},

		/** Rewrites the readouts, for formats that depend on other values. */
		refresh: function() {
			var gui = this;
			this.controls.forEach(function(control){
				if (control.spec.format && control.output && !(control.lfo && control.lfo.live)) {
					control.output.textContent = control.text(gui.values[control.key]);
				}
			});
			return this;
		},

		/** Collapses the panel to its header (true) or opens it (false). */
		collapse: function(collapsed, quiet) {
			this.collapsed = !!collapsed;
			this.element.classList.toggle("minigui--collapsed", this.collapsed);
			if (this.toggleButton) {
				this.toggleButton.innerHTML = this.collapsed ? "+" : "&minus;";
				this.toggleButton.setAttribute("aria-expanded", String(!this.collapsed));
				this.toggleButton.setAttribute("aria-label", this.collapsed ? "Show controls" : "Hide controls");
			}
			if (!quiet && this.options.onToggle) this.options.onToggle(this.collapsed);
			return this;
		},

		/** Hides the whole panel (the hide key, H by default, brings it back). */
		hide: function() {
			this.element.hidden = true;
			if (this.options.onToggle) this.options.onToggle(true);
			return this;
		},

		show: function() {
			this.element.hidden = false;
			if (this.options.onToggle) this.options.onToggle(this.collapsed);
			return this;
		},

		/** Removes the panel, its listeners and its LFOs. */
		destroy: function() {
			this.destroyed = true;
			document.removeEventListener("keydown", this.onKey);
			this.element.remove();
		},

		// Internals.

		find: function(key) {
			for (var i = 0; i < this.controls.length; i++) if (this.controls[i].key === key) return this.controls[i];
			return null;
		},

		register: function(spec, type) {
			var gui = this;
			var key = spec.key;
			for (var n = 2; this.find(key); n++) key = spec.key + "-" + n;
			var control = { key: key, spec: spec, type: type, listening: false, handlers: [], finishers: [] };
			var bound = spec.object != null && spec.property != null;
			var initial = bound ? spec.object[spec.property] : spec.value;
			if (type === "color") {
				control.example = initial;
				initial = Color.toHex(initial);
			}
			control.initial = initial;
			// A remembered value wins over the starting one.
			var stored = this.stored && this.stored.values && Object.prototype.hasOwnProperty.call(this.stored.values, key);
			this.values[key] = stored ? this.stored.values[key] : initial;
			control.value = function(){ return gui.values[key]; };
			// Bound controls keep their object up to date (colours in the object's own form).
			control.write = function(value){
				if (!bound || type === "button") return;
				spec.object[spec.property] = type === "color" ? Color.like(value, control.example) : value;
			};
			if (stored) control.write(this.values[key]);
			control.api = this.controller(control);
			this.controls.push(control);
			if (stored && this.stored.lfo && this.stored.lfo[key]) control.pendingLfo = this.stored.lfo[key];
			return control;
		},

		/** The chainable object returned for each control, in the style of dat.GUI's controllers. */
		controller: function(control) {
			var gui = this;
			var spec = control.spec;
			var api = {
				get value() { return control.value(); },
				set value(value) { gui.set(control.key, value); },
				get element() { return control.row; },
				get key() { return control.key; },
				getValue: function(){ return control.value(); },
				setValue: function(value){ gui.set(control.key, value); return api; },
				name: function(label){
					spec.label = label;
					if (control.labelElement) control.labelElement.textContent = label;
					return api;
				},
				min: function(value){ spec.min = value; control.limits(); control.show(control.value()); return api; },
				max: function(value){ spec.max = value; control.limits(); control.show(control.value()); return api; },
				step: function(value){ spec.step = value; control.limits(); control.show(control.value()); return api; },
				onChange: function(handler){ control.handlers.push(handler); return api; },
				onFinishChange: function(handler){ control.finishers.push(handler); return api; },
				/** Keep the control in step with its object, for values the program changes itself. */
				listen: function(on){ control.listening = on !== false; return api; },
				/** Reads the bound object again and shows its value. */
				updateDisplay: function(){
					if (spec.object == null || control.type === "button") return api;
					if (control.lfo && control.lfo.live) return api;
					if (control.input && document.activeElement === control.input && control.type !== "range") return api;
					var current = spec.object[spec.property];
					if (control.type === "color") current = Color.toHex(current);
					if (current !== gui.values[control.key]) {
						gui.values[control.key] = current;
						control.show(current);
					}
					return api;
				},
				disable: function(disabled){
					var off = disabled !== false;
					if (control.row) control.row.classList.toggle("minigui__row--disabled", off);
					if (control.input) control.input.disabled = off;
					return api;
				},
				enable: function(){ return api.disable(false); },
				remove: function(){
					if (control.lfoMenu) control.lfoMenu.remove();
					if (control.row) control.row.remove();
					gui.controls.splice(gui.controls.indexOf(control), 1);
					delete gui.values[control.key];
				}
			};
			return api;
		},

		/** Stores a new value from the user, shows it and reports it. */
		commit: function(control, value) {
			this.values[control.key] = value;
			control.write(value);
			control.show(value);
			this.refresh();
			this.emit(control, value, { live: false });
			if (this.options.remember) {
				try { localStorage.setItem(this.options.remember, JSON.stringify(this.save())); } catch (error) { /* storage full or blocked */ }
			}
		},

		/** Reports that a change is complete. */
		finish: function(control) {
			var value = control.value();
			control.finishers.forEach(function(handler){ handler.call(control.api, value); });
			if (control.spec.onFinishChange) control.spec.onFinishChange(value);
			if (this.options.onFinishChange) this.options.onFinishChange(control.key, value);
		},

		emit: function(control, value, info) {
			info.control = control.api;
			control.handlers.forEach(function(handler){ handler.call(control.api, value, info); });
			if (control.spec.onChange) control.spec.onChange(value, info);
			if (this.options.onChange) this.options.onChange(control.key, value, info);
		},

		addLfo: function(control, slot) {
			var gui = this;
			var spec = control.spec;
			var row = control.row;
			var output = control.output;
			var lfo = control.lfo = {
				shape: LFO_DEFAULTS.shape, rate: LFO_DEFAULTS.rate, depth: LFO_DEFAULTS.depth,
				phase: Math.random(), seed: Math.random() * 1000, live: false
			};
			var label = spec.label || control.key;
			var button = element("button", "minigui__icon minigui__lfo-toggle");
			button.type = "button";
			button.innerHTML = ICONS.wave;
			button.title = "LFO: swing " + label + " over time";
			button.setAttribute("aria-label", button.title);
			button.setAttribute("aria-expanded", "false");
			row.appendChild(button);
			var menu = control.lfoMenu = element("div", "minigui__lfo");
			menu.hidden = true;
			row.insertAdjacentElement("afterend", menu);
			button.addEventListener("click", function(event){
				event.preventDefault();
				menu.hidden = !menu.hidden;
				button.setAttribute("aria-expanded", String(!menu.hidden));
			});

			var shapeRow = element("div", "minigui__row minigui__row--choice");
			shapeRow.appendChild(element("span", "minigui__label", "Wave"));
			var group = element("div", "minigui__options");
			group.setAttribute("role", "radiogroup");
			group.setAttribute("aria-label", label + " LFO wave");
			var shapeButtons = WAVES.map(function(shape){
				var choice = element("button", null, shape[1]);
				choice.type = "button";
				choice.setAttribute("role", "radio");
				choice.title = shape[2];
				choice.addEventListener("click", function(){ lfo.shape = shape[0]; lfo.sync(); });
				group.appendChild(choice);
				return choice;
			});
			shapeRow.appendChild(group);
			menu.appendChild(shapeRow);

			function subSlider(name, title, toSlider, fromSlider, format) {
				var subRow = element("label", "minigui__row minigui__row--plain");
				subRow.htmlFor = gui.idPrefix + control.key + "-lfo-" + name;
				subRow.appendChild(element("span", "minigui__label", title));
				var range = element("input");
				range.type = "range";
				range.id = subRow.htmlFor;
				range.min = 0;
				range.max = 1;
				range.step = 0.001;
				var readout = element("output", "minigui__value");
				subRow.appendChild(range);
				subRow.appendChild(readout);
				menu.appendChild(subRow);
				range.addEventListener("input", function(){
					lfo[name] = fromSlider(Number(range.value));
					lfo.sync();
				});
				return function(){
					range.value = toSlider(lfo[name]);
					range.style.setProperty("--fill", range.value * 100 + "%");
					readout.textContent = format(lfo[name]);
				};
			}
			// Rate runs 0.02 to 4 Hz on a logarithmic scale; depth is a share of the slider's range.
			var showRate = subSlider("rate", "Rate",
				function(hz){ return Math.log(hz / 0.02) / Math.log(200); },
				function(v){ return 0.02 * Math.pow(200, v); },
				function(hz){ return (hz < 1 ? hz.toFixed(2) : hz.toFixed(1)) + "Hz"; });
			var showDepth = subSlider("depth", "Depth",
				function(v){ return v; }, function(v){ return Math.round(v * 100) / 100; },
				function(v){ return Math.round(v * 100) + "%"; });

			lfo.sync = function(quiet){
				shapeButtons.forEach(function(choice, i){ choice.setAttribute("aria-checked", String(WAVES[i][0] === lfo.shape)); });
				showRate();
				showDepth();
				var on = lfo.shape !== "off" && lfo.depth > 0;
				button.setAttribute("aria-pressed", String(on));
				row.classList.toggle("minigui__row--lfo", on);
				if (!on && lfo.live) {
					// Back to the slider's own value.
					lfo.live = false;
					output.textContent = control.text(gui.values[control.key]);
					control.write(gui.values[control.key]);
					gui.emit(control, gui.values[control.key], { live: false });
				}
				if (gui.options.remember && !quiet) {
					try { localStorage.setItem(gui.options.remember, JSON.stringify(gui.save())); } catch (error) { /* ignore */ }
				}
			};
			lfo.reset = function(){
				lfo.shape = LFO_DEFAULTS.shape;
				lfo.rate = LFO_DEFAULTS.rate;
				lfo.depth = LFO_DEFAULTS.depth;
				lfo.sync();
			};
			// The pill: drag its middle to move the value it swings around, or an end to change the depth.
			var band = slot.querySelector(".minigui__band");
			var EDGE = 5;
			var nearEdge = function(event){
				var r = band.getBoundingClientRect();
				return r.width > EDGE * 3 && (event.clientX - r.left < EDGE || r.right - event.clientX < EDGE);
			};
			band.addEventListener("pointermove", function(event){
				if (!band.classList.contains("minigui__band--dragging")) band.classList.toggle("minigui__band--edge", nearEdge(event));
			});
			band.addEventListener("pointerdown", function(event){
				event.preventDefault();
				event.stopPropagation();
				band.setPointerCapture(event.pointerId);
				var track = slot.getBoundingClientRect();
				var perPixel = (spec.max - spec.min) / Math.max(1, track.width - 9);
				var resizing = nearEdge(event);
				var startX = event.clientX;
				var startValue = gui.values[control.key];
				band.classList.add("minigui__band--dragging");
				var move = function(e){
					if (resizing) {
						var at = spec.min + (e.clientX - track.left - 4.5) * perPixel;
						lfo.depth = clamp(Math.abs(at - gui.values[control.key]) * 2 / (spec.max - spec.min), 0.01, 1);
						lfo.sync();
						return;
					}
					var value = clamp(startValue + (e.clientX - startX) * perPixel, spec.min, spec.max);
					if (spec.step) value = Number((Math.round((value - spec.min) / spec.step) * spec.step + spec.min).toFixed(decimals(spec.step)));
					if (value !== gui.values[control.key]) gui.commit(control, value);
				};
				var up = function(){
					band.removeEventListener("pointermove", move);
					band.removeEventListener("pointerup", up);
					band.removeEventListener("pointercancel", up);
					band.classList.remove("minigui__band--dragging");
					if (!resizing) gui.finish(control);
				};
				band.addEventListener("pointermove", move);
				band.addEventListener("pointerup", up);
				band.addEventListener("pointercancel", up);
			});
			band.addEventListener("click", function(event){ event.preventDefault(); });

			control.runLfo = function(time){
				if (lfo.shape === "off" || lfo.depth <= 0) return;
				var base = gui.values[control.key];
				var reach = lfo.depth * (spec.max - spec.min) / 2;
				var value = clamp(base + wave(lfo, time) * reach, spec.min, spec.max);
				lfo.live = true;
				slot.style.setProperty("--band-from", control.share(base - reach));
				slot.style.setProperty("--band-to", control.share(base + reach));
				slot.style.setProperty("--now", control.share(value));
				output.textContent = control.text(value);
				if (gui.lfoPaused) return;
				control.write(value);
				gui.emit(control, value, { live: true });
			};
			/** The LFO's settings, to read or change from code. */
			control.api.lfo = {
				get shape() { return lfo.shape; }, set shape(v) { lfo.shape = v; lfo.sync(); },
				get rate() { return lfo.rate; }, set rate(v) { lfo.rate = v; lfo.sync(); },
				get depth() { return lfo.depth; }, set depth(v) { lfo.depth = v; lfo.sync(); }
			};
			if (control.pendingLfo) {
				lfo.shape = control.pendingLfo.shape;
				lfo.rate = control.pendingLfo.rate;
				lfo.depth = control.pendingLfo.depth;
			}
			lfo.sync(true);
		}
	});

	/** A nested group of controls under a heading that opens and closes. */
	function Folder(parent, title, options) {
		var folder = this;
		this.root = parent.root;
		this.parent = parent;
		var wrapper = this.element = element("section", "minigui__folder");
		var heading = element("button", "minigui__folder-title");
		heading.type = "button";
		heading.innerHTML = ICONS.caret;
		heading.appendChild(element("span", null, title));
		this.titleElement = heading.lastChild;
		wrapper.appendChild(heading);
		this.content = element("div", "minigui__folder-content");
		wrapper.appendChild(this.content);
		parent.content.appendChild(wrapper);
		heading.addEventListener("click", function(){ folder.closed ? folder.open() : folder.close(); });
		this.heading = heading;
		options.closed ? this.close() : this.open();
	}

	Folder.prototype = Object.assign(Object.create(Container), {
		constructor: Folder,
		open: function() {
			this.closed = false;
			this.element.classList.remove("minigui__folder--closed");
			this.heading.setAttribute("aria-expanded", "true");
			return this;
		},
		close: function() {
			this.closed = true;
			this.element.classList.add("minigui__folder--closed");
			this.heading.setAttribute("aria-expanded", "false");
			return this;
		},
		title: function(text) {
			this.titleElement.textContent = text;
			return this;
		},
		/** Removes the folder and every control in it. */
		destroy: function() {
			var folder = this;
			this.root.controls.slice().forEach(function(control){
				var container = control.container;
				while (container && container !== folder) container = container.parent;
				if (container === folder) control.api.remove();
			});
			this.element.remove();
		}
	});

	MiniGui.Folder = Folder;
	return MiniGui;
});
