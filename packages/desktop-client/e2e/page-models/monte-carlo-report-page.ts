import type { Locator, Page } from '@playwright/test';

type ConfigurationTab =
  | 'Plan details'
  | 'Investment pots'
  | 'Income'
  | 'Contributions'
  | 'Spending'
  | 'Tax';

type ResultsView = 'Chart' | 'Cashflow' | 'Pots' | 'Runs';

/**
 * The Monte Carlo Analysis report page: the plan editor at the top, the
 * results card and charts below it.
 */
export class MonteCarloReportPage {
  readonly page: Page;
  readonly main: Locator;
  readonly successRate: Locator;
  readonly saveWidgetButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.main = page.getByRole('main');
    // The headline stat; it renders only once the simulation has run
    this.successRate = this.main.getByText('Success rate', { exact: true });
    this.saveWidgetButton = this.main.getByRole('button', {
      name: 'Save widget',
      exact: true,
    });
  }

  async waitToLoad() {
    await this.successRate.waitFor({ state: 'visible' });
  }

  async selectTab(name: ConfigurationTab) {
    await this.main.getByRole('button', { name, exact: true }).first().click();
  }

  async selectResultsView(name: ResultsView) {
    await this.main.getByRole('button', { name, exact: true }).first().click();
  }

  /** Types into a labelled input and commits it by moving focus on */
  async fillField(label: string, value: string) {
    await this.commit(
      this.main.getByLabel(label, { exact: true }).first(),
      value,
    );
  }

  /**
   * The input `offset` places after the one with `placeholder` in the
   * page, for table cells that have no label of their own: a spending
   * phase's amount sits right after its name on the first phase, and
   * after the from-age input on later ones
   */
  async fieldAfter(placeholder: string, offset = 1) {
    const inputs = this.main.locator('input');
    const anchor = await this.main
      .getByPlaceholder(placeholder)
      .elementHandle();
    const index = await inputs.evaluateAll(
      (elements, target) => elements.findIndex(element => element === target),
      anchor,
    );
    return inputs.nth(index + offset);
  }

  async fillFieldAfter(placeholder: string, value: string, offset = 1) {
    await this.commit(await this.fieldAfter(placeholder, offset), value);
  }

  /** Picks `option` from the dropdown currently showing `currentLabel` */
  async selectOption(currentLabel: string, option: string) {
    await this.main
      .getByRole('button', { name: currentLabel, exact: true })
      .first()
      .click();
    await this.page
      .getByRole('menu')
      .getByText(option, { exact: true })
      .first()
      .click();
  }

  async saveWidget() {
    await this.saveWidgetButton.click();
    await this.page
      .getByText('Dashboard widget successfully saved.')
      .waitFor({ state: 'visible' });
  }

  /** Opens the year-by-year detail of the run ranked `rank` in the runs table */
  async openRun(rank: number) {
    await this.main
      .getByRole('button', { name: new RegExp(`^${rank} `) })
      .first()
      .click();
    await this.main
      .getByRole('button', { name: 'Back to all runs', exact: true })
      .waitFor({ state: 'visible' });
  }

  /** Brings the results card to the top of the page, chart below it */
  async scrollToResults() {
    await this.parkPointer();
    await this.successRate.evaluate(element =>
      element.scrollIntoView({ block: 'start' }),
    );
  }

  /** Brings the first year of an open run to the top of the page */
  async scrollToFirstYear() {
    await this.parkPointer();
    await this.main
      .getByRole('button', { name: "Hide this year's breakdown", exact: true })
      .first()
      .evaluate(element => element.scrollIntoView({ block: 'start' }));
  }

  /** Moves the mouse off the page so no chart tooltip or hover state is captured */
  private async parkPointer() {
    await this.page.mouse.move(0, 0);
  }

  async expandAllYears() {
    await this.main
      .getByRole('button', { name: 'Expand all years', exact: true })
      .click();
  }

  /** Reveals the arithmetic behind the first expanded year */
  async showWorking() {
    await this.main
      .getByRole('button', { name: 'Show the working', exact: true })
      .first()
      .click();
  }

  private async commit(input: Locator, value: string) {
    await input.click();
    await input.fill(value);
    await input.press('Tab');
  }
}
