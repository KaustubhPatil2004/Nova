export class LocatorError extends Error {
  action: string;
  locators: string[];

  constructor(message: string, action: string, locators: string[]) {
    super(message);
    this.name = 'LocatorError';
    this.action = action;
    this.locators = locators;
  }
}