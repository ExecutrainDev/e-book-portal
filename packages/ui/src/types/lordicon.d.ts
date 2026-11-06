declare module "@lordicon/element" {
  export class LordIconElement extends HTMLElement {
    connectedCallback(): void;
    disconnectedCallback?(): void;
    targetElement?: HTMLElement | null;
    playFromBeginning?(): void;
    player?: any;
  }

  export interface DefineOptions {
    tag?: string;
    element?: any;
    [key: string]: any;
  }

  export function defineElement(options?: DefineOptions): void;
}

declare module "lottie-web" {
  const lottie: any;
  export default lottie;
}

