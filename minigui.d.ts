export = MiniGui;
export as namespace MiniGui;

declare class MiniGui implements MiniGui.Container {
  constructor(options?: MiniGui.Options);
  static icons: Record<string, string>;
  static version: string;
  static Folder: typeof MiniGui.Folder;

  element: HTMLFormElement;
  /** Current value of every control, by key (an LFO's swing is not included). */
  values: Record<string, unknown>;
  collapsed: boolean;
  /** True when values were brought back from options.remember. */
  restored: boolean;
  /** While true, LFO clocks stand still. */
  lfoPaused: boolean;

  group(label: string): this;
  addFolder(title: string, options?: { closed?: boolean }): MiniGui.Folder;
  add(object: object, property: string, min?: number | unknown[] | Record<string, unknown>, max?: number, step?: number): MiniGui.Controller;
  addColor(object: object, property: string): MiniGui.Controller;
  range(spec: MiniGui.RangeSpec): MiniGui.Controller;
  number(spec: MiniGui.NumberSpec): MiniGui.Controller;
  choice(spec: MiniGui.ChoiceSpec): MiniGui.Controller;
  toggle(spec: MiniGui.Spec<boolean>): MiniGui.Controller;
  text(spec: MiniGui.TextSpec): MiniGui.Controller;
  color(spec: MiniGui.Spec<string>): MiniGui.Controller;
  button(spec: { label: string; onClick?: () => void; tip?: string; key?: string }): MiniGui.Controller;

  title(text: string): this;
  tool(spec: { icon: string; label: string; onClick?: (tool: MiniGui.Tool) => void }): MiniGui.Tool;
  action(spec: { label: string; tip?: string; primary?: boolean; onClick?: () => void }): HTMLButtonElement;
  hint(key: string, title?: string): HTMLElement;
  get(key: string): unknown;
  set(key: string, value: unknown, options?: { silent?: boolean }): this;
  reset(options?: { silent?: boolean }): this;
  save(): MiniGui.State;
  load(state: MiniGui.State, options?: { silent?: boolean }): this;
  forget(): this;
  refresh(): this;
  collapse(collapsed: boolean): this;
  hide(): this;
  show(): this;
  destroy(): void;
}

declare namespace MiniGui {
  interface Options {
    title?: string;
    parent?: Element;
    position?: "top-right" | "top-left" | "bottom-right" | "bottom-left" | "none";
    width?: number;
    idPrefix?: string;
    collapsed?: boolean;
    collapsible?: boolean;
    /** Key that hides and shows the panel (default "h"); false for none. */
    hideKey?: string | false;
    /** Keep values and LFO settings in localStorage under this name. */
    remember?: string;
    onChange?: (key: string, value: any, info: ChangeInfo) => void;
    onFinishChange?: (key: string, value: any) => void;
    onToggle?: (collapsed: boolean) => void;
  }

  interface ChangeInfo {
    /** True when the change comes from an LFO rather than the user. */
    live: boolean;
    control: Controller;
  }

  interface Spec<T> {
    key: string;
    label?: string;
    value?: T;
    tip?: string;
    /** Bind to object[property] instead of (or as well as) value. */
    object?: object;
    property?: string;
    onChange?: (value: T, info: ChangeInfo) => void;
    onFinishChange?: (value: T) => void;
  }

  interface RangeSpec extends Spec<number> {
    min: number;
    max: number;
    step?: number;
    format?: (value: number, values: Record<string, unknown>) => string;
    /** Show "off" at the minimum. */
    off?: boolean;
    /** Set false to leave out the LFO. */
    lfo?: boolean;
  }

  interface NumberSpec extends Spec<number> {
    min?: number;
    max?: number;
    step?: number;
  }

  interface ChoiceSpec extends Spec<unknown> {
    options: Array<unknown | { label: string; value: unknown; tip?: string }>;
    /** Force a drop-down list (true) or buttons (false); by default lists are used past four options. */
    list?: boolean;
  }

  interface TextSpec extends Spec<string> {
    /** Span the panel in larger type; the label is kept for screen readers. */
    block?: boolean;
    placeholder?: string;
    maxLength?: number;
  }

  interface Controller {
    value: any;
    readonly element: HTMLElement;
    readonly key: string;
    getValue(): any;
    setValue(value: any): this;
    name(label: string): this;
    min(value: number): this;
    max(value: number): this;
    step(value: number): this;
    onChange(handler: (value: any, info: ChangeInfo) => void): this;
    onFinishChange(handler: (value: any) => void): this;
    listen(on?: boolean): this;
    updateDisplay(): this;
    disable(disabled?: boolean): this;
    enable(): this;
    remove(): void;
    /** Sliders only. */
    lfo?: { shape: "off" | "sine" | "triangle" | "saw" | "square" | "noise"; rate: number; depth: number };
  }

  interface Tool {
    element: HTMLButtonElement;
    setIcon(icon: string, label?: string): Tool;
    setPressed(pressed: boolean): Tool;
  }

  interface State {
    values: Record<string, unknown>;
    lfo: Record<string, { shape: string; rate: number; depth: number }>;
  }

  interface Container {
    group(label: string): this;
    addFolder(title: string, options?: { closed?: boolean }): Folder;
    add(object: object, property: string, min?: number | unknown[] | Record<string, unknown>, max?: number, step?: number): Controller;
    addColor(object: object, property: string): Controller;
    range(spec: RangeSpec): Controller;
    number(spec: NumberSpec): Controller;
    choice(spec: ChoiceSpec): Controller;
    toggle(spec: Spec<boolean>): Controller;
    text(spec: TextSpec): Controller;
    color(spec: Spec<string>): Controller;
    button(spec: { label: string; onClick?: () => void; tip?: string; key?: string }): Controller;
  }

  class Folder implements Container {
    closed: boolean;
    element: HTMLElement;
    open(): this;
    close(): this;
    title(text: string): this;
    destroy(): void;
    group(label: string): this;
    addFolder(title: string, options?: { closed?: boolean }): Folder;
    add(object: object, property: string, min?: number | unknown[] | Record<string, unknown>, max?: number, step?: number): Controller;
    addColor(object: object, property: string): Controller;
    range(spec: RangeSpec): Controller;
    number(spec: NumberSpec): Controller;
    choice(spec: ChoiceSpec): Controller;
    toggle(spec: Spec<boolean>): Controller;
    text(spec: TextSpec): Controller;
    color(spec: Spec<string>): Controller;
    button(spec: { label: string; onClick?: () => void; tip?: string; key?: string }): Controller;
  }
}
