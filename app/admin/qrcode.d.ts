declare module 'qrcode' {
  export function toCanvas(canvas: HTMLCanvasElement, value: string, options: { width: number; margin: number }): Promise<void>;
}
