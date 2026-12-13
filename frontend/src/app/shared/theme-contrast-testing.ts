function rgba(value: string): number[] {
  const parts = value.match(/[\d.]+/g);
  if (!parts || parts.length < 3) throw new Error(`Unsupported color: ${value}`);
  return [Number(parts[0]), Number(parts[1]), Number(parts[2]), parts[3] === undefined ? 1 : Number(parts[3])];
}

function luminance(color: number[]): number {
  const channels = color.slice(0, 3).map(value => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

export function expectDarkContrast(root: HTMLElement, selectors: string[]): void {
  const previousTheme = document.documentElement.dataset['theme'];
  const parent = root.parentNode;
  const next = root.nextSibling;
  const app = document.createElement('app-root');
  document.body.appendChild(app);
  app.appendChild(root);
  document.documentElement.dataset['theme'] = 'dark';
  try {
    for (const selector of selectors) {
      const element = root.querySelector<HTMLElement>(selector);
      if (!element) throw new Error(`Missing contrast target: ${selector}`);
      const foreground = rgba(getComputedStyle(element).color);
      const background = [0, 0, 0];
      let opacity = 0;
      for (let node: HTMLElement | null = element; node && opacity < 1; node = node.parentElement) {
        const color = rgba(getComputedStyle(node).backgroundColor);
        const weight = color[3] * (1 - opacity);
        for (let i = 0; i < 3; i++) background[i] += color[i] * weight;
        opacity += weight;
      }
      for (let i = 0; i < 3; i++) {
        background[i] += 255 * (1 - opacity);
        foreground[i] = foreground[i] * foreground[3] + background[i] * (1 - foreground[3]);
      }
      const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
      const ratio = (values[0] + 0.05) / (values[1] + 0.05);
      expect(ratio).withContext(`${selector} contrast was ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  } finally {
    if (previousTheme === undefined) delete document.documentElement.dataset['theme'];
    else document.documentElement.dataset['theme'] = previousTheme;
    if (parent) parent.insertBefore(root, next);
    app.remove();
  }
}
