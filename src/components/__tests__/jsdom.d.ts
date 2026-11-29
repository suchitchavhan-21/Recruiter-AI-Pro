declare module "jsdom" {
  export class JSDOM {
    window: any;
    constructor(html?: string, options?: Record<string, unknown>);
  }
}
