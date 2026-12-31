type Child = Node | string | null;

/** Kısa yoldan element kurar. Metinler her zaman düz metindir; isimler HTML olarak yorumlanmaz. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child !== null));
  return node;
}

export function button(label: string, onClick: () => void, className = ''): HTMLButtonElement {
  return el('button', { type: 'button', textContent: label, onclick: onClick, className });
}

/** Değişmediyse dokunmaz; ekran okuyucular aynı metni tekrar tekrar okumasın. */
export function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
